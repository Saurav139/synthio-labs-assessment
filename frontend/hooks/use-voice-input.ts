'use client'

import { useState, useCallback, useRef, useEffect } from 'react'

interface UseVoiceInputOptions {
  onTranscript?: (transcript: string) => void
  onError?: (error: string) => void
  continuous?: boolean
}

export function useVoiceInput(options: UseVoiceInputOptions = {}) {
  const { onTranscript, onError, continuous = false } = options
  const [isListening, setIsListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [isSupported, setIsSupported] = useState(true)
  const recognitionRef = useRef<SpeechRecognition | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      setIsSupported(false)
      return
    }

    const recognition = new SpeechRecognition()
    recognition.continuous = continuous
    recognition.interimResults = true
    recognition.lang = 'en-US'

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      const results = Array.from(event.results)
      const transcriptText = results
        .map(result => result[0].transcript)
        .join('')

      setTranscript(transcriptText)

      console.log(`[Web Speech API] interim: "${transcriptText}", isFinal: ${results.some(r => r.isFinal)}`)

      // Check if we have a final result
      const isFinal = results.some(result => result.isFinal)
      if (isFinal && onTranscript) {
        console.log(`[Web Speech API] FINAL RESULT: "${transcriptText}"`)
        onTranscript(transcriptText)
        setTranscript('')
      }
    }

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      console.error('Speech recognition error:', event.error)
      if (onError) {
        onError(event.error)
      }
      setIsListening(false)
    }

    recognition.onend = () => {
      setIsListening(false)
    }

    recognitionRef.current = recognition

    return () => {
      recognition.abort()
    }
  }, [continuous, onTranscript, onError])

  const startListening = useCallback(() => {
    if (!recognitionRef.current || !isSupported) return

    try {
      recognitionRef.current.start()
      setIsListening(true)
      setTranscript('')
    } catch (error) {
      console.error('Failed to start recognition:', error)
    }
  }, [isSupported])

  const stopListening = useCallback(() => {
    if (!recognitionRef.current) return

    try {
      recognitionRef.current.stop()
      setIsListening(false)
    } catch (error) {
      console.error('Failed to stop recognition:', error)
    }
  }, [])

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening()
    } else {
      startListening()
    }
  }, [isListening, startListening, stopListening])

  return {
    isListening,
    transcript,
    isSupported,
    startListening,
    stopListening,
    toggleListening,
  }
}

// Type declarations for Web Speech API
declare global {
  interface Window {
    SpeechRecognition: typeof SpeechRecognition
    webkitSpeechRecognition: typeof SpeechRecognition
  }
}
