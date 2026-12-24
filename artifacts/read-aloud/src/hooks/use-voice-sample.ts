import { useCallback, useEffect, useRef, useState } from 'react';
import type { Voice } from '@workspace/api-client-react';
import { errorMessage, responseError } from '@/lib/errors';

// Played inside the click so Safari still allows the real sample to start
// once it has finished downloading.
const SILENCE =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';

const PREVIEW_CHARS = 250;

/** The opening of the user's text, unaltered, ending on a sentence if possible. */
function opening(text: string): string {
  const rest = text.slice(Math.max(0, text.search(/\S/)));
  if (rest.length <= PREVIEW_CHARS) return rest;
  const head = rest.slice(0, PREVIEW_CHARS);
  const sentence = /^[\s\S]*[.!?\u2026]["'\u201d\u2019)\]]*(?=\s)/.exec(head)?.[0];
  const space = head.lastIndexOf(' ');
  return sentence ?? (space > 0 ? head.slice(0, space) : head);
}

export interface VoiceSample {
  /** True when the buttons read the user's text instead of the stock line. */
  readsOwnText: boolean;
  activeId: string | null;
  phase: 'loading' | 'playing' | null;
  error: { voiceName: string; message: string } | null;
  toggle: (voice: Voice) => void;
  stop: () => void;
  clearError: () => void;
}

export function useVoiceSample(
  onStart: () => void,
  text: string,
  speed: number,
): VoiceSample {
  const [active, setActive] = useState<{
    id: string;
    phase: 'loading' | 'playing';
  } | null>(null);
  const [error, setError] = useState<VoiceSample['error']>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const urlRef = useRef<string | null>(null);
  const callbacks = useRef({ onStart, text, speed });
  callbacks.current = { onStart, text, speed };

  const halt = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    const audio = audioRef.current;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
    }
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
  }, []);

  const stop = useCallback(() => {
    halt();
    setActive(null);
  }, [halt]);

  useEffect(() => halt, [halt]);

  const start = useCallback(
    async (voice: Voice) => {
      halt();
      callbacks.current.onStart();
      setError(null);
      setActive({ id: voice.id, phase: 'loading' });

      const controller = new AbortController();
      abortRef.current = controller;
      const { signal } = controller;

      const audio = (audioRef.current ??= new Audio());
      audio.src = SILENCE;
      audio.play().catch(() => undefined);

      const fail = (message: string) => {
        if (signal.aborted) return;
        stop();
        setError({ voiceName: voice.name, message });
      };

      try {
        const { text, speed } = callbacks.current;
        const response = text.trim()
          ? await fetch(voice.sampleUrl.replace(/sample$/, 'preview'), {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ text: opening(text), speed }),
              signal,
            })
          : await fetch(voice.sampleUrl, { signal });
        const isJson = response.headers
          .get('content-type')
          ?.includes('application/json');
        if (!response.ok || isJson) {
          const message = await responseError(response);
          if (signal.aborted) return;
          fail(message);
          return;
        }
        const blob = await response.blob();
        if (signal.aborted) return;

        const url = URL.createObjectURL(blob);
        urlRef.current = url;
        audio.src = url;
        audio.onended = stop;
        audio.onerror = () =>
          fail(audio.error?.message || 'The browser could not play this sample.');
        await audio.play();
        if (signal.aborted) return;
        setActive({ id: voice.id, phase: 'playing' });
      } catch (err) {
        fail(errorMessage(err));
      }
    },
    [halt, stop],
  );

  const activeId = active?.id ?? null;
  return {
    readsOwnText: text.trim() !== '',
    activeId,
    phase: active?.phase ?? null,
    error,
    toggle: (voice) => {
      if (activeId === voice.id) stop();
      else void start(voice);
    },
    stop,
    clearError: () => setError(null),
  };
}
