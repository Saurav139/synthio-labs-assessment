import type { Presentation, Slide } from './types'

// In-memory store for presentations (in production, use a database)
const presentations = new Map<string, Presentation>()

export function createPresentation(id: string, name: string): Presentation {
  const presentation: Presentation = {
    id,
    name,
    slides: [],
    currentSlide: 0,
    status: 'uploading',
    createdAt: new Date(),
  }
  presentations.set(id, presentation)
  return presentation
}

export function getPresentation(id: string): Presentation | undefined {
  return presentations.get(id)
}

export function updatePresentation(id: string, updates: Partial<Presentation>): Presentation | undefined {
  const presentation = presentations.get(id)
  if (!presentation) return undefined
  
  const updated = { ...presentation, ...updates }
  presentations.set(id, updated)
  return updated
}

export function addSlideToPresentation(id: string, slide: Slide): Presentation | undefined {
  const presentation = presentations.get(id)
  if (!presentation) return undefined
  
  presentation.slides.push(slide)
  presentations.set(id, presentation)
  return presentation
}

export function updateSlideNarration(
  presentationId: string, 
  slideIndex: number, 
  narration: string
): Presentation | undefined {
  const presentation = presentations.get(presentationId)
  if (!presentation || slideIndex >= presentation.slides.length) return undefined
  
  presentation.slides[slideIndex].narration = narration
  presentations.set(presentationId, presentation)
  return presentation
}

export function getAllPresentations(): Presentation[] {
  return Array.from(presentations.values())
}

export function deletePresentation(id: string): boolean {
  return presentations.delete(id)
}
