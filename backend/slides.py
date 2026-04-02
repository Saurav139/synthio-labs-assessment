import io
from typing import List, Optional

from pydantic import BaseModel
from pptx import Presentation


class Slide(BaseModel):
    id: int
    title: str
    subtitle: Optional[str] = None
    bullets: List[str] = []
    notes: Optional[str] = None
    # Flat text used in the Claude system prompt so it knows each slide's content
    raw_text: str = ""


def parse_pptx(file_bytes: bytes) -> List[Slide]:
    prs = Presentation(io.BytesIO(file_bytes))
    slides: List[Slide] = []

    for i, slide in enumerate(prs.slides):
        title = ""
        subtitle = ""
        bullets: List[str] = []
        extras: List[str] = []

        for shape in slide.shapes:
            if not shape.has_text_frame:
                continue
            text = shape.text_frame.text.strip()
            if not text:
                continue

            if shape.is_placeholder:
                idx = shape.placeholder_format.idx
                if idx == 0:        # title placeholder
                    title = text
                elif idx == 1:      # body / content placeholder
                    for para in shape.text_frame.paragraphs:
                        line = para.text.strip()
                        if line:
                            bullets.append(line)
                elif idx == 2:      # subtitle (title-slide layout)
                    subtitle = text
                else:
                    for para in shape.text_frame.paragraphs:
                        line = para.text.strip()
                        if line:
                            extras.append(line)
            else:
                # Free-floating text box
                for para in shape.text_frame.paragraphs:
                    line = para.text.strip()
                    if line and line != title:
                        extras.append(line)

        notes = ""
        if slide.has_notes_slide:
            nf = slide.notes_slide.notes_text_frame
            if nf:
                notes = nf.text.strip()

        all_bullets = bullets + extras
        parts = [p for p in [title, subtitle, ". ".join(all_bullets), notes] if p]

        slides.append(Slide(
            id=i,
            title=title or f"Slide {i + 1}",
            subtitle=subtitle or None,
            bullets=all_bullets,
            notes=notes or None,
            raw_text=". ".join(parts),
        ))

    return slides
