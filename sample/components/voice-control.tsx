'use client'

import { Volume2, AlertCircle, Wifi, WifiOff, Play, Square, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { useRealtimePresentation } from '@/hooks/use-realtime-presentation'

interface VoiceControlProps {
  voice: ReturnType<typeof useRealtimePresentation>
  currentSlideIndex: number
}

export function VoiceControl({ voice, currentSlideIndex }: VoiceControlProps) {
  const handleInterrupt = () => {
    voice.interrupt()
  }

  const getStatusColor = () => {
    switch (voice.status) {
      case 'idle':
        return 'text-muted-foreground'
      case 'connecting':
        return 'text-yellow-500 animate-pulse'
      case 'connected':
        return 'text-green-500'
      case 'listening':
        return 'text-red-500 animate-pulse'
      case 'thinking':
        return 'text-blue-500 animate-pulse'
      case 'speaking':
        return 'text-purple-500 animate-pulse'
      default:
        return 'text-muted-foreground'
    }
  }

  const getStatusLabel = () => {
    switch (voice.status) {
      case 'idle':
        return 'Idle'
      case 'connecting':
        return 'Connecting...'
      case 'connected':
        return 'Ready'
      case 'listening':
        return 'Listening'
      case 'thinking':
        return 'Thinking...'
      case 'speaking':
        return 'Speaking'
      default:
        return 'Unknown'
    }
  }

  const isListening = voice.status === 'listening'
  const isSpeaking = voice.status === 'speaking'

  return (
    <div className="w-full bg-card border-t border-border p-4">
      <div className="max-w-4xl mx-auto">
        <div className="flex flex-col gap-4">
          {/* Header with controls */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {/* Status indicator */}
              <div className="flex items-center gap-2">
                <div className={cn('w-2 h-2 rounded-full', getStatusColor())} />
                <span className="text-sm font-medium">{getStatusLabel()}</span>
              </div>

              {/* Connection toggle */}
              <button
                onClick={() => (voice.isConnected ? voice.disconnect() : voice.connect())}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm transition-colors',
                  voice.isConnected
                    ? 'bg-green-500/10 text-green-600 hover:bg-green-500/20'
                    : 'bg-secondary text-muted-foreground hover:bg-secondary/80'
                )}
              >
                {voice.isConnected ? (
                  <>
                    <Wifi className="w-4 h-4" />
                    <span>Connected</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-4 h-4" />
                    <span>Disconnected</span>
                  </>
                )}
              </button>
            </div>

            {/* Right side buttons */}
            <div className="flex items-center gap-2">
              {/* Start/Stop presentation */}
              {voice.isConnected && voice.status === 'connected' && (
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => voice.startPresentation(currentSlideIndex)}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                  >
                    <Play className="w-4 h-4" />
                    <span className="text-sm font-medium">Start Narration</span>
                  </button>

                  {voice.savedSlide !== null && !isNaN(voice.savedSlide) && voice.savedSlide !== currentSlideIndex && (
                    <button
                      onClick={() => voice.startPresentation(voice.savedSlide!)}
                      className="flex items-center gap-2 px-4 py-2 rounded-lg bg-secondary text-secondary-foreground hover:bg-secondary/80 transition-colors"
                    >
                      <Play className="w-4 h-4" />
                      <span className="text-sm font-medium">Resume (Slide {voice.savedSlide + 1})</span>
                    </button>
                  )}
                </div>
              )}

              {/* Loading indicator */}
              {voice.status === 'thinking' && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-500/10 text-blue-600">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span className="text-sm">Processing...</span>
                </div>
              )}
            </div>
          </div>

          {/* Mic button and transcript/response area */}
          <div className="flex flex-col gap-3">
            {/* Transcript section */}
            {voice.transcript && (
              <div className="p-3 rounded-lg bg-blue-500/5 border border-blue-500/20">
                <p className="text-sm text-muted-foreground mb-1">You said:</p>
                <p className="text-sm text-foreground">{voice.transcript}</p>
              </div>
            )}

            {/* AI Response section */}
            {voice.aiResponse && (
              <div className={cn(
                'p-3 rounded-lg border',
                voice.status === 'speaking' ? 'bg-purple-500/10 border-purple-500/30' : 'bg-purple-500/5 border-purple-500/20'
              )}>
                <div className="flex items-start gap-2">
                  {voice.status === 'speaking' && (
                    <div className="flex gap-1 mt-1">
                      <div className="w-1 h-3 bg-purple-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                      <div className="w-1 h-3 bg-purple-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                      <div className="w-1 h-3 bg-purple-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                    </div>
                  )}
                  <div className="flex-1">
                    <p className="text-sm text-muted-foreground mb-1">AI Response:</p>
                    <p className="text-sm text-foreground">{voice.aiResponse}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Error section */}
            {voice.error && (
              <div className="p-3 rounded-lg bg-red-500/5 border border-red-500/20 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-red-600">{voice.error}</p>
              </div>
            )}

            {/* VAD listening indicator */}
            {voice.isConnected && (
              <div className="flex justify-center mb-2">
                <div className="flex items-center gap-3 px-4 py-3 rounded-lg bg-blue-500/10 border border-blue-500/30">
                  <div className="flex gap-1">
                    <div className="w-2 h-3 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                    <div className="w-2 h-3 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                    <div className="w-2 h-3 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                  <span className="text-sm text-blue-600 font-medium">
                    {isListening ? 'Listening...' : 'Always listening'}
                  </span>
                </div>
              </div>
            )}

            {/* Interrupt button (visible when speaking) */}
            {isSpeaking && (
              <div className="flex justify-center mb-2">
                <button
                  onClick={handleInterrupt}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-red-500/10 text-red-600 border border-red-500/30 hover:bg-red-500/20 transition-colors"
                >
                  <Square className="w-4 h-4" />
                  <span className="text-sm font-medium">Stop</span>
                </button>
              </div>
            )}

            {/* Help text */}
            <p className="text-center text-xs text-muted-foreground">
              {voice.status === 'speaking'
                ? 'Click Stop to interrupt, or just start speaking!'
                : voice.status === 'listening'
                  ? "Speaking... I'm listening to you."
                  : voice.status === 'thinking'
                    ? 'Processing your request...'
                    : voice.isConnected
                      ? 'Always listening. Say "next slide", "previous", or ask anything.'
                      : 'Click the connection button to connect.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
