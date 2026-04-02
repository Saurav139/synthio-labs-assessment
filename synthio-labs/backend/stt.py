import io
import os
from typing import Optional

from openai import AsyncOpenAI

_client: Optional[AsyncOpenAI] = None


def get_client() -> AsyncOpenAI:
    global _client
    if _client is None:
        _client = AsyncOpenAI(api_key=os.environ["OPENAI_API_KEY"])
    return _client


class WhisperSTT:
    """
    Buffers raw audio chunks from the client and transcribes them
    via OpenAI Whisper when the client signals end-of-utterance.

    The client is responsible for VAD (voice activity detection) and
    sending {type:"end_utterance"} when the user stops speaking.
    """

    def __init__(self) -> None:
        self._buffer = bytearray()

    def add_chunk(self, audio: bytes) -> None:
        self._buffer.extend(audio)

    def clear(self) -> None:
        self._buffer = bytearray()

    async def transcribe(self) -> str:
        """Send buffered audio to Whisper and return the transcript. Clears the buffer."""
        import time
        if not self._buffer:
            return ""

        audio_bytes = bytes(self._buffer)
        self.clear()

        # Whisper accepts webm, mp4, wav, mp3, etc.
        # The browser's MediaRecorder defaults to webm/opus.
        audio_file = io.BytesIO(audio_bytes)
        audio_file.name = "audio.webm"

        start = time.time()
        result = await get_client().audio.transcriptions.create(
            model="whisper-1",
            file=audio_file,
        )
        elapsed = time.time() - start
        print(f"[Whisper] Transcribed in {elapsed:.2f}s: {result.text.strip()}")
        return result.text.strip()
