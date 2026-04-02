import { put } from '@vercel/blob'
import { type NextRequest, NextResponse } from 'next/server'
import { updatePresentation, addSlideToPresentation, getPresentation } from '@/lib/presentation-store'

export async function POST(request: NextRequest) {
  try {
    const { presentationId, slides } = await request.json()

    if (!presentationId || !slides || !Array.isArray(slides)) {
      return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
    }

    const presentation = getPresentation(presentationId)
    if (!presentation) {
      return NextResponse.json({ error: 'Presentation not found' }, { status: 404 })
    }

    // Process each slide image
    for (let i = 0; i < slides.length; i++) {
      const slideData = slides[i]
      
      // If slideData is a base64 image, upload it
      if (slideData.startsWith('data:image')) {
        const base64Data = slideData.split(',')[1]
        const buffer = Buffer.from(base64Data, 'base64')
        
        const blob = await put(
          `presentations/${presentationId}/slide-${i + 1}.png`,
          buffer,
          {
            access: 'public',
            contentType: 'image/png',
          }
        )

        addSlideToPresentation(presentationId, {
          id: i + 1,
          imageUrl: blob.url,
        })
      } else {
        // If it's already a URL
        addSlideToPresentation(presentationId, {
          id: i + 1,
          imageUrl: slideData,
        })
      }
    }

    updatePresentation(presentationId, { status: 'ready' })

    const updatedPresentation = getPresentation(presentationId)
    return NextResponse.json({
      id: presentationId,
      slideCount: updatedPresentation?.slides.length || 0,
      status: 'ready',
    })
  } catch (error) {
    console.error('Process slides error:', error)
    return NextResponse.json({ error: 'Processing failed' }, { status: 500 })
  }
}
