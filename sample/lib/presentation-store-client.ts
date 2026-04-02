export interface Slide {
  id: number
  imageUrl: string
  narration?: string
  isNarrating?: boolean
  title?: string
  subtitle?: string
  bullets?: string[]
  notes?: string
  rawText?: string
}

export interface Presentation {
  id: string
  name: string
  slides: Slide[]
  currentSlide: number
  status: 'uploading' | 'processing' | 'ready' | 'error'
  createdAt: Date
}

class PresentationStore {
  private presentations = new Map<string, Presentation>()

  createPresentation(id: string, name: string, slides: Slide[]): Presentation {
    const presentation: Presentation = {
      id,
      name,
      slides,
      currentSlide: 0,
      status: 'ready',
      createdAt: new Date(),
    }
    this.presentations.set(id, presentation)
    return presentation
  }

  getPresentation(id: string): Presentation | undefined {
    return this.presentations.get(id)
  }

  updatePresentation(id: string, updates: Partial<Presentation>): Presentation | undefined {
    const presentation = this.presentations.get(id)
    if (!presentation) return undefined
    const updated = { ...presentation, ...updates }
    this.presentations.set(id, updated)
    return updated
  }

  updateSlideNarration(presentationId: string, slideIndex: number, narration: string): Presentation | undefined {
    const presentation = this.presentations.get(presentationId)
    if (!presentation || slideIndex >= presentation.slides.length) return undefined
    presentation.slides[slideIndex].narration = narration
    this.presentations.set(presentationId, presentation)
    return presentation
  }

  getAllPresentations(): Presentation[] {
    return Array.from(this.presentations.values())
  }

  deletePresentation(id: string): boolean {
    return this.presentations.delete(id)
  }
}

export const presentationStore = new PresentationStore()
