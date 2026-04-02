import { type NextRequest, NextResponse } from 'next/server'
import { getPresentation, updatePresentation } from '@/lib/presentation-store'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  
  const presentation = getPresentation(id)
  
  if (!presentation) {
    return NextResponse.json({ error: 'Presentation not found' }, { status: 404 })
  }

  return NextResponse.json(presentation)
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const updates = await request.json()
  
  const presentation = updatePresentation(id, updates)
  
  if (!presentation) {
    return NextResponse.json({ error: 'Presentation not found' }, { status: 404 })
  }

  return NextResponse.json(presentation)
}
