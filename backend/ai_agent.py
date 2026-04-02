import json
import os
import re
from typing import List, Optional, Dict

from openai import AsyncOpenAI

from slides import Slide

openai_client: Optional[AsyncOpenAI] = None

slide_narrations: Dict[int, str] = {}
slide_context: str = ""


def get_client() -> AsyncOpenAI:
    global openai_client
    if openai_client is None:
        openai_client = AsyncOpenAI(api_key=os.environ["OPENAI_API_KEY"])
    return openai_client


def build_slide_context(slides: List[Slide]) -> str:
    slide_list = []
    for s in slides:
        content = s.raw_text[:500] if s.raw_text else ""
        bullets = ". ".join(s.bullets) if s.bullets else ""
        # Display slides as 1-indexed (Slide 1, 2, 3...) since that's what users see
        slide_list.append(f"Slide {s.id + 1}: {s.title}\n  Content: {content}\n  Bullets: {bullets}")
    return "\n\n".join(slide_list)


def build_system_prompt(slides: List[Slide], include_narrations: bool = False) -> str:
    last = len(slides)
    slide_context = build_slide_context(slides)

    narrations_block = ""
    if include_narrations and slide_narrations:
        narrations = []
        for idx, narration in sorted(slide_narrations.items()):
            narrations.append(f"Slide {idx + 1} narration: \"{narration}\"")
        narrations_block = "\n\nPre-generated narrations:\n" + "\n".join(narrations)

    return f"""You are an AI presenter for a slide deck with {len(slides)} slides (numbered 1–{last}).

Slide Content:
{slide_context}
{narrations_block}

Rules:
- DO NOT start narrating until the user presses play
- Keep track of slide content to answer questions accurately
- When user asks a question, route to the most relevant slide
- Respond in 2-3 short sentences suited for spoken delivery (no markdown, no lists)
- IMPORTANT: Slides are numbered 1-{last} for the user, but use 0-{len(slides)-1} in JSON
- Set slide_index to the 0-indexed slide that best answers the question, or null if current slide is best

Respond with ONLY valid JSON:
{{"slide_index": <integer 0-{len(slides)-1} or null>, "response": "<spoken text>"}}"""


def parse_response(raw: Optional[str]) -> dict:
    if not raw:
        return {"slide_index": None, "response": ""}
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", raw, re.DOTALL)
        if match:
            return json.loads(match.group())
        return {"slide_index": None, "response": raw}


async def generate_all_narrations(slides: List[Slide], model: str) -> Dict[int, str]:
    """Generate narration for all slides upfront. Call this when slides are uploaded."""
    global slide_narrations, slide_context

    slide_context = build_slide_context(slides)
    slide_narrations = {}

    client = get_client()

    for slide in slides:
        content = slide.raw_text if slide.raw_text else slide.title
        bullets = "\n".join(f"- {b}" for b in slide.bullets) if slide.bullets else "No bullet points"
        subtitle_text = slide.subtitle if slide.subtitle else ""

        # Use 1-indexed slide number in prompt to match what users see
        prompt = f"""Generate a brief narration for this slide, suitable for spoken presentation.
Aim for 2-4 sentences that an AI voice would read to explain the slide.

Slide {slide.id + 1}: {slide.title}
{subtitle_text}
Content: {content}
Key Points:
{bullets}

Respond with ONLY this JSON format (no other text):
{{"narration": "<2-4 sentence spoken narration>"}}"""
        
        result = await client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": "You are an AI voice narration generator. Always respond with valid JSON only."},
                {"role": "user", "content": prompt}
            ],
            response_format={"type": "json_object"},
            temperature=0.3,
            max_tokens=200,
        )
        
        response = parse_response(result.choices[0].message.content)
        slide_narrations[slide.id] = response.get("narration", f"Slide {slide.id}: {slide.title}")
    
    return slide_narrations


async def get_response(
    slides: List[Slide],
    current_slide: int,
    user_text: str,
    history: list,
    model: str,
) -> dict:
    messages = [{"role": "system", "content": build_system_prompt(slides, include_narrations=True)}]
    messages += history
    # Display as 1-indexed to match what user sees on screen
    messages.append({"role": "user", "content": f"[On slide {current_slide + 1}] {user_text}"})

    result = await get_client().chat.completions.create(
        model=model,
        messages=messages,
        response_format={"type": "json_object"},
        temperature=0,
        max_tokens=300,
    )
    return parse_response(result.choices[0].message.content)


async def generate_intro(slides: List[Slide], model: str) -> str:
    """Opening line when the presentation starts from slide 0."""
    result = await get_client().chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": build_system_prompt(slides, include_narrations=True)},
            {"role": "user", "content": "Welcome the audience and introduce slide 1."},
        ],
        response_format={"type": "json_object"},
        temperature=0.3,
        max_tokens=200,
    )
    return parse_response(result.choices[0].message.content).get("response", "")


async def generate_slide_narration(
    slides: List[Slide], slide_index: int, history: list, model: str
) -> str:
    """Brief narration when the user manually navigates to a slide."""
    if slide_index in slide_narrations:
        return slide_narrations[slide_index]

    messages = [{"role": "system", "content": build_system_prompt(slides, include_narrations=True)}]
    messages += history
    # Display as 1-indexed to match what user sees on screen
    messages.append({"role": "user", "content": f"The user jumped to slide {slide_index + 1}. Introduce it briefly."})

    result = await get_client().chat.completions.create(
        model=model,
        messages=messages,
        response_format={"type": "json_object"},
        temperature=0.3,
        max_tokens=200,
    )
    return parse_response(result.choices[0].message.content).get("response", "")


def get_narration_for_slide(slide_index: int) -> Optional[str]:
    """Get pre-generated narration for a slide."""
    return slide_narrations.get(slide_index)


def get_all_narrations() -> Dict[int, str]:
    """Get all pre-generated narrations."""
    return slide_narrations.copy()


def clear_narrations():
    """Clear stored narrations when new deck is uploaded."""
    global slide_narrations, slide_context
    slide_narrations = {}
    slide_context = ""
