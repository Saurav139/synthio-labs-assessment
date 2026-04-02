import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
  try {
    const apiKey = process.env.OPENAI_API_KEY

    if (!apiKey) {
      return NextResponse.json(
        { error: 'OPENAI_API_KEY not configured' },
        { status: 500 }
      )
    }

    // Fetch current config from backend for voice setting
    let voice = 'alloy'
    try {
      const configRes = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8000'}/api/config`)
      if (configRes.ok) {
        const config = await configRes.json()
        voice = config.tts_voice || 'alloy'
      }
    } catch (err) {
      console.warn('[Realtime Session] Using default voice due to config fetch failure')
    }

    // Create ephemeral session token
    const response = await fetch('https://api.openai.com/v1/realtime/sessions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-realtime-preview',
        voice: voice,
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      console.error('[Realtime Session] Creation failed with status:', response.status, 'Error:', JSON.stringify(error, null, 2))
      return NextResponse.json(
        { 
          error: error.error?.message || 'Failed to create session',
          details: error 
        },
        { status: response.status }
      )
    }

    const sessionData = await response.json()
    const token = sessionData.client_secret.value

    console.log('[Realtime Session] Created successfully')

    return NextResponse.json({ token })
  } catch (error) {
    console.error('[Realtime Session] Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
