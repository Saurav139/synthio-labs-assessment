import { type NextRequest, NextResponse } from 'next/server'

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8000'

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData()
    const file = formData.get('file') as File

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    if (!file.name.toLowerCase().endsWith('.pptx')) {
      return NextResponse.json({ error: 'Only .pptx files are supported' }, { status: 400 })
    }

    const backendFormData = new FormData()
    backendFormData.append('file', file)

    const response = await fetch(`${BACKEND_URL}/api/slides/upload`, {
      method: 'POST',
      body: backendFormData,
    })

    if (!response.ok) {
      const contentType = response.headers.get('content-type')
      let errorMessage = 'Upload failed'
      
      if (contentType?.includes('application/json')) {
        const error = await response.json()
        errorMessage = error.detail || errorMessage
      } else {
        errorMessage = `Backend error: ${response.status}`
      }
      
      return NextResponse.json({ error: errorMessage }, { status: response.status })
    }

    const data = await response.json()

    return NextResponse.json({
      id: crypto.randomUUID(),
      name: file.name,
      status: 'ready',
      slides: data.slides.map((slide: { id: number; title: string; subtitle?: string; bullets: string[]; notes?: string; raw_text: string }) => ({
        id: slide.id,
        imageUrl: `/api/slides/image/${slide.id}`,
        title: slide.title,
        subtitle: slide.subtitle,
        bullets: slide.bullets,
        notes: slide.notes,
        rawText: slide.raw_text,
      })),
      narrations: data.narrations || {},
      slideCount: data.slide_count,
    })
  } catch (error) {
    console.error('PPTX upload error:', error)
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 })
  }
}

export async function GET() {
  try {
    const response = await fetch(`${BACKEND_URL}/api/slides`)
    
    if (!response.ok) {
      return NextResponse.json({ error: 'Failed to get slides' }, { status: response.status })
    }

    const data = await response.json()
    return NextResponse.json(data)
  } catch (error) {
    console.error('Get slides error:', error)
    return NextResponse.json({ error: 'Failed to get slides' }, { status: 500 })
  }
}
