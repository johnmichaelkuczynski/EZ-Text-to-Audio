import {
  useEffect,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react';
import { Download, Pause, Play, RotateCcw, RotateCw } from 'lucide-react';
import { ErrorNotice } from '@/components/notice';
import { errorMessage, responseError } from '@/lib/errors';

function clock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

interface AudioPlayerProps {
  audioUrl: string;
  description: string;
  audioRef: RefObject<HTMLAudioElement | null>;
  onPlay: () => void;
  /** Slider speed divided by the speed the MP3 was made at. */
  rate: number;
}

export function AudioPlayer({
  audioUrl,
  description,
  audioRef,
  onPlay,
  rate,
}: AudioPlayerProps) {
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPlaying(false);
    setTime(0);
    setDuration(0);
    setError(null);
  }, [audioUrl]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.defaultPlaybackRate = rate;
    audio.playbackRate = rate;
  }, [rate, audioUrl, audioRef]);

  // <audio> hides why a load failed, so ask the server directly.
  const explainFailure = async () => {
    const mediaMessage = audioRef.current?.error?.message;
    setPlaying(false);
    try {
      const response = await fetch(audioUrl, {
        headers: { Range: 'bytes=0-1' },
      });
      if (!response.ok) {
        setError(await responseError(response));
        return;
      }
      await response.body?.cancel();
      setError(mediaMessage || 'The browser could not play this MP3.');
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    audio.play().catch((err: unknown) => {
      // Load failures are reported by onError; pausing mid-start is harmless.
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (audio.error) return;
      setError(errorMessage(err));
    });
  };

  const seek = (to: number) => {
    const audio = audioRef.current;
    if (!audio || duration === 0) return;
    audio.currentTime = Math.min(Math.max(to, 0), duration);
    setTime(audio.currentTime);
  };

  const updateDuration = () => {
    const value = audioRef.current?.duration ?? 0;
    setDuration(Number.isFinite(value) ? value : 0);
  };

  const skipClass =
    'flex size-12 shrink-0 items-center justify-center rounded-full text-primary hover:bg-secondary';

  return (
    <div className="space-y-4" data-testid="panel-audio">
      {Math.abs(rate - 1) > 0.001 ? (
        <p className="text-lg font-bold">
          Playing at your new speed. To save the MP3 at this speed, press Generate again.
        </p>
      ) : null}
      <audio
        ref={audioRef}
        src={audioUrl}
        preload="metadata"
        onPlay={() => {
          setPlaying(true);
          setError(null);
          onPlay();
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
        onLoadedMetadata={updateDuration}
        onDurationChange={updateDuration}
        onError={() => void explainFailure()}
        data-testid="audio-result"
      />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-2xl font-bold sm:text-3xl">
            Ready to play
          </h3>
          <p className="text-lg" data-testid="text-audio-description">
            {description}
          </p>
        </div>
        <a
          href={`${audioUrl}?download=1`}
          download
          data-testid="link-download-mp3"
          className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-6 text-lg font-bold text-primary-foreground hover:bg-[hsl(216_92%_35%)] sm:w-auto"
        >
          <Download aria-hidden="true" className="size-6" />
          Download MP3
        </a>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => seek(time - 10)}
            aria-label="Back 10 seconds"
            data-testid="button-audio-back"
            className={skipClass}
          >
            <RotateCcw aria-hidden="true" className="size-6" />
          </button>
          <button
            type="button"
            onClick={toggle}
            aria-label={playing ? 'Pause' : 'Play'}
            data-testid="button-audio-play"
            className="flex size-16 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform hover:bg-[hsl(216_92%_35%)] active:scale-95"
          >
            {playing ? (
              <Pause aria-hidden="true" className="size-7 fill-current" />
            ) : (
              <Play aria-hidden="true" className="ml-1 size-7 fill-current" />
            )}
          </button>
          <button
            type="button"
            onClick={() => seek(time + 10)}
            aria-label="Forward 10 seconds"
            data-testid="button-audio-forward"
            className={skipClass}
          >
            <RotateCw aria-hidden="true" className="size-6" />
          </button>
        </div>
        <div className="flex min-w-60 flex-1 items-center gap-3 text-lg tabular-nums">
          <span data-testid="text-audio-time">{clock(time)}</span>
          <input
            type="range"
            min={0}
            max={duration || 1}
            step="any"
            value={Math.min(time, duration || 1)}
            onChange={(event) => seek(Number(event.target.value))}
            aria-label="Position in the audio"
            aria-valuetext={`${clock(time)} of ${clock(duration)}`}
            data-testid="slider-audio-position"
            className="range min-w-0 flex-1"
            style={
              {
                '--fill': `${duration ? (time / duration) * 100 : 0}%`,
              } as CSSProperties
            }
          />
          <span data-testid="text-audio-duration">
            {duration ? clock(duration) : '-:--'}
          </span>
        </div>
      </div>

      {error ? (
        <ErrorNotice
          title="The audio did not load"
          message={error}
          testId="error-audio"
        >
          <button
            type="button"
            onClick={() => {
              setError(null);
              audioRef.current?.load();
            }}
            data-testid="button-retry-audio"
            className="min-h-11 rounded-xl bg-primary px-5 font-bold text-primary-foreground"
          >
            Try again
          </button>
        </ErrorNotice>
      ) : null}
    </div>
  );
}
