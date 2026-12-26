import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

interface UseVoiceInputOptions {
  onTranscript: (finalText: string) => void;
  onInterim?: (interimText: string) => void;
  lang?: string;
}

export function useVoiceInput({ onTranscript, onInterim, lang = 'en-US' }: UseVoiceInputOptions) {
  const [supported] = useState<boolean>(() => getSpeechRecognitionConstructor() !== null);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const onTranscriptRef = useRef(onTranscript);
  const onInterimRef = useRef(onInterim);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
    onInterimRef.current = onInterim;
  }, [onTranscript, onInterim]);

  const stop = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore already-stopped recognition instances
      }
    }
    setListening(false);
    onInterimRef.current?.('');
  }, []);

  const toggle = useCallback(() => {
    setError(null);
    if (listening) {
      stop();
      return;
    }

    const Ctor = getSpeechRecognitionConstructor();
    if (!Ctor) {
      setError('Voice input is not supported in this browser.');
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = lang;

      recognition.onstart = () => {
        setListening(true);
        setError(null);
      };

      recognition.onresult = (event) => {
        let finalText = '';
        let interimText = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const chunk = result[0]?.transcript ?? '';
          if (result.isFinal) {
            finalText += chunk;
          } else {
            interimText += chunk;
          }
        }
        if (interimText) {
          onInterimRef.current?.(interimText.trim());
        }
        if (finalText.trim()) {
          onTranscriptRef.current(finalText.trim());
          onInterimRef.current?.('');
        }
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setError('Microphone access was blocked. Allow microphone permission to use dictation.');
        } else if (event.error === 'no-speech') {
          setError('No speech detected. Try again.');
        } else if (event.error !== 'aborted') {
          setError('Voice input interrupted. Please try again.');
        }
        setListening(false);
        onInterimRef.current?.('');
      };

      recognition.onend = () => {
        setListening(false);
        onInterimRef.current?.('');
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setError('Could not start microphone dictation.');
      setListening(false);
    }
  }, [lang, listening, stop]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore unmount cleanup errors
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  return { supported, listening, error, toggle, stop, clearError: () => setError(null) };
}
