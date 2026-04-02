'use client'

import { useEffect, useCallback, useRef } from 'react'
import { MessageSquare, Loader2, RefreshCw } from 'lucide-react'
import { cn } from '@/lib/utils'

interface NarrationPanelProps {
  presentationId: string
  slideIndex: number
  narration: string
  setNarration: (narration: string) => void
  isNarrating: boolean
  setIsNarrating: (isNarrating: boolean) => void
  additionalContext: string | null
  existingNarration?: string
  slide?: { title?: string; bullets?: string[]; rawText?: string }
}

export function NarrationPanel({
  presentationId,
  slideIndex,
  narration,
  setNarration,
  isNarrating,
  setIsNarrating,
  additionalContext,
  existingNarration,
  slide,
}: NarrationPanelProps) {
  const abortControllerRef = useRef<AbortController | null>(null)
  const lastRequestRef = useRef<string>('')

  const fetchNarration = useCallback(async (context?: string | null) => {
    // Create a unique request key
    const requestKey = `${presentationId}-${slideIndex}-${context || ''}`
    
    // Skip if we already have this exact narration or it's the same request
    if (lastRequestRef.current === requestKey && narration) return
    
    // Abort any existing request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }

    // Use existing narration if available and no additional context
    if (existingNarration && !context) {
      setNarration(existingNarration)
      return
    }

    const controller = new AbortController()
    abortControllerRef.current = controller
    lastRequestRef.current = requestKey

    setIsNarrating(true)
    setNarration('')

    try {
      const response = await fetch('/api/narrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          presentationId,
          slideIndex,
          additionalContext: context,
          slideData: slide ? {
            title: slide.title,
            bullets: slide.bullets,
            rawText: slide.rawText
          } : undefined
        }),
        signal: controller.signal,
      })

      if (!response.ok) {
        throw new Error('Failed to get narration')
      }

      const reader = response.body?.getReader()
      if (!reader) throw new Error('No reader')

      const decoder = new TextDecoder()
      let fullText = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        const chunk = decoder.decode(value, { stream: true })
        fullText += chunk
        setNarration(fullText)
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        return
      }
      console.error('Narration error:', error)
      setNarration('Failed to generate narration. Please try again.')
    } finally {
      setIsNarrating(false)
    }
  }, [presentationId, slideIndex, existingNarration, narration, setNarration, setIsNarrating])

  // Fetch narration when slide changes or additional context is provided
  useEffect(() => {
    fetchNarration(additionalContext)
  }, [slideIndex, additionalContext, fetchNarration])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
    }
  }, [])

  const handleRefresh = () => {
    lastRequestRef.current = ''
    fetchNarration(additionalContext)
  }

  return (
    <div className="w-96 flex flex-col bg-card rounded-xl border border-border overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-border">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-primary" />
          <h3 className="font-medium">AI Narration</h3>
        </div>
        <button
          onClick={handleRefresh}
          disabled={isNarrating}
          className={cn(
            'p-2 rounded-lg transition-colors',
            isNarrating 
              ? 'text-muted-foreground cursor-not-allowed' 
              : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
          )}
        >
          <RefreshCw className={cn('w-4 h-4', isNarrating && 'animate-spin')} />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4">
        {isNarrating && !narration ? (
          <div className="flex items-center gap-3 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
            <span>Generating narration...</span>
          </div>
        ) : narration ? (
          <div className="prose prose-sm prose-invert max-w-none">
            <p className="text-foreground leading-relaxed whitespace-pre-wrap">
              {narration}
              {isNarrating && (
                <span className="inline-block w-2 h-4 ml-1 bg-primary animate-pulse" />
              )}
            </p>
          </div>
        ) : (
          <p className="text-muted-foreground">
            Click refresh to generate narration for this slide.
          </p>
        )}
      </div>

      {/* Context indicator */}
      {additionalContext && (
        <div className="p-3 border-t border-border bg-secondary/30">
          <p className="text-xs text-muted-foreground">
            Focusing on: <span className="text-primary">{additionalContext}</span>
          </p>
        </div>
      )}
    </div>
  )
}
