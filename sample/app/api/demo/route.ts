import { NextResponse } from 'next/server'
import { createPresentation, addSlideToPresentation, updatePresentation } from '@/lib/presentation-store'

// Demo slides with placeholder images
const demoSlides = [
  {
    id: 1,
    imageUrl: 'https://placehold.co/1920x1080/1a1a2e/00d4aa?text=Welcome+to+SlideVoice&font=montserrat',
    narration: 'Welcome to SlideVoice, an AI-powered presentation platform. This demo showcases how AI can narrate and explain your slides in real-time. You can navigate using voice commands or keyboard controls.',
  },
  {
    id: 2,
    imageUrl: 'https://placehold.co/1920x1080/1a1a2e/00d4aa?text=AI+Narration+Features&font=montserrat',
    narration: 'Our AI analyzes each slide visually and generates contextual explanations. It can identify charts, diagrams, text, and images to provide comprehensive narration tailored to your content.',
  },
  {
    id: 3,
    imageUrl: 'https://placehold.co/1920x1080/1a1a2e/00d4aa?text=Voice+Control+System&font=montserrat',
    narration: 'Navigate hands-free with voice commands. Say "next slide" to advance, "go back" to return, or "explain the chart" to get detailed explanations about specific elements. The system understands natural language.',
  },
  {
    id: 4,
    imageUrl: 'https://placehold.co/1920x1080/1a1a2e/00d4aa?text=Data+Visualization&font=montserrat',
    narration: 'This slide demonstrates how AI handles data visualizations. When you encounter charts or graphs, you can ask specific questions like "explain the trend" or "what does the data show" for deeper insights.',
  },
  {
    id: 5,
    imageUrl: 'https://placehold.co/1920x1080/1a1a2e/00d4aa?text=Thank+You&font=montserrat',
    narration: 'Thank you for exploring SlideVoice. Upload your own presentations to experience AI-powered narration with your content. Voice commands and keyboard shortcuts make navigation seamless.',
  },
]

export async function POST() {
  try {
    const presentationId = `demo-${Date.now()}`
    
    // Create demo presentation
    createPresentation(presentationId, 'SlideVoice Demo')
    
    // Add demo slides
    for (const slide of demoSlides) {
      addSlideToPresentation(presentationId, slide)
    }
    
    // Mark as ready
    updatePresentation(presentationId, { status: 'ready' })
    
    return NextResponse.json({
      id: presentationId,
      name: 'SlideVoice Demo',
      slides: demoSlides.map(slide => ({
          ...slide,
          title: slide.imageUrl.split('text=')[1]?.split('&')[0]?.replace(/\+/g, ' ') || 'Demo Slide'
      })),
      status: 'ready',
    })
  } catch (error) {
    console.error('Demo creation error:', error)
    return NextResponse.json({ error: 'Failed to create demo' }, { status: 500 })
  }
}
