import { streamText } from 'ai'
import { type NextRequest } from 'next/server'
import { getPresentation, updateSlideNarration } from '@/lib/presentation-store'

export async function POST(request: NextRequest) {
  try {
    const { presentationId, slideIndex, additionalContext, slideData } = await request.json()

    // Try to get presentation from store, but fallback to provided slideData
    const presentation = getPresentation(presentationId)
    
    // If we have slideData, we can proceed even without the presentation in server memory
    const slideTitle = slideData?.title || (presentation?.slides[slideIndex] as any)?.title || 'this slide'
    const slideBullets = slideData?.bullets || (presentation?.slides[slideIndex] as any)?.bullets || []
    const presentationName = presentation?.name || 'Presentation'
    const totalSlides = presentation?.slides?.length || 'unknown'

    const slide = presentation?.slides[slideIndex]

    const systemPrompt = `You are an expert presentation narrator. Your job is to explain slides clearly and engagingly based on their title and bullet points.
    
Guidelines:
- Be concise but thorough
- Explain key points and their significance
- Use natural, conversational language
- If the user asks about something specific, focus on that topic
- Keep explanations between 2-4 paragraphs unless more detail is requested`

    const bulletPointsText = slideBullets.length > 0 
      ? `\nKey points:\n- ${slideBullets.join('\n- ')}`
      : ''

    const userPrompt = additionalContext 
      ? `Please explain this slide, focusing on: ${additionalContext}. 
         Presentation: "${presentationName}"
         Slide ${slideIndex + 1}
         Title: ${slideTitle}${bulletPointsText}`
      : `Please explain slide ${slideIndex + 1} from the presentation "${presentationName}". 
         Title: ${slideTitle}${bulletPointsText}
         Provide a clear and engaging narration.`

    const content: any[] = [{ type: 'text', text: userPrompt }]
    
    // Only add vision if we have a real remote URL (OpenAI cannot see local localhost urls)
    if (slide?.imageUrl && slide.imageUrl.startsWith('http')) {
        try {
            content.push({ type: 'image', image: new URL(slide.imageUrl) })
        } catch (e) {
            console.warn('Invalid slide URL for vision:', slide.imageUrl)
        }
    }

    const result = streamText({
      model: 'openai/gpt-4o-mini',
      system: systemPrompt,
      messages: [
        {
          role: 'user',
          content: content,
        },
      ],
      maxOutputTokens: 1000,
      onFinish: async ({ text }) => {
        // Store the narration
        updateSlideNarration(presentationId, slideIndex, text)
      },
    })

    return result.toTextStreamResponse()
  } catch (error) {
    console.error('Narration error:', error)
    return new Response(JSON.stringify({ error: 'Narration failed' }), { 
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    })
  }
}
