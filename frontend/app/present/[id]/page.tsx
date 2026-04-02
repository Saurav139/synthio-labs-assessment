import { Suspense } from 'react'
import { SlideViewer } from '@/components/slide-viewer'
import { Loader2, Layers, Home } from 'lucide-react'
import Link from 'next/link'

interface PresentPageProps {
  params: Promise<{ id: string }>
}

export default async function PresentPage({ params }: PresentPageProps) {
  const { id } = await params

  return (
    <div className="flex flex-col h-screen bg-background">
      {/* Header */}
      <header className="flex items-center justify-between px-4 py-3 border-b border-border bg-card/50 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <div className="p-1.5 rounded-lg bg-primary/10">
            <Layers className="w-5 h-5 text-primary" />
          </div>
          <span className="font-semibold tracking-tight">SlideVoice</span>
        </div>
        
        <Link 
          href="/"
          className="flex items-center gap-2 px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground rounded-lg hover:bg-secondary transition-colors"
        >
          <Home className="w-4 h-4" />
          <span>New Presentation</span>
        </Link>
      </header>

      {/* Main content */}
      <main className="flex-1 min-h-0">
        <Suspense fallback={<LoadingState />}>
          <SlideViewer presentationId={id} />
        </Suspense>
      </main>
    </div>
  )
}

function LoadingState() {
  return (
    <div className="flex items-center justify-center h-full">
      <div className="flex flex-col items-center gap-4">
        <Loader2 className="w-10 h-10 text-primary animate-spin" />
        <p className="text-muted-foreground">Loading presentation...</p>
      </div>
    </div>
  )
}
