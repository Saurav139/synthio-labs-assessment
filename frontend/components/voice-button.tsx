'use client'

import { Mic, MicOff } from 'lucide-react'
import { cn } from '@/lib/utils'

interface VoiceButtonProps {
  isListening: boolean
  isSupported: boolean
  transcript: string
  onClick: () => void
  className?: string
}

export function VoiceButton({ 
  isListening, 
  isSupported, 
  transcript, 
  onClick,
  className 
}: VoiceButtonProps) {
  if (!isSupported) {
    return (
      <div className={cn(
        'flex items-center gap-2 px-4 py-2 rounded-lg bg-secondary/50 text-muted-foreground',
        className
      )}>
        <MicOff className="w-5 h-5" />
        <span className="text-sm">Voice not supported</span>
      </div>
    )
  }

  return (
    <div className={cn('flex items-center gap-3', className)}>
      <button
        onClick={onClick}
        className={cn(
          'relative flex items-center justify-center w-14 h-14 rounded-full',
          'transition-all duration-300 ease-out',
          isListening
            ? 'bg-primary text-primary-foreground shadow-lg shadow-primary/30'
            : 'bg-secondary hover:bg-secondary/80 text-foreground'
        )}
      >
        {/* Pulse rings when listening */}
        {isListening && (
          <>
            <span className="absolute inset-0 rounded-full bg-primary animate-ping opacity-25" />
            <span className="absolute inset-[-4px] rounded-full border-2 border-primary/30 animate-pulse" />
          </>
        )}
        
        <Mic className={cn(
          'w-6 h-6 relative z-10',
          isListening && 'animate-pulse'
        )} />
      </button>

      {/* Voice waveform visualization */}
      {isListening && (
        <div className="flex items-center gap-1 h-8">
          {[...Array(5)].map((_, i) => (
            <div
              key={i}
              className="voice-bar w-1 bg-primary rounded-full"
              style={{ 
                height: '100%',
                animationDelay: `${i * 0.1}s` 
              }}
            />
          ))}
        </div>
      )}

      {/* Transcript display */}
      {transcript && (
        <div className="flex-1 px-4 py-2 bg-secondary/50 rounded-lg">
          <p className="text-sm text-foreground truncate">{transcript}</p>
        </div>
      )}
    </div>
  )
}
