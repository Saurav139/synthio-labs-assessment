import { generateText, Output } from 'ai'
import { type NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const VoiceCommandSchema = z.object({
  type: z.enum(['next', 'previous', 'goto', 'explain', 'unknown']),
  slideNumber: z.number().nullable(),
  topic: z.string().nullable(),
})

export async function POST(request: NextRequest) {
  try {
    const { transcript, totalSlides, currentSlide } = await request.json()

    if (!transcript) {
      return NextResponse.json({ error: 'No transcript provided' }, { status: 400 })
    }

    const result = await generateText({
      model: 'openai/gpt-4o-mini',
      output: Output.object({
        schema: VoiceCommandSchema,
      }),
      prompt: `Parse this voice command for a slide presentation viewer.
      
Current context:
- Total slides: ${totalSlides}
- Current slide: ${currentSlide + 1}

Voice command: "${transcript}"

Determine the intent:
- "next" - user wants to go to next slide (e.g., "next slide", "go forward", "continue")
- "previous" - user wants to go back (e.g., "previous slide", "go back", "back up")
- "goto" - user wants to go to a specific slide (extract the slide number)
- "explain" - user wants explanation about something specific (extract the topic)
- "unknown" - cannot determine intent

For "explain" commands like "explain the chart" or "tell me more about X", extract the topic.
For "goto" commands, extract the slide number if mentioned.
For "previous" with additional context like "go back and explain X", set type to "previous" and include the topic.`,
    })

    return NextResponse.json({
      command: result.object,
      rawText: transcript,
    })
  } catch (error) {
    console.error('Voice command parsing error:', error)
    return NextResponse.json({ error: 'Failed to parse command' }, { status: 500 })
  }
}
