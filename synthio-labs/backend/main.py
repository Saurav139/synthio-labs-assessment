"""
Voice AI Presentation — FastAPI backend

REST
────
GET  /api/health
GET  /api/config
PATCH /api/config
POST /api/slides/upload
GET  /api/slides

WebSocket /ws
─────────────
Client → Server
  binary                  raw audio chunks (webm/opus from MediaRecorder)
  {type:"start_presentation"}
  {type:"end_utterance"}  client signals the user stopped speaking → triggers Whisper transcription
  {type:"interrupt"}      cancel in-flight GPT-4o + TTS task immediately
  {type:"next_slide"}
  {type:"prev_slide"}

Server → Client
  binary                      MP3 TTS audio chunks
  {type:"slide_change",  slide_index, slide}
  {type:"transcript",    text}          final transcript from Whisper (for UI display)
  {type:"ai_response_text", text}       GPT-4o response text (for UI display)
  {type:"tts_done"}                     TTS stream finished
  {type:"interrupted"}
  {type:"error", message}
"""

import asyncio
import json
import os
import re
import time
from typing import List, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.encoders import jsonable_encoder
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

import ai_agent
import slides as slides_module
import tts as tts_module
from config import config
from slides import Slide
from stt import WhisperSTT

load_dotenv()

app = FastAPI(title="Voice AI Presentation API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory slide store — one shared deck for the server instance
slides_store: List[Slide] = []


# Check the health of the API

@app.get("/api/health")
def health():
    return {"status": "ok", "slides_loaded": len(slides_store) > 0, "slide_count": len(slides_store)}

# Get configurations 
@app.get("/api/config")
def get_config():
    return config

# Update configurations
class ConfigUpdate(BaseModel):
    max_slides: Optional[int] = Field(default=None, ge=1, le=100)
    ai_model: Optional[str] = None
    tts_voice: Optional[str] = None


@app.patch("/api/config")
def update_config(body: ConfigUpdate):
    if body.max_slides is not None:
        config.max_slides = body.max_slides
    if body.ai_model is not None:
        config.ai_model = body.ai_model
    if body.tts_voice is not None:
        config.tts_voice = body.tts_voice
    return config

#Upload slide decks

@app.post("/api/slides/upload")
async def uploadslides_store(file: UploadFile = File(...)):
    global slides_store

    if not file.filename or not file.filename.lower().endswith(".pptx"):
        raise HTTPException(status_code=400, detail="Only .pptx files are supported. Please convert your .ppt to .pptx first.")

    contents = await file.read()

    try:
        parsed = slides_module.parse_pptx(contents)
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Failed to parse file: {exc}")

    if len(parsed) > config.max_slides:
        raise HTTPException(
            status_code=422,
            detail=f"Presentation has {len(parsed)} slides but the limit is {config.max_slides}. Please trim the file or increase the limit in settings."
        )

    slides_store = parsed
    
    ai_agent.clear_narrations()
    narrations = await ai_agent.generate_all_narrations(slides_store, config.ai_model)
    
    return {
        "message": f"Loaded {len(slides_store)} slide(s).",
        "slide_count": len(slides_store),
        "slides": jsonable_encoder(slides_store),
        "narrations": narrations,
    }

#Return the uploaded slides
@app.get("/api/slides")
def getslides_store():
    return {"slides": jsonable_encoder(slides_store), "count": len(slides_store)}


# Handle user questions
class QuestionRequest(BaseModel):
    question: str
    currentSlide: int = 0


@app.post("/api/question")
async def handle_question(body: QuestionRequest):
    if not slides_store:
        raise HTTPException(status_code=400, detail="No slides loaded. Upload a presentation first.")

    result = await ai_agent.get_response(
        slides_store, body.currentSlide, body.question, [], config.ai_model
    )
    
    slide_index = result.get("slide_index")
    response_text = result.get("response", "")
    
    return {
        "slide_index": slide_index,
        "response": response_text,
        "total_slides": len(slides_store)
    }



# WebSocket session state 

class Session:
    def __init__(self, ws: WebSocket) -> None:
        self.ws = ws
        self.current_slide = 0
        self.history: list = []
        self.task: Optional[asyncio.Task] = None
        self.stt = WhisperSTT()

    def cancel(self) -> None:
        
        if self.task and not self.task.done():
            self.task.cancel()

    def run(self, coro) -> asyncio.Task:
        self.cancel()
        self.task = asyncio.create_task(coro)
        return self.task

    async def send(self, payload: dict) -> None:
        await self.ws.send_json(payload)

    async def send_error(self, msg: str) -> None:
        await self.send({"type": "error", "message": msg})

    async def send_slide(self, idx: int) -> None:
        await self.send({
            "type": "slide_change",
            "slide_index": idx,
            "slide": jsonable_encoder(slides_store[idx]),
        })

    async def speak(self, text: str) -> None:
        """Stream TTS audio to the client, then signal done."""
        start = time.time()
        await self.send({"type": "ai_response_text", "text": text})
        chunk_count = 0
        try:
            async for chunk in tts_module.stream_speech(text, config.tts_voice):
                chunk_count += 1
                await self.ws.send_bytes(chunk)
            elapsed = time.time() - start
            print(f"[TTS] Done in {elapsed:.2f}s. Sent {chunk_count} chunks")
            await self.send({"type": "tts_done"})
        except asyncio.CancelledError:
            print(f"[TTS] Cancelled after {chunk_count} chunks")
            raise
        except Exception as e:
            print(f"[TTS] Error streaming: {e}")
            await self.send_error(f"TTS error: {e}")


# Presentation helpers

async def start_presentation(session: Session) -> None:
    try:
        await session.send_slide(0)
        text = await ai_agent.generate_intro(slides_store, config.ai_model)
        if text:
            session.history.append({"role": "assistant", "content": text})
            await session.speak(text)
    except asyncio.CancelledError:
        pass
    except Exception as exc:
        await session.send_error(str(exc))


async def _handle_speech(session: Session, user_text: str) -> None:
    try:
        # Check for direct navigation commands first
        lower_text = user_text.lower().strip()

        if lower_text in ('next', 'next slide', 'forward'):
            print(f"[Command] Next slide")
            if session.current_slide < len(slides_store) - 1:
                session.current_slide += 1
                await session.send_slide(session.current_slide)
                text = await ai_agent.generate_slide_narration(
                    slides_store, session.current_slide, session.history, config.ai_model
                )
                if text:
                    session.history.append({"role": "assistant", "content": text})
                    await session.speak(text)
            return

        if lower_text in ('previous', 'prev', 'back', 'previous slide'):
            print(f"[Command] Previous slide")
            if session.current_slide > 0:
                session.current_slide -= 1
                await session.send_slide(session.current_slide)
                text = await ai_agent.generate_slide_narration(
                    slides_store, session.current_slide, session.history, config.ai_model
                )
                if text:
                    session.history.append({"role": "assistant", "content": text})
                    await session.speak(text)
            return

        # Check for "go to slide X" or "slide X"
        go_to_match = re.search(r'go to slide (\d+)|slide (\d+)', lower_text)
        if go_to_match:
            slide_num = int(go_to_match.group(1) or go_to_match.group(2)) - 1
            if 0 <= slide_num < len(slides_store):
                print(f"[Command] Go to slide {slide_num + 1}")
                session.current_slide = slide_num
                await session.send_slide(slide_num)
                text = await ai_agent.generate_slide_narration(
                    slides_store, slide_num, session.history, AI_MODEL
                )
                if text:
                    session.history.append({"role": "assistant", "content": text})
                    await session.speak(text)
                return

        # Not a navigation command, use AI
        start = time.time()
        result = await ai_agent.get_response(
            slides_store, session.current_slide, user_text, session.history, config.ai_model
        )
        elapsed = time.time() - start
        print(f"[AI] Response took {elapsed:.2f}s")
        session.history.append({"role": "user", "content": f"[slide {session.current_slide}] {user_text}"})

        new_slide = result.get("slide_index")
        response_text = result.get("response", "")

        if new_slide is not None and 0 <= new_slide < len(slides_store) and new_slide != session.current_slide:
            session.current_slide = new_slide
            await session.send_slide(new_slide)

        if response_text:
            session.history.append({"role": "assistant", "content": response_text})
            await session.speak(response_text)

    except asyncio.CancelledError:
        pass
    except Exception as exc:
        await session.send_error(str(exc))


async def _navigate(session: Session, idx: int) -> None:
    try:
        session.current_slide = idx
        await session.send_slide(idx)
        text = await ai_agent.generate_slide_narration(
            slides_store, idx, session.history, config.ai_model
        )
        if text:
            session.history.append({"role": "assistant", "content": text})
            await session.speak(text)
    except asyncio.CancelledError:
        pass
    except Exception as exc:
        await session.send_error(str(exc))


#WebSocket handler

@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket):
    await ws.accept()
    session = Session(ws)

    try:
        while True:
            message = await ws.receive()

            if "bytes" in message and message["bytes"]:
                # Buffer audio chunk — will be sent to Whisper on end_utterance
                session.stt.add_chunk(message["bytes"])
                continue

            try:
                data = json.loads(message.get("text", "{}"))
            except json.JSONDecodeError:
                await session.send_error("Invalid JSON.")
                continue

            msg_type = data.get("type")

            if msg_type == "end_utterance":
                # User stopped speaking — transcribe buffered audio and respond
                if not slides_store:
                    await session.send_error("No slides loaded. Upload via POST /api/slides/upload.")
                    session.stt.clear()
                    continue

                async def _transcribe_and_respond():
                    try:
                        start = time.time()
                        user_text = await session.stt.transcribe()
                        if not user_text:
                            return
                        await session.send({"type": "transcript", "text": user_text})
                        await _handle_speech(session, user_text)
                        total = time.time() - start
                        print(f"[Total] Transcribe + respond took {total:.2f}s")
                    except asyncio.CancelledError:
                        pass
                    except Exception as exc:
                        await session.send_error(str(exc))

                session.run(_transcribe_and_respond())

            elif msg_type == "start_presentation":
                if not slides_store:
                    await session.send_error("No slides loaded. Upload via POST /api/slides/upload.")
                    continue
                session.history = []
                session.current_slide = 0
                session.run(start_presentation(session))

            elif msg_type == "interrupt":
                # Cancel TTS + GPT-4o; audio buffer is cleared so next utterance starts fresh
                session.cancel()
                session.stt.clear()
                await session.send({"type": "interrupted"})

            elif msg_type == "simulate_speech":
                # Testing only — skips Whisper, feeds text directly to GPT-4o
                user_text = data.get("text", "").strip()
                if user_text and slides_store:
                    session.run(_handle_speech(session, user_text))

            elif msg_type == "next_slide":
                if not slides_store:
                    continue
                new_idx = min(session.current_slide + 1, len(slides_store) - 1)
                if new_idx != session.current_slide:
                    session.run(_navigate(session, new_idx))

            elif msg_type == "prev_slide":
                if not slides_store:
                    continue
                new_idx = max(session.current_slide - 1, 0)
                if new_idx != session.current_slide:
                    session.run(_navigate(session, new_idx))

            elif msg_type == "goto_slide":
                if not slides_store:
                    continue
                idx = data.get("slide_index", 0)
                if 0 <= idx < len(slides_store) and idx != session.current_slide:
                    session.run(_navigate(session, idx))

            else:
                print(f"[WS] Unknown message type: {msg_type}, data: {data}")
                try:
                    await session.send_error(f"Unknown message type: '{msg_type}'")
                except Exception as e:
                    print(f"[WS] Failed to send error: {e}")

    except WebSocketDisconnect:
        session.cancel()
