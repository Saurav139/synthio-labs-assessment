'use client'

import { useState, useCallback, KeyboardEvent } from 'react'
import { Send, Loader2, MapPin, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ChatInputProps {
  currentSlide: number
  totalSlides: number
  onNavigate: (slideIndex: number) => void
}

type NavigationType = 'next' | 'previous' | 'first' | 'last' | 'question' | null

export function ChatInput({ currentSlide, totalSlides, onNavigate }: ChatInputProps) {
  const [question, setQuestion] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [statusMessage, setStatusMessage] = useState<{ type: NavigationType; slide?: number } | null>(null)

  const handleNavigation = useCallback((navType: NavigationType, targetSlide?: number) => {
    if (navType === 'next') {
      if (currentSlide < totalSlides - 1) {
        onNavigate(currentSlide + 1)
        setStatusMessage({ type: 'next', slide: currentSlide + 2 })
      }
    } else if (navType === 'previous') {
      if (currentSlide > 0) {
        onNavigate(currentSlide - 1)
        setStatusMessage({ type: 'previous', slide: currentSlide })
      }
    } else if (navType === 'first') {
      onNavigate(0)
      setStatusMessage({ type: 'first', slide: 1 })
    } else if (navType === 'last') {
      onNavigate(totalSlides - 1)
      setStatusMessage({ type: 'last', slide: totalSlides })
    } else if (navType === 'question' && targetSlide !== undefined) {
      onNavigate(targetSlide)
      setStatusMessage({ type: 'question', slide: targetSlide + 1 })
    }
  }, [currentSlide, totalSlides, onNavigate])

  const detectNavigationCommand = useCallback((text: string): NavigationType => {
    const lower = text.toLowerCase().trim()
    
    if (lower === 'next' || lower === 'next slide' || lower === 'go next' || lower === 'forward') {
      return 'next'
    }
    if (lower === 'previous' || lower === 'prev' || lower === 'back' || lower === 'last slide' || lower === 'previous slide' || lower === 'go back') {
      return 'previous'
    }
    if (lower === 'first' || lower === 'first slide' || lower === 'start' || lower === 'go to first' || lower === 'go to start') {
      return 'first'
    }
    if (lower === 'last' || lower === 'last slide' || lower === 'end' || lower === 'go to last' || lower === 'go to end') {
      return 'last'
    }
    
    const goToMatch = lower.match(/go to slide (\d+)|slide (\d+)/)
    if (goToMatch) {
      const slideNum = parseInt(goToMatch[1] || goToMatch[2]) - 1
      if (slideNum >= 0 && slideNum < totalSlides) {
        return 'question'
      }
    }
    
    return null
  }, [totalSlides])

  const handleSubmit = useCallback(async () => {
    if (!question.trim() || isLoading) return

    setIsLoading(true)
    setError(null)
    setStatusMessage(null)

    const navType = detectNavigationCommand(question)

    if (navType === 'next') {
      handleNavigation('next')
      setQuestion('')
      setIsLoading(false)
      return
    }
    
    if (navType === 'previous') {
      handleNavigation('previous')
      setQuestion('')
      setIsLoading(false)
      return
    }
    
    if (navType === 'first') {
      handleNavigation('first')
      setQuestion('')
      setIsLoading(false)
      return
    }
    
    if (navType === 'last') {
      handleNavigation('last')
      setQuestion('')
      setIsLoading(false)
      return
    }

    const goToMatch = question.toLowerCase().match(/go to slide (\d+)|slide (\d+)/)
    if (goToMatch) {
      const slideNum = parseInt(goToMatch[1] || goToMatch[2]) - 1
      if (slideNum >= 0 && slideNum < totalSlides) {
        handleNavigation('question', slideNum)
        setQuestion('')
        setIsLoading(false)
        return
      }
    }

    try {
      const response = await fetch('/api/question', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: question.trim(),
          currentSlide,
        }),
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to process question')
      }

      const data = await response.json()
      
      if (data.slide_index !== null && data.slide_index !== undefined) {
        handleNavigation('question', data.slide_index)
      }
      
      setQuestion('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process question')
    } finally {
      setIsLoading(false)
    }
  }, [question, currentSlide, isLoading, handleNavigation, detectNavigationCommand, totalSlides])

  const handleKeyDown = useCallback((e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit()
    }
  }, [handleSubmit])

  return (
    <div className="w-full bg-card border-t border-border p-4">
      <div className="max-w-2xl mx-auto">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <div className="flex-1 relative">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask a question or type 'next', 'previous', 'slide 3'..."
                disabled={isLoading}
                className={cn(
                  'w-full px-4 py-3 pr-12 rounded-xl',
                  'bg-secondary/50 border border-border',
                  'text-foreground placeholder:text-muted-foreground',
                  'focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary',
                  'disabled:opacity-50 disabled:cursor-not-allowed',
                  'transition-all duration-200'
                )}
              />
              <button
                onClick={handleSubmit}
                disabled={!question.trim() || isLoading}
                className={cn(
                  'absolute right-2 top-1/2 -translate-y-1/2',
                  'p-2 rounded-lg',
                  'transition-colors duration-200',
                  question.trim() && !isLoading
                    ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                    : 'bg-secondary text-muted-foreground'
                )}
              >
                {isLoading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Send className="w-5 h-5" />
                )}
              </button>
            </div>
          </div>
          
          <div className="flex items-center justify-center gap-2">
            <button
              onClick={() => handleNavigation('first')}
              disabled={currentSlide === 0}
              className={cn(
                'p-1.5 rounded-md transition-colors',
                currentSlide === 0 
                  ? 'text-muted-foreground/50' 
                  : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
              )}
              title="First slide"
            >
              <ChevronsLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleNavigation('previous')}
              disabled={currentSlide === 0}
              className={cn(
                'p-1.5 rounded-md transition-colors',
                currentSlide === 0 
                  ? 'text-muted-foreground/50' 
                  : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
              )}
              title="Previous slide"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs text-muted-foreground min-w-[80px] text-center">
              {currentSlide + 1} / {totalSlides}
            </span>
            <button
              onClick={() => handleNavigation('next')}
              disabled={currentSlide === totalSlides - 1}
              className={cn(
                'p-1.5 rounded-md transition-colors',
                currentSlide === totalSlides - 1 
                  ? 'text-muted-foreground/50' 
                  : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
              )}
              title="Next slide"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleNavigation('last')}
              disabled={currentSlide === totalSlides - 1}
              className={cn(
                'p-1.5 rounded-md transition-colors',
                currentSlide === totalSlides - 1 
                  ? 'text-muted-foreground/50' 
                  : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
              )}
              title="Last slide"
            >
              <ChevronsRight className="w-4 h-4" />
            </button>
          </div>
          
          {error && (
            <p className="text-sm text-destructive">{error}</p>
          )}
          
          {statusMessage && (
            <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <MapPin className="w-4 h-4 text-primary" />
              <span>
                {statusMessage.type === 'next' && `Moved to slide ${statusMessage.slide}`}
                {statusMessage.type === 'previous' && `Moved to slide ${statusMessage.slide}`}
                {statusMessage.type === 'first' && `Moved to slide 1`}
                {statusMessage.type === 'last' && `Moved to slide ${statusMessage.slide}`}
                {statusMessage.type === 'question' && `Navigated to slide ${statusMessage.slide}`}
              </span>
            </div>
          )}
          
          <p className="text-xs text-muted-foreground text-center">
            Type commands: &quot;next&quot;, &quot;previous&quot;, &quot;first&quot;, &quot;last&quot;, &quot;slide 3&quot;, or ask a question
          </p>
        </div>
      </div>
    </div>
  )
}
