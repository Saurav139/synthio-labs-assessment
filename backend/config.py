from pydantic import BaseModel, Field


class AppConfig(BaseModel):
    max_slides: int = Field(default=10, ge=1, le=100)
    ai_model: str = "gpt-4o"
    tts_voice: str = "alloy"  # realtime voices: alloy, ash, ballad, coral, echo, sage, shimmer, verse, marin, cedar


# Single global instance shared across the app
config = AppConfig()
