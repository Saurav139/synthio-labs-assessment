import { type NextRequest, NextResponse } from 'next/server'

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8000'

export async function POST(request: NextRequest) {
  try {
    const { question, currentSlide } = await request.json()

    if (!question) {
      return NextResponse.json({ error: 'Question is required' }, { status: 400 })
    }

    const response = await fetch(`${BACKEND_URL}/api/question`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, currentSlide }),
    })

    if (!response.ok) {
      return NextResponse.json({ error: 'Failed to process question' }, { status: response.status })
    }

    const data = await response.json()
    return NextResponse.json(data)
  } catch (error) {
    console.error('Question error:', error)
    return NextResponse.json({ error: 'Failed to process question' }, { status: 500 })
  }
}
