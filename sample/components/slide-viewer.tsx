'use client'

import { useState, useCallback, useEffect, useRef, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ChevronLeft, ChevronRight, Loader2, Mic } from 'lucide-react'
import { cn } from '@/lib/utils'
import { NarrationPanel } from './narration-panel'
import { ChatInput } from './chat-input'
import { VoiceControl } from './voice-control'
import { useRealtimePresentation } from '@/hooks/use-realtime-presentation'
import { presentationStore, type Slide } from '@/lib/presentation-store-client'

interface SlideViewerProps {
  presentationId: string
}

interface SlideContent {
  title?: string
  subtitle?: string
  bullets?: string[]
  notes?: string
  rawText?: string
}

function SlideViewerInner({ presentationId }: SlideViewerProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const slideParam = searchParams.get('slide')

  const [presentation, setPresentation] = useState(() => presentationStore.getPresentation(presentationId))

  const [currentSlide, setCurrentSlide] = useState(slideParam ? parseInt(slideParam) - 1 : 0)
  const [narration, setNarration] = useState('')
  const [isNarrating, setIsNarrating] = useState(false)
  const [additionalContext, setAdditionalContext] = useState<string | null>(null)
  const [mode, setMode] = useState<'text' | 'voice'>('text')
  const containerRef = useRef<HTMLDivElement>(null)

  // Voice presentation hook
  const voice = useRealtimePresentation({
    onSlideChange: (slideIndex) => {
      setCurrentSlide(slideIndex)
    },
    slides: presentation?.slides || [],
    currentSlideIndex: currentSlide,
    totalSlides: presentation?.slides?.length || 10,
  })

  useEffect(() => {
    setPresentation(presentationStore.getPresentation(presentationId))
  }, [presentationId])

  useEffect(() => {
    if (presentation?.slides?.length) {
      const url = new URL(window.location.href)
      url.searchParams.set('slide', String(currentSlide + 1))
      router.replace(url.pathname + url.search, { scroll: false })
    }
  }, [currentSlide, presentation?.slides?.length, router])

  useEffect(() => {
    if (slideParam && presentation?.slides?.length) {
      const slideNum = parseInt(slideParam) - 1
      if (slideNum >= 0 && slideNum < presentation.slides.length) {
        setCurrentSlide(slideNum)
      }
    }
  }, [slideParam, presentation?.slides?.length])

  const goToSlide = useCallback(
    (index: number) => {
      if (presentation?.slides?.length && index >= 0 && index < presentation.slides.length) {
        setCurrentSlide(index)
        setNarration('')
        setAdditionalContext(null)
        // Note: Realtime API syncs via tool calls, no manual sync needed
      }
    },
    [presentation?.slides?.length]
  )

  const nextSlide = useCallback(() => {
    goToSlide(currentSlide + 1)
  }, [currentSlide, goToSlide])

  const prevSlide = useCallback(() => {
    goToSlide(currentSlide - 1)
  }, [currentSlide, goToSlide])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) {
        return
      }

      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault()
        nextSlide()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        prevSlide()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [nextSlide, prevSlide])

  if (!presentation) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-8 h-8 text-primary animate-spin" />
          <p className="text-muted-foreground">Loading presentation...</p>
        </div>
      </div>
    )
  }

  if (!presentation.slides?.length) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-muted-foreground">No slides found</p>
      </div>
    )
  }

  const slide = presentation.slides[currentSlide]
  const slideContent = slide as unknown as SlideContent

  const hasImage = slide.imageUrl && !slide.imageUrl.includes('/api/slides/')

  return (
    <div ref={containerRef} className="flex flex-col h-full">
      <div className="flex flex-1 gap-4 p-4 min-h-0">
        <div className="flex-1 flex flex-col items-center justify-center min-w-0">
          <div className="relative w-full max-w-4xl aspect-video bg-secondary/30 rounded-xl overflow-hidden">
            {hasImage ? (
              <img
                src={slide.imageUrl}
                alt={`Slide ${currentSlide + 1}`}
                className="w-full h-full object-contain"
              />
            ) : (
              <SlideContentRenderer content={slideContent} slideNumber={currentSlide + 1} />
            )}
            
            <div className="absolute inset-0 flex items-center justify-between px-4 pointer-events-none">
              <button
                onClick={prevSlide}
                disabled={currentSlide === 0}
                className={cn(
                  'pointer-events-auto p-3 rounded-full bg-background/80 backdrop-blur-sm',
                  'transition-all duration-200',
                  currentSlide === 0 
                    ? 'opacity-30 cursor-not-allowed' 
                    : 'hover:bg-background hover:scale-110'
                )}
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                onClick={nextSlide}
                disabled={currentSlide === presentation.slides.length - 1}
                className={cn(
                  'pointer-events-auto p-3 rounded-full bg-background/80 backdrop-blur-sm',
                  'transition-all duration-200',
                  currentSlide === presentation.slides.length - 1 
                    ? 'opacity-30 cursor-not-allowed' 
                    : 'hover:bg-background hover:scale-110'
                )}
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 mt-4">
            {presentation.slides.map((_: Slide, index: number) => (
              <button
                key={index}
                onClick={() => goToSlide(index)}
                className={cn(
                  'w-2 h-2 rounded-full transition-all duration-200',
                  index === currentSlide 
                    ? 'bg-primary w-6' 
                    : 'bg-secondary hover:bg-muted-foreground'
                )}
              />
            ))}
          </div>

          <p className="mt-2 text-sm text-muted-foreground">
            Slide {currentSlide + 1} of {presentation.slides.length}
          </p>
        </div>

        <NarrationPanel
          presentationId={presentationId}
          slideIndex={currentSlide}
          narration={narration}
          setNarration={setNarration}
          isNarrating={isNarrating}
          setIsNarrating={setIsNarrating}
          additionalContext={additionalContext}
          existingNarration={slide.narration}
          slide={slide}
        />
      </div>

      <div className="w-full border-t border-border bg-card/50 backdrop-blur-sm">
        <div className="max-w-4xl mx-auto px-4 py-2 flex items-center gap-2">
          <div className="flex gap-1">
            <button
              onClick={() => setMode('text')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-sm font-medium transition-colors',
                mode === 'text'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-secondary text-muted-foreground hover:text-foreground'
              )}
            >
              Text
            </button>
            <button
              onClick={() => setMode('voice')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5',
                mode === 'voice'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-secondary text-muted-foreground hover:text-foreground'
              )}
            >
              <Mic className="w-4 h-4" />
              Voice
            </button>
          </div>
        </div>
      </div>

      {mode === 'text' ? (
        <ChatInput
          currentSlide={currentSlide}
          totalSlides={presentation.slides.length}
          onNavigate={goToSlide}
        />
      ) : (
        <VoiceControl voice={voice} currentSlideIndex={currentSlide} />
      )}
    </div>
  )
}

