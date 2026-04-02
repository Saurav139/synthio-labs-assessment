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

export interface VoiceCommand {
  type: 'next' | 'previous' | 'goto' | 'explain' | 'unknown'
  slideNumber?: number
  topic?: string
  rawText: string
}
