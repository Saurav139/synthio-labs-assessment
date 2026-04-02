import asyncio
import json
import websockets


async def send_and_collect(ws, cmd) -> bytes:
    """Send a command, collect all audio until tts_done, return MP3 bytes."""
    audio_buffer = bytearray()
    print(f"\nSending: {cmd}")
    await ws.send(json.dumps(cmd))

    while True:
        msg = await ws.recv()
        if isinstance(msg, bytes):
            audio_buffer.extend(msg)
        else:
            data = json.loads(msg)
            print("Received:", data)
            if data["type"] == "tts_done":
                return bytes(audio_buffer)
            elif data["type"] == "error":
                print("Error:", data["message"])
                return b""


async def test():
    async with websockets.connect("ws://localhost:8000/ws") as ws:

        # 1. Start from slide 0
        audio = await send_and_collect(ws, {"type": "start_presentation"})
        with open("slide_intro.mp3", "wb") as f:
            f.write(audio)
        print("Saved slide_intro.mp3")

        # 2. Ask about Gulf of Tonkin — should jump to slide 2
        audio = await send_and_collect(ws, {
            "type": "simulate_speech",
            "text": "tell me about the Gulf of Tonkin Resolution"
        })
        with open("slide_gulf.mp3", "wb") as f:
            f.write(audio)
        print("Saved slide_gulf.mp3")

        # 3. Ask about effects — should jump to slide 5
        audio = await send_and_collect(ws, {
            "type": "simulate_speech",
            "text": "what were the effects of the war?"
        })
        with open("slide_effects.mp3", "wb") as f:
            f.write(audio)
        print("Saved slide_effects.mp3")

        # 4. Ask about Nixon — should jump to slide 4
        audio = await send_and_collect(ws, {
            "type": "simulate_speech",
            "text": "tell me about Nixon and Vietnamization"
        })
        with open("slide_nixon.mp3", "wb") as f:
            f.write(audio)
        print("Saved slide_nixon.mp3")

        # 5. Test interrupt — start then cut off after first chunk
        print("\nTesting interrupt...")
        await ws.send(json.dumps({"type": "start_presentation"}))
        chunks_received = 0
        async for msg in ws:
            if isinstance(msg, bytes):
                chunks_received += 1
                if chunks_received == 2:  # interrupt after 2 audio chunks
                    await ws.send(json.dumps({"type": "interrupt"}))
            else:
                data = json.loads(msg)
                print("Received:", data)
                if data["type"] in ("interrupted", "tts_done", "error"):
                    print(f"Interrupt test done — received {chunks_received} chunks before stopping")
                    break

        print("\nDone. Open the .mp3 files to verify slide navigation.")


asyncio.run(test())
