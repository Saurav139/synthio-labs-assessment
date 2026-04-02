'use client'

import { useEffect, useState, useCallback } from 'react'
import { Loader2, CheckCircle2 } from 'lucide-react'
import * as pdfjsLib from 'pdfjs-dist'

if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = `/pdf.worker.min.mjs`
}

interface Slide {
  id: number
  imageUrl: string
}

interface PDFProcessorProps {
  pdfDataUrl: string
  presentationId: string
  onComplete: (slides: Slide[]) => void
  onError: (error: string) => void
}

export function PDFProcessor({ pdfDataUrl, presentationId, onComplete, onError }: PDFProcessorProps) {
  const [progress, setProgress] = useState(0)
  const [status, setStatus] = useState<'loading' | 'processing' | 'complete' | 'error'>('loading')
  const [totalPages, setTotalPages] = useState(0)
  const [currentPage, setCurrentPage] = useState(0)

  const processPDF = useCallback(async () => {
    try {
      setStatus('loading')
      
      const loadingTask = pdfjsLib.getDocument(pdfDataUrl)
      const pdf = await loadingTask.promise
      
      setTotalPages(pdf.numPages)
      setStatus('processing')
      
      const slides: Slide[] = []
      
      for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        setCurrentPage(pageNum)
        setProgress((pageNum / pdf.numPages) * 100)
        
        const page = await pdf.getPage(pageNum)
        const scale = 2
        const viewport = page.getViewport({ scale })
        
        const canvas = document.createElement('canvas')
        const context = canvas.getContext('2d')
        if (!context) throw new Error('Could not get canvas context')
        
        canvas.width = viewport.width
        canvas.height = viewport.height
        
        await page.render({
          canvasContext: context,
          viewport: viewport,
        }).promise
        
        const imageData = canvas.toDataURL('image/png')
        slides.push({ id: pageNum, imageUrl: imageData })
      }
      
      setProgress(100)
      setStatus('complete')
      
      setTimeout(() => {
        onComplete(slides)
      }, 500)
      
    } catch (error) {
      console.error('PDF processing error:', error)
      setStatus('error')
      onError(error instanceof Error ? error.message : 'Failed to process PDF')
    }
  }, [pdfDataUrl, onComplete, onError])

  useEffect(() => {
    processPDF()
  }, [processPDF])

  return (
    <div className="flex flex-col items-center justify-center gap-6 p-8">
      <div className="relative">
        {status === 'complete' ? (
          <CheckCircle2 className="w-16 h-16 text-primary" />
        ) : status === 'error' ? (
          <div className="w-16 h-16 rounded-full bg-destructive/20 flex items-center justify-center">
            <span className="text-2xl text-destructive">!</span>
          </div>
        ) : (
          <Loader2 className="w-16 h-16 text-primary animate-spin" />
        )}
      </div>
      
      <div className="flex flex-col items-center gap-2 text-center">
        <h3 className="text-lg font-medium text-foreground">
          {status === 'loading' && 'Loading PDF...'}
          {status === 'processing' && `Processing slide ${currentPage} of ${totalPages}`}
          {status === 'complete' && 'Processing complete!'}
          {status === 'error' && 'Processing failed'}
        </h3>
        
        {status !== 'error' && status !== 'complete' && (
          <div className="w-64 h-2 bg-secondary rounded-full overflow-hidden">
            <div 
              className="h-full bg-primary transition-all duration-300 rounded-full"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
        
        <p className="text-sm text-muted-foreground">
          {status === 'loading' && 'Fetching your presentation...'}
          {status === 'processing' && 'Converting pages to images...'}
          {status === 'complete' && 'Ready to present!'}
          {status === 'error' && 'Please try uploading again.'}
        </p>
      </div>
    </div>
  )
}
