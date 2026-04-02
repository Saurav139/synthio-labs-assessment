import { type NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData()
    const file = formData.get('file') as File

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    if (!file.type.includes('pdf') && !file.type.includes('image')) {
      return NextResponse.json({ error: 'Please upload a PDF or image file' }, { status: 400 })
    }

    const presentationId = crypto.randomUUID()
    
    const arrayBuffer = await file.arrayBuffer()
    const base64 = Buffer.from(arrayBuffer).toString('base64')
    const dataUrl = `data:${file.type};base64,${base64}`

    if (file.type.includes('image')) {
      return NextResponse.json({
        id: presentationId,
        name: file.name,
        status: 'ready',
        slides: [{ id: 1, imageUrl: dataUrl }],
        fileType: 'image',
      })
    }

    return NextResponse.json({
      id: presentationId,
      name: file.name,
      status: 'processing',
      pdfDataUrl: dataUrl,
      fileType: 'pdf',
    })
  } catch (error) {
    console.error('Upload error:', error)
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 })
  }
}