export function SlideViewer({ presentationId }: SlideViewerProps) {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center h-full">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>
    }>
      <SlideViewerInner presentationId={presentationId} />
    </Suspense>
  )
}

function SlideContentRenderer({ content, slideNumber }: { content: SlideContent; slideNumber: number }) {
  return (
    <div className="w-full h-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-slate-900 to-slate-800 text-white">
      <div className="max-w-3xl w-full">
        <div className="mb-6">
          <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">
            Slide {slideNumber}
          </span>
        </div>
        
        {content.title && (
          <h1 className="text-3xl md:text-4xl font-bold mb-4 text-white">
            {content.title}
          </h1>
        )}
        
        {content.subtitle && (
          <p className="text-lg md:text-xl text-slate-300 mb-6">
            {content.subtitle}
          </p>
        )}
        
        {content.bullets && content.bullets.length > 0 && (
          <ul className="space-y-3">
            {content.bullets.map((bullet, index) => (
              <li key={index} className="flex items-start gap-3">
                <span className="mt-2 w-2 h-2 rounded-full bg-primary flex-shrink-0" />
                <span className="text-base md:text-lg text-slate-200">{bullet}</span>
              </li>
            ))}
          </ul>
        )}
        
        {content.notes && (
          <div className="mt-8 p-4 bg-slate-800/50 rounded-lg border border-slate-700">
            <p className="text-sm text-slate-400 italic">
              <span className="font-medium text-slate-500">Notes: </span>
              {content.notes}
            </p>
          </div>
        )}
        
        {!content.title && !content.bullets?.length && (
          <p className="text-slate-500 text-center">No content available for this slide</p>
        )}
      </div>
    </div>
  )
}
