'use client'

import { useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { UploadZone } from '@/components/upload-zone'
import { SettingsDialog } from '@/components/settings-dialog'
import { Layers, Mic, Sparkles, Play, Loader2 } from 'lucide-react'
import { presentationStore } from '@/lib/presentation-store-client'

interface Slide {
  id: number
  imageUrl: string
  title?: string
  subtitle?: string
  bullets?: string[]
  notes?: string
  rawText?: string
  narration?: string
}

interface UploadResponse {
  id: string
  name: string
  status: string
  isProcessing?: boolean
  slides?: Slide[]
  narrations?: Record<number, string>
}

export default function HomePage() {
  const router = useRouter()
  const [uploadState, setUploadState] = useState<{
    presentationId: string
    isProcessing?: boolean
  } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoadingDemo, setIsLoadingDemo] = useState(false)

  const handleTryDemo = useCallback(async () => {
    setIsLoadingDemo(true)
    setError(null)
    try {
      const response = await fetch('/api/demo', { method: 'POST' })
      if (!response.ok) throw new Error('Failed to load demo')
      const data = await response.json()
      
      // Save to client-side store
      if (data.slides) {
        presentationStore.createPresentation(data.id, data.name, data.slides)
      }
      
      router.push(`/present/${data.id}`)
    } catch {
      setError('Failed to load demo presentation')
      setIsLoadingDemo(false)
    }
  }, [router])

  const handleUploadComplete = useCallback((response: UploadResponse) => {
    if (response.status === 'processing') {
      setUploadState({ presentationId: response.id, isProcessing: true })
    } else if (response.slides?.length) {
      if (response.narrations) {
        response.slides = response.slides.map(slide => ({
          ...slide,
          narration: response.narrations?.[slide.id] || slide.narration,
        }))
      }
      presentationStore.createPresentation(response.id, response.name, response.slides)
      router.push(`/present/${response.id}`)
    }
  }, [router])

  const handleProcessingComplete = useCallback((slides: Slide[]) => {
    if (uploadState) {
      presentationStore.createPresentation(uploadState.presentationId, 'Presentation', slides)
      router.push(`/present/${uploadState.presentationId}`)
    }
  }, [router, uploadState])

  const handleError = useCallback((errorMessage: string) => {
    setError(errorMessage)
    setUploadState(null)
  }, [])

  return (
    <main className="min-h-screen bg-background">
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-transparent" />
        <div className="absolute top-0 right-0 w-96 h-96 bg-primary/10 rounded-full blur-3xl" />
        
        <div className="relative max-w-5xl mx-auto px-6 py-16 md:py-24">
          <header className="flex items-center justify-between mb-16">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-primary/10">
                <Layers className="w-6 h-6 text-primary" />
              </div>
              <span className="text-xl font-semibold tracking-tight">SlideVoice</span>
            </div>
            
            <SettingsDialog />
          </header>

          <div className="flex flex-col items-center text-center mb-12">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 mb-6 rounded-full bg-primary/10 text-primary text-sm font-medium">
              <Sparkles className="w-4 h-4" />
              AI-Powered Presentation Narration
            </div>
            
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight text-balance mb-4">
              Your slides,{' '}
              <span className="text-primary">narrated by AI</span>
            </h1>
            
            <p className="text-lg md:text-xl text-muted-foreground max-w-2xl text-balance">
              Upload your slide deck and let AI explain each slide. Navigate with your voice 
              and get instant explanations on any topic.
            </p>

            <button
              onClick={handleTryDemo}
              disabled={isLoadingDemo}
              className="mt-6 inline-flex items-center gap-2 px-6 py-3 rounded-full bg-primary text-primary-foreground font-medium hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {isLoadingDemo ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Loading Demo...
                </>
              ) : (
                <>
                  <Play className="w-5 h-5" />
                  Try Demo Presentation
                </>
              )}
            </button>
          </div>

          <div className="max-w-xl mx-auto">
            <p className="text-center text-sm text-muted-foreground mb-4">Or upload your own slides</p>
            {error && (
              <div className="mb-4 p-4 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm">
                {error}
                <button 
                  onClick={() => setError(null)}
                  className="ml-2 underline hover:no-underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            {uploadState?.isProcessing ? (
               <div className="bg-card border border-border rounded-xl overflow-hidden p-8 flex flex-col items-center gap-4 text-center">
                 <Sparkles className="w-8 h-8 text-primary animate-pulse" />
                 <p className="font-medium text-foreground">Processing Presentation...</p>
                 <p className="text-sm text-muted-foreground">Your slide details are being extracted for AI narration.</p>
               </div>
            ) : (
              <UploadZone
                onUploadComplete={handleUploadComplete}
                onError={handleError}
              />
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-16">
            <FeatureCard
              icon={<Layers className="w-5 h-5" />}
              title="Upload PPTX"
              description="Simply drag and drop your Microsoft PowerPoint (.pptx) file to get started."
            />
            <FeatureCard
              icon={<Sparkles className="w-5 h-5" />}
              title="AI Narration"
              description="Each slide is analyzed and explained by AI in clear, engaging language."
            />
            <FeatureCard
              icon={<Mic className="w-5 h-5" />}
              title="Voice Control"
              description='Navigate with voice commands like "next slide" or "explain the chart".'
            />
          </div>
        </div>
      </div>
    </main>
  )
}

function FeatureCard({ 
  icon, 
  title, 
  description 
}: { 
  icon: React.ReactNode
  title: string
  description: string 
}) {
  return (
    <div className="flex flex-col gap-3 p-6 rounded-xl bg-card border border-border hover:border-primary/30 transition-colors">
      <div className="flex items-center gap-3">
        <div className="p-2 rounded-lg bg-primary/10 text-primary">
          {icon}
        </div>
        <h3 className="font-medium">{title}</h3>
      </div>
      <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
    </div>
  )
}
