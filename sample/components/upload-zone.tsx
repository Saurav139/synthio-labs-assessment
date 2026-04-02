'use client'

import { useState, useCallback, useRef } from 'react'
import { Upload, FileImage, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

interface Slide {
  id: number
  imageUrl: string
  title?: string
  subtitle?: string
  bullets?: string[]
  notes?: string
  rawText?: string
}

interface UploadResponse {
  id: string
  name: string
  status: string
  pdfDataUrl?: string
  slides?: Slide[]
  narrations?: Record<number, string>
}

interface UploadZoneProps {
  onUploadComplete: (response: UploadResponse) => void
  onError: (error: string) => void
}

export function UploadZone({ onUploadComplete, onError }: UploadZoneProps) {
  const [isDragging, setIsDragging] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleUpload = useCallback(async (file: File) => {
    setIsUploading(true)
    setUploadProgress(0)

    const progressInterval = setInterval(() => {
      setUploadProgress(prev => Math.min(prev + 10, 90))
    }, 200)

    try {
      const formData = new FormData()
      formData.append('file', file)

      const endpoint = '/api/upload-pptx'

      const response = await fetch(endpoint, {
        method: 'POST',
        body: formData,
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Upload failed')
      }

      const data = await response.json()
      setUploadProgress(100)
      
      onUploadComplete(data)
    } catch (error) {
      onError(error instanceof Error ? error.message : 'Upload failed')
    } finally {
      clearInterval(progressInterval)
      setIsUploading(false)
      setUploadProgress(0)
    }
  }, [onUploadComplete, onError])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)

    const file = e.dataTransfer.files[0]
    if (file) {
      handleUpload(file)
    }
  }, [handleUpload])

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }, [])

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      handleUpload(file)
    }
  }, [handleUpload])

  return (
    <div
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onClick={() => fileInputRef.current?.click()}
      className={cn(
        'relative flex flex-col items-center justify-center gap-4 p-12',
        'border-2 border-dashed rounded-xl cursor-pointer',
        'transition-all duration-300 ease-out',
        isDragging
          ? 'border-primary bg-primary/10 scale-[1.02]'
          : 'border-border hover:border-primary/50 hover:bg-secondary/30',
        isUploading && 'pointer-events-none'
      )}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".pptx"
        onChange={handleFileSelect}
        className="hidden"
      />

      {isUploading ? (
        <>
          <div className="relative">
            <Loader2 className="w-12 h-12 text-primary animate-spin" />
          </div>
          <div className="flex flex-col items-center gap-2">
            <p className="text-foreground font-medium">Uploading...</p>
            <div className="w-48 h-1.5 bg-secondary rounded-full overflow-hidden">
              <div 
                className="h-full bg-primary transition-all duration-200 rounded-full"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
            <p className="text-sm text-muted-foreground">{uploadProgress}%</p>
          </div>
        </>
      ) : (
        <>
          <div className={cn(
            'p-4 rounded-full transition-colors',
            isDragging ? 'bg-primary/20' : 'bg-secondary'
          )}>
            {isDragging ? (
              <FileImage className="w-10 h-10 text-primary" />
            ) : (
              <Upload className="w-10 h-10 text-muted-foreground" />
            )}
          </div>
          <div className="flex flex-col items-center gap-1 text-center">
            <p className="text-foreground font-medium">
              {isDragging ? 'Drop your file here' : 'Drop your slide deck here'}
            </p>
            <p className="text-sm text-muted-foreground">
              or click to browse (.pptx)
            </p>
          </div>
        </>
      )}
    </div>
  )
}
