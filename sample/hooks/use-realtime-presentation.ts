'use client'

import { useState, useRef, useCallback, useEffect } from 'react'

type VoiceStatus = 'idle' | 'connecting' | 'connected' | 'listening' | 'thinking' | 'speaking'

interface UseRealtimePresentationProps {
  onSlideChange?: (slideIndex: number) => void
  slides?: Array<{ title?: string; bullets?: string[]; rawText?: string }>
  currentSlideIndex?: number
  totalSlides?: number
}

interface UseRealtimePresentationReturn {
  status: VoiceStatus
  isConnected: boolean
  error: string | null
  transcript: string
  aiResponse: string
  savedSlide: number | null
  connect: () => Promise<void>
  disconnect: () => void
  startPresentation: (resumeSlide?: number) => void
  startListening: () => void
  stopListening: () => void
  interrupt: () => void
}

export function useRealtimePresentation({
  onSlideChange,
  slides = [],
  currentSlideIndex = 0,
  totalSlides = 10,
}: UseRealtimePresentationProps = {}): UseRealtimePresentationReturn {
  const [status, setStatus] = useState<VoiceStatus>('idle')
  const [isConnected, setIsConnected] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [transcript, setTranscript] = useState('')
  const [aiResponse, setAiResponse] = useState('')
  const [savedSlide, setSavedSlide] = useState<number | null>(null)

  const wsRef = useRef<WebSocket | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const audioProcessorRef = useRef<ScriptProcessorNode | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const audioChunksRef = useRef<string[]>([])
  const listeningRef = useRef(false)

  // Build slide context for system prompt
  const buildSlideContext = useCallback(() => {
    if (!slides || slides.length === 0) return ''
    return slides
      .map((slide, idx) => {
        const bullets = slide.bullets?.join('\n  - ') || 'No bullet points'
        return `Slide ${idx + 1}: ${slide.title}\n  - ${bullets}`
      })
      .join('\n\n')
  }, [slides])

  // Fetch session token
  const getSessionToken = useCallback(async () => {
    try {
      const response = await fetch('/api/realtime-session', { method: 'POST' })
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}))
        throw new Error(errData.error || 'Failed to create session')
      }
      const data = await response.json()
      return data.token
    } catch (err) {
      console.error('[Realtime] Session error:', err)
      throw err
    }
  }, [])

  // Connect to Realtime API
  const connect = useCallback(async () => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return

    setStatus('connecting')
    setError(null)

    try {
      console.log('[Realtime] Getting session token...')
      const token = await getSessionToken()

      console.log('[Realtime] Connecting to Realtime API...')
      const wsUrl = `wss://api.openai.com/v1/realtime?model=gpt-4o-realtime-preview`
      const ws = new WebSocket(wsUrl, [
        'realtime',
        'openai-insecure-api-key.' + token,
        'openai-beta.realtime-v1',
      ])
      ws.binaryType = 'arraybuffer'

      ws.onopen = () => {
        console.log('[Realtime] Connected')
        wsRef.current = ws
        setStatus('connected')
        setIsConnected(true)

        // Load saved slide
        const saved = localStorage.getItem('lastSlide')
        if (saved) {
          setSavedSlide(parseInt(saved))
        }
      }

      ws.onmessage = (event: MessageEvent) => {
        try {
          if (typeof event.data === 'string') {
            const msg = JSON.parse(event.data)
            handleRealtimeMessage(msg)
          }
        } catch (err) {
          console.error('[Realtime] Parse error:', err)
        }
      }

      ws.onerror = (event: Event) => {
        console.error('[Realtime] WebSocket error:', event)
        setError('WebSocket connection error')
        setStatus('idle')
      }

      ws.onclose = () => {
        console.log('[Realtime] Disconnected')
        wsRef.current = null
        setIsConnected(false)
        setStatus('idle')
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connection failed'
      console.error('[Realtime] Connect error:', msg)
      setError(msg)
      setStatus('idle')
    }
  }, [getSessionToken])

  // Handle Realtime messages
  const handleRealtimeMessage = useCallback(
    (msg: any) => {
      switch (msg.type) {
        case 'session.created':
          console.log('[Realtime] Session created, sending config...')
          updateSession()
          break

        case 'session.updated':
          console.log('[Realtime] Session updated')
          break

        case 'input_audio_buffer.speech_started':
          console.log('[Realtime] User started speaking')
          setStatus('listening')
          setTranscript('')
          setAiResponse('')
          break

        case 'input_audio_buffer.speech_stopped':
          console.log('[Realtime] User stopped speaking')
          setStatus('thinking')
          break

        case 'conversation.item.input_audio_transcription.completed':
          console.log('[Realtime] Transcription:', msg.transcript)
          setTranscript(msg.transcript)
          break

        case 'response.audio_transcript.delta':
          setAiResponse((prev) => prev + (msg.delta || ''))
          break

        case 'response.audio.delta':
          // Accumulate PCM16 base64 chunks
          if (msg.delta) {
            audioChunksRef.current.push(msg.delta)
          }
          break

        case 'response.audio.done':
          console.log('[Realtime] Audio done, playing...')
          playAccumulatedAudio()
          break

        case 'response.function_call_arguments.done':
          console.log('[Realtime] Tool call:', msg.name, msg.arguments)
          executeTool(msg)
          break

        case 'response.done':
          console.log('[Realtime] Response done')
          setStatus('connected')
          break

        case 'error':
          console.error('[Realtime] Error:', JSON.stringify(msg.error, null, 2))
          setError(`API error: ${msg.error?.message || JSON.stringify(msg.error) || 'Unknown'}`)
          break

        default:
          console.log('[Realtime] Message:', msg.type)
      }
    },
    []
  )

  // Update session with tools and VAD config
  const updateSession = useCallback(() => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return

    const slideContext = buildSlideContext()

    wsRef.current.send(
      JSON.stringify({
        type: 'session.update',
        session: {
          modalities: ['text', 'audio'],
          instructions: `You are an AI presenter for a slide presentation. You help users understand slides by explaining, answering questions, and navigating.

Current context: Slide ${currentSlideIndex + 1}/${totalSlides}

Slide Content:
${slideContext}

When user asks:
- "next slide" → call next_slide() tool, briefly say "Moving to next slide"
- "previous slide" → call previous_slide() tool, briefly say "Going back"
- "go to slide X" → call navigate_to_slide() tool with the slide number, briefly say "Navigating"
- Otherwise → briefly answer about the current slide

Be conversational, concise, and speak naturally. Respond with audio (voice enabled).`,
          input_audio_format: 'pcm16',
          output_audio_format: 'pcm16',
          input_audio_transcription: { model: 'whisper-1' },
          turn_detection: {
            type: 'server_vad',
            threshold: 0.5,
            prefix_padding_ms: 300,
            silence_duration_ms: 500,
          },
          tools: [
            {
              type: 'function',
              name: 'navigate_to_slide',
              description: 'Navigate to a specific slide by number',
              parameters: {
                type: 'object',
                properties: {
                  slide_number: { type: 'integer', description: '1-indexed slide number' },
                },
                required: ['slide_number'],
              },
            },
            {
              type: 'function',
              name: 'next_slide',
              description: 'Move to the next slide',
            },
            {
              type: 'function',
              name: 'previous_slide',
              description: 'Move to the previous slide',
            },
          ],
          tool_choice: 'auto',
        },
      })
    )
  }, [buildSlideContext, currentSlideIndex, totalSlides])

  // Execute tool calls
  const executeTool = useCallback(
    (msg: any) => {
      const { call_id, name, arguments: argsStr } = msg
      let newSlide = currentSlideIndex

      try {
        const args = JSON.parse(argsStr)

        if (name === 'navigate_to_slide') {
          newSlide = Math.max(0, Math.min(args.slide_number - 1, totalSlides - 1))
        } else if (name === 'next_slide') {
          newSlide = Math.min(currentSlideIndex + 1, totalSlides - 1)
        } else if (name === 'previous_slide') {
          newSlide = Math.max(currentSlideIndex - 1, 0)
        }

        // Update slide
        if (newSlide !== currentSlideIndex) {
          onSlideChange?.(newSlide)
          localStorage.setItem('lastSlide', String(newSlide))
        }

        // Send function result back to model
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: 'conversation.item.create',
              item: {
                type: 'function_call_output',
                call_id,
                output: JSON.stringify({ success: true, current_slide: newSlide + 1 }),
              },
            })
          )

          // Trigger model to continue responding
          wsRef.current.send(JSON.stringify({ type: 'response.create' }))
        }
      } catch (err) {
        console.error('[Realtime] Tool execution error:', err)
      }
    },
    [currentSlideIndex, totalSlides, onSlideChange]
  )

  // Decode and play accumulated PCM16 audio
  const playAccumulatedAudio = useCallback(() => {
    if (audioChunksRef.current.length === 0) {
      console.log('[Realtime] No audio chunks to play')
      setStatus('connected')
      return
    }

    try {
      setStatus('speaking')

      // Concatenate all base64 chunks
      const allBase64 = audioChunksRef.current.join('')
      audioChunksRef.current = []

      // Decode base64 to PCM16
      const binaryStr = atob(allBase64)
      const bytes = new Uint8Array(binaryStr.length)
      for (let i = 0; i < binaryStr.length; i++) {
        bytes[i] = binaryStr.charCodeAt(i)
      }

      const pcm16 = new Int16Array(bytes.buffer)

      // Convert PCM16 to float32
      const float32 = new Float32Array(pcm16.length)
      for (let i = 0; i < pcm16.length; i++) {
        float32[i] = pcm16[i] / 0x8000
      }

      // Create audio buffer (24kHz, mono)
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)()
      }

      const audioContext = audioContextRef.current
      const audioBuffer = audioContext.createBuffer(1, float32.length, 24000)
      audioBuffer.copyToChannel(float32, 0)

      // Play buffer
      const source = audioContext.createBufferSource()
      source.buffer = audioBuffer
      source.connect(audioContext.destination)
      source.start()

      source.onended = () => {
        console.log('[Realtime] Audio playback done')
        setStatus('connected')
      }
    } catch (err) {
      console.error('[Realtime] Audio playback error:', err)
      setStatus('connected')
    }
  }, [])

  // Start presentation
  const startPresentation = useCallback(
    (resumeSlide?: number) => {
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        setError('Not connected')
        return
      }

      const slideNum = resumeSlide !== undefined ? resumeSlide + 1 : 1

      wsRef.current.send(
        JSON.stringify({
          type: 'conversation.item.create',
          item: {
            type: 'message',
            role: 'user',
            content: [
              {
                type: 'text',
                text:
                  slideNum > 1
                    ? `Continue from slide ${slideNum}. Briefly introduce the slide and be ready to answer questions.`
                    : 'Welcome! Please introduce the presentation and explain the first slide briefly.',
              },
            ],
          },
        })
      )

      wsRef.current.send(JSON.stringify({ type: 'response.create' }))
      setStatus('thinking')
    },
    []
  )

  // Start listening (initialize audio stream)
  const startListening = useCallback(async () => {
    if (!isConnected || listeningRef.current) return

    try {
      console.log('[Mic] Starting audio stream...')
      listeningRef.current = true

      // Request 24kHz audio
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 24000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })

      streamRef.current = stream

      // Create audio context
      let audioContext = audioContextRef.current
      if (!audioContext) {
        audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({
          sampleRate: 24000,
        })
        audioContextRef.current = audioContext
      }

      const source = audioContext.createMediaStreamSource(stream)
      const processor = audioContext.createScriptProcessor(4096, 1, 1)

      processor.onaudioprocess = (event: AudioProcessingEvent) => {
        const inputData = event.inputBuffer.getChannelData(0)

        // Convert float32 to PCM16
        const pcm16 = new Int16Array(inputData.length)
        for (let i = 0; i < inputData.length; i++) {
          const clamped = Math.max(-1, Math.min(1, inputData[i]))
          pcm16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff
        }

        // Convert to base64
        const bytes = new Uint8Array(pcm16.buffer)
        let binary = ''
        for (let i = 0; i < bytes.byteLength; i++) {
          binary += String.fromCharCode(bytes[i])
        }
        const base64 = btoa(binary)

        // Send to Realtime API
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: 'input_audio_buffer.append',
              audio: base64,
            })
          )
        }
      }

      audioProcessorRef.current = processor
      source.connect(processor)
      processor.connect(audioContext.destination)

      console.log('[Mic] Audio streaming started')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Mic access failed'
      console.error('[Mic] Error:', msg)
      setError(msg)
      listeningRef.current = false
    }
  }, [isConnected])

  // Stop listening
  const stopListening = useCallback(() => {
    if (!listeningRef.current) return

    console.log('[Mic] Stopping audio stream...')
    listeningRef.current = false

    if (audioProcessorRef.current) {
      audioProcessorRef.current.disconnect()
      audioProcessorRef.current = null
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }, [])

  // Interrupt
  const interrupt = useCallback(() => {
    console.log('[Realtime] Interrupting...')
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'response.cancel' }))
    }
    setStatus('connected')
  }, [])

  // Disconnect
  const disconnect = useCallback(() => {
    stopListening()
    if (wsRef.current) {
      wsRef.current.close()
      wsRef.current = null
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close()
      audioContextRef.current = null
    }
    setIsConnected(false)
    setStatus('idle')
  }, [stopListening])

  // Update session when slides change
  useEffect(() => {
    if (isConnected && wsRef.current?.readyState === WebSocket.OPEN) {
      console.log('[Realtime] Updating session with new slide context...')
      updateSession()
    }
  }, [currentSlideIndex, totalSlides, slides, isConnected, updateSession])

  // Auto-start listening when connected
  useEffect(() => {
    if (isConnected && !listeningRef.current) {
      startListening()
    }
  }, [isConnected, startListening])

  // Cleanup
  useEffect(() => {
    return () => {
      disconnect()
    }
  }, [disconnect])

  return {
    status,
    isConnected,
    error,
    transcript,
    aiResponse,
    savedSlide,
    connect,
    disconnect,
    startPresentation,
    startListening,
    stopListening,
    interrupt,
  }
}
