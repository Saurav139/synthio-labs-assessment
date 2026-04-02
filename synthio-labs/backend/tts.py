import os
from typing import AsyncGenerator, Optional

from openai import AsyncOpenAI

openai_client: Optional[AsyncOpenAI] = None


def get_client() -> AsyncOpenAI:
    global openai_client
    if openai_client is None:
        openai_client = AsyncOpenAI(api_key=os.environ["OPENAI_API_KEY"])
    return openai_client


async def stream_speech(text: str, voice: str) -> AsyncGenerator[bytes, None]:
    """Yield MP3 audio chunks for the given text using OpenAI TTS."""
    async with get_client().audio.speech.with_streaming_response.create(
        model="tts-1",
        voice=voice,
        input=text,
        response_format="mp3",
    ) as response:
        async for chunk in response.iter_bytes(chunk_size=4096):
            yield chunk
