'use client'

import { useState, useRef, useCallback, useEffect } from 'react'

type VoiceStatus = 'idle' | 'connecting' | 'connected' | 'listening' | 'processing' | 'speaking'

interface UseVoicePresentationProps {
  onSlideChange?: (slideIndex: number) => void
}

interface UseVoicePresentationReturn {
  status: VoiceStatus
  isConnected: boolean
  error: string | null
  connect: () => Promise<void>
  disconnect: () => void
  startPresentation: (resumeSlide?: number) => void
  startListening: () => void
  stopListening: () => void
  interrupt: () => void
}

export function useVoicePresentation({ onSlideChange }: UseVoicePresentationProps = {}): UseVoicePresentationReturn {
  const [status, setStatus] = useState<VoiceStatus>('idle')
  const [isConnected, setIsConnected] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const wsRef = useRef<WebSocket | null>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const audioElementRef = useRef<HTMLAudioElement | null>(null)
  const audioChunksRef = useRef<Uint8Array[]>([])
  const listeningRef = useRef(false)
  const sentAudioRef = useRef(0)

  const getWsUrl = useCallback(() => {
    const baseUrl = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8000'
    return baseUrl.replace(/^http/, 'ws') + '/ws'
  }, [])

  const sendMessage = useCallback((data: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data))
    }
  }, [])

  const handleWsMessage = useCallback(
    (event: Event) => {
      const wsEvent = event as MessageEvent

      // Binary = audio chunk
      if (wsEvent.data instanceof ArrayBuffer) {
        audioChunksRef.current.push(new Uint8Array(wsEvent.data))
        console.log(`[Audio] Chunk: ${wsEvent.data.byteLength} bytes, total: ${audioChunksRef.current.length}`)
        return
      }

      // Text = JSON
      if (typeof wsEvent.data === 'string') {
        try {
          const msg = JSON.parse(wsEvent.data)
          console.log(`[WS] ${msg.type}`)

          if (msg.type === 'slide_change') {
            const idx = msg.slide_index as number
            onSlideChange?.(idx)
          } else if (msg.type === 'ai_response_text') {
            setStatus('speaking')
          } else if (msg.type === 'tts_done') {
            console.log(`[Audio] Playing ${audioChunksRef.current.length} chunks`)
            playAudio()
          } else if (msg.type === 'interrupted') {
            if (audioElementRef.current) {
              audioElementRef.current.pause()
            }
            audioChunksRef.current = []
            setStatus('connected')
          }
        } catch (err) {
          console.error('[WS] Parse error:', err)
        }
      }
    },
    [onSlideChange]
  )

  const playAudio = useCallback(() => {
    if (audioChunksRef.current.length === 0) {
      console.log('[Audio] No chunks to play')
      setStatus('connected')
      return
    }

    const totalLength = audioChunksRef.current.reduce((sum, chunk) => sum + chunk.length, 0)
    const audioData = new Uint8Array(totalLength)
    let offset = 0

    for (const chunk of audioChunksRef.current) {
      audioData.set(chunk, offset)
      offset += chunk.length
    }
    audioChunksRef.current = []

    const blob = new Blob([audioData], { type: 'audio/mpeg' })
    const url = URL.createObjectURL(blob)

    if (!audioElementRef.current) {
      audioElementRef.current = new Audio()
      audioElementRef.current.volume = 1.0
    }

    audioElementRef.current.src = url
    audioElementRef.current.play().catch(err => {
      console.error('[Audio] Play failed:', err)
      setStatus('connected')
    })

    audioElementRef.current.onended = () => {
      console.log('[Audio] Finished')
      setStatus('connected')
      URL.revokeObjectURL(url)
    }
  }, [])

  const connect = useCallback(async () => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      return
    }

    setStatus('connecting')
    setError(null)

    try {
      const wsUrl = getWsUrl()
      console.log(`[WS] Connecting to ${wsUrl}`)
      const ws = new WebSocket(wsUrl)
      ws.binaryType = 'arraybuffer'

      ws.onopen = () => {
        console.log('[WS] Connected')
        wsRef.current = ws
        setStatus('connected')
        setIsConnected(true)
      }

      ws.onmessage = handleWsMessage

      ws.onerror = (e: Event) => {
        console.error('[WS] Error:', e)
        setError('Connection error')
        setStatus('idle')
      }

      ws.onclose = () => {
        console.log('[WS] Closed')
        wsRef.current = null
        setIsConnected(false)
        setStatus('idle')
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connection failed'
      console.error('[WS] Connect error:', msg)
      setError(msg)
      setStatus('idle')
    }
  }, [getWsUrl, handleWsMessage])

  const disconnect = useCallback(() => {
    stopListening()
    if (audioElementRef.current) {
      audioElementRef.current.pause()
    }
    if (wsRef.current) {
      wsRef.current.close()
      wsRef.current = null
    }
    setIsConnected(false)
    setStatus('idle')
  }, [])

  const startPresentation = useCallback((resumeSlide?: number) => {
    console.log(`[Presentation] Start${resumeSlide ? ` from slide ${resumeSlide}` : ''}`)
    sendMessage({ type: 'start_presentation' })
    if (resumeSlide !== undefined && resumeSlide > 0) {
      setTimeout(() => {
        sendMessage({ type: 'goto_slide', slide_index: resumeSlide })
      }, 100)
    }
  }, [sendMessage])

  const startListening = useCallback(async () => {
    if (!isConnected || listeningRef.current) {
      console.log('[Mic] Not ready')
      return
    }

    try {
      console.log('[Mic] Starting...')

      // If AI is currently speaking, interrupt it
      if (status === 'speaking') {
        console.log('[Interrupt] User started speaking during AI response')
        sendMessage({ type: 'interrupt' })
        if (audioElementRef.current) {
          audioElementRef.current.pause()
          audioElementRef.current.currentTime = 0
        }
        audioChunksRef.current = []
      }

      sentAudioRef.current = 0
      setStatus('listening')
      setError(null)
      listeningRef.current = true

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
      streamRef.current = stream

      const recorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm;codecs=opus',
      })
      mediaRecorderRef.current = recorder

      sentAudioRef.current = 0

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0 && wsRef.current?.readyState === WebSocket.OPEN) {
          event.data.arrayBuffer().then(buffer => {
            sentAudioRef.current += buffer.byteLength
            wsRef.current?.send(buffer)
          })
        }
      }

      recorder.start(100)
      console.log('[Mic] Recording started')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Mic failed'
      console.error('[Mic] Error:', msg)
      setError(msg)
      setStatus('connected')
      listeningRef.current = false
    }
  }, [isConnected, status, sendMessage])

  const stopListening = useCallback(() => {
    if (!listeningRef.current) return

    console.log('[Mic] Stopping...')
    listeningRef.current = false

    if (mediaRecorderRef.current?.state === 'recording') {
      mediaRecorderRef.current.stop()
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop())
      streamRef.current = null
    }

    // Only send end_utterance if user said something (> 5000 bytes)
    const audioSize = sentAudioRef.current
    if (audioSize > 5000) {
      console.log(`[STT] Detected speech (${audioSize} bytes), sending end_utterance`)
      // Send immediately without delay
      // NOTE: Backend will transcribe and handle as either command or question
      sendMessage({ type: 'end_utterance' })
      setStatus('processing')
    } else {
      console.log(`[STT] Too quiet (${audioSize} bytes), ignoring`)
      setStatus('connected')
    }
  }, [sendMessage])

  const interrupt = useCallback(() => {
    console.log('[Interrupt]')
    sentAudioRef.current = 0
    stopListening()
    sendMessage({ type: 'interrupt' })
    if (audioElementRef.current) {
      audioElementRef.current.pause()
      audioElementRef.current.currentTime = 0
    }
    audioChunksRef.current = []
    setStatus('connected')
  }, [stopListening, sendMessage])

  useEffect(() => {
    return () => {
      disconnect()
    }
  }, [disconnect])

  return {
    status,
    isConnected,
    error,
    connect,
    disconnect,
    startPresentation,
    startListening,
    stopListening,
    interrupt,
  }
}
