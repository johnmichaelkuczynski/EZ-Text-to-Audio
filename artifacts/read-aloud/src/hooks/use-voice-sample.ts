import { useCallback, useEffect, useRef, useState } from 'react';
import type { Voice } from '@workspace/api-client-react';
import { errorMessage, responseError } from '@/lib/errors';

// Played inside the click so Safari still allows the real sample to start
// once it has finished downloading.
const SILENCE =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';

const PIECE_CHARS = 300;

/** The whole text, unaltered, cut at sentence ends into short playable pieces. */
function pieces(text: string): string[] {
  const out: string[] = [];
  let rest = text;
  while (rest.length > PIECE_CHARS) {
    const head = rest.slice(0, PIECE_CHARS);
    const sentence = /^[\s\S]*(?:[.!?\u2026]["'\u201d\u2019)\]]*(?=\s)|\n)/.exec(head)?.[0];
    const space = head.lastIndexOf(' ');
    const cut = sentence?.length || (space > 0 ? space : PIECE_CHARS);
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  out.push(rest);
  return out.filter((piece) => piece.trim() !== '');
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
  /** The speed the audio now loaded was made at. */
  const madeAtRef = useRef(1);

  // Moving the slider changes what is playing right away.
  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = speed / madeAtRef.current;
  }, [speed]);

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

      const { text } = callbacks.current;
      const queue = pieces(text);

      /** One piece of the user's text, or the stock sample if there is none. */
      const load = async (piece: string | undefined) => {
        // The stock sample is always made at normal speed.
        const speed = piece === undefined ? 1 : callbacks.current.speed;
        const response =
          piece === undefined
            ? await fetch(voice.sampleUrl, { signal })
            : await fetch(voice.sampleUrl.replace(/sample$/, 'preview'), {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ text: piece, speed }),
                signal,
              });
        const isJson = response.headers
          .get('content-type')
          ?.includes('application/json');
        if (!response.ok || isJson) {
          throw new Error(await responseError(response));
        }
        return { blob: await response.blob(), madeAt: speed };
      };

      const playToEnd = ({ blob, madeAt }: { blob: Blob; madeAt: number }) =>
        new Promise<void>((resolve, reject) => {
          if (urlRef.current) URL.revokeObjectURL(urlRef.current);
          const url = URL.createObjectURL(blob);
          urlRef.current = url;
          audio.src = url;
          madeAtRef.current = madeAt;
          audio.playbackRate = callbacks.current.speed / madeAt;
          audio.onended = () => resolve();
          audio.onerror = () =>
            reject(new Error(audio.error?.message || 'The browser could not play this audio.'));
          audio.play().then(() => {
            if (!signal.aborted) setActive({ id: voice.id, phase: 'playing' });
          }, reject);
        });

      try {
        let next = load(queue[0]);
        for (let i = 0; i < Math.max(queue.length, 1); i++) {
          const loaded = await next;
          if (signal.aborted) return;
          // Fetch the following piece while this one plays.
          if (i + 1 < queue.length) {
            next = load(queue[i + 1]);
            next.catch(() => undefined);
          }
          await playToEnd(loaded);
          if (signal.aborted) return;
        }
        stop();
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
