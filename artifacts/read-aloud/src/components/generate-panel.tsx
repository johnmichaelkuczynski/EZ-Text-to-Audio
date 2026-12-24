import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react';
import {
  getGetJobQueryKey,
  useCreateJob,
  useGetJob,
  type Voice,
} from '@workspace/api-client-react';
import { AudioPlayer } from '@/components/audio-player';
import { ErrorNotice } from '@/components/notice';
import { SoundBars } from '@/components/sound-bars';
import type { VoiceSample } from '@/hooks/use-voice-sample';
import { errorMessage } from '@/lib/errors';
import { cn } from '@/lib/utils';

export interface CurrentJob {
  id: string;
  voiceName: string;
  speed: number;
}

interface GeneratePanelProps {
  text: string;
  voice: Voice | undefined;
  speed: number;
  setSpeed: (speed: number) => void;
  job: CurrentJob | null;
  setJob: (job: CurrentJob) => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  audioRef: RefObject<HTMLAudioElement | null>;
  onPlay: () => void;
  voices: Voice[] | undefined;
  onSelectVoice: (id: string) => void;
  sample: VoiceSample;
}

export function GeneratePanel({
  text,
  voice,
  speed,
  setSpeed,
  job,
  setJob,
  textareaRef,
  audioRef,
  onPlay,
  voices,
  onSelectVoice,
  sample,
}: GeneratePanelProps) {
  const createJob = useCreateJob();
  const [hint, setHint] = useState<string | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const jobId = job?.id ?? '';
  const jobQuery = useGetJob(jobId, {
    query: {
      enabled: !!jobId,
      queryKey: getGetJobQueryKey(jobId),
      refetchIntervalInBackground: true,
      refetchInterval: (query) => {
        const status = query.state.data?.status;
        return query.state.status === 'error' ||
          status === 'done' ||
          status === 'error'
          ? false
          : 1000;
      },
    },
  });

  const data = jobQuery.data;
  const polling =
    !!job &&
    !jobQuery.isError &&
    data?.status !== 'done' &&
    data?.status !== 'error';
  const working = createJob.isPending || polling;
  const completed = createJob.isPending ? 0 : (data?.completedChunks ?? 0);
  const total = createJob.isPending ? 0 : (data?.totalChunks ?? 0);
  const fraction = total > 0 ? Math.min(completed / total, 1) : 0;
  const percent = Math.round(fraction * 100);

  useEffect(() => {
    if (!working) return;
    document.title = percent > 0 ? `${percent}% - EZ Text to Audio` : 'Working - EZ Text to Audio';
    return () => {
      document.title = 'EZ Text to Audio';
    };
  }, [working, percent]);

  useEffect(() => {
    if (working) resultRef.current?.scrollIntoView({ block: 'nearest' });
  }, [working]);

  const isEmpty = text.trim() === '';
  const generate = () => {
    if (working) return;
    if (isEmpty) {
      setHint('Add some text first, then press Generate.');
      textareaRef.current?.focus();
      return;
    }
    if (!voice) {
      setHint('The voices need to load before you can generate.');
      return;
    }
    setHint(null);
    audioRef.current?.pause();
    createJob.mutate(
      { data: { text, voice: voice.id, speed } },
      {
        onSuccess: (created) =>
          setJob({ id: created.id, voiceName: voice.name, speed }),
      },
    );
  };

  const shortName = (v: Voice) => v.name.replace(/\s*\(.*\)$/, '');
  const previewing = voice && sample.activeId === voice.id ? sample.phase : null;
  const preview = () => {
    if (!voice) return setHint('The voices need to load before you can play.');
    if (isEmpty) {
      setHint('Add some text first, then press Play.');
      textareaRef.current?.focus();
      return;
    }
    setHint(null);
    sample.toggle(voice);
  };

  return (
    <section
      aria-label="Speed and audio"
      className="rounded-[2rem] bg-muted p-5 sm:p-8"
    >
      <div className="grid items-center gap-6 md:grid-cols-[1fr_minmax(16rem,24rem)] md:gap-12">
        <div>
          <div className="flex items-baseline justify-between">
            <label
              htmlFor="speed"
              className="font-display text-2xl font-bold sm:text-3xl"
            >
              Speed
            </label>
            <output
              htmlFor="speed"
              data-testid="text-speed"
              className="font-display text-3xl font-bold text-primary tabular-nums"
            >
              {speed}x
            </output>
          </div>
          <input
            id="speed"
            type="range"
            min={0.5}
            max={2}
            step={0.05}
            value={speed}
            onChange={(event) => setSpeed(Number(event.target.value))}
            aria-valuetext={`${speed} times normal speed`}
            data-testid="slider-speed"
            className="range mt-2"
            style={
              { '--fill': `${((speed - 0.5) / 1.5) * 100}%` } as CSSProperties
            }
          />
          <div className="flex justify-between text-lg" aria-hidden="true">
            <span>0.5x slower</span>
            <span>2x faster</span>
          </div>
        </div>
        <div className="space-y-3">
          <button
            type="button"
            onClick={preview}
            aria-busy={previewing === 'loading'}
            data-testid="button-preview"
            className="min-h-16 w-full rounded-3xl bg-background px-6 font-display text-3xl font-bold text-primary ring-2 ring-primary ring-inset"
          >
            {previewing === 'loading'
              ? 'Loading (click to stop)'
              : previewing === 'playing'
                ? 'Stop'
                : 'Play'}
          </button>
        <button
          type="button"
          onClick={generate}
          aria-disabled={working}
          data-testid="button-generate"
          className="min-h-24 w-full rounded-3xl bg-primary px-8 font-display text-3xl font-bold text-primary-foreground transition-transform hover:bg-[hsl(216_92%_35%)] active:scale-[0.99] aria-disabled:cursor-default aria-disabled:hover:bg-primary"
        >
          {working ? 'Generating' : 'Generate'}
        </button>
        </div>
      </div>

      {sample.error ? (
        <div className="mt-4">
          <ErrorNotice
            title={`${sample.error.voiceName} could not play your text`}
            message={sample.error.message}
            testId="error-preview"
            onDismiss={sample.clearError}
          />
        </div>
      ) : null}

      <div className="mt-6 space-y-3">
        <p className="text-lg">
          Play reads your text aloud. Generate makes the MP3. Pick a voice:
        </p>
        {(['female', 'male'] as const).map((gender) => (
          <div key={gender} role="group" aria-label={`${gender} voices`} className="flex flex-wrap items-center gap-2">
            <span className="w-20 text-lg font-bold">
              {gender === 'female' ? 'Female' : 'Male'}
            </span>
            {voices
              ?.filter((v) => v.gender === gender)
              .map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    sample.stop();
                    onSelectVoice(v.id);
                  }}
                  aria-pressed={v.id === voice?.id}
                  title={v.name}
                  data-testid={`chip-voice-${v.id}`}
                  className={cn(
                    'min-h-10 rounded-xl px-3 font-bold',
                    v.id === voice?.id
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-background text-primary hover:bg-secondary',
                  )}
                >
                  {shortName(v)}
                </button>
              ))}
          </div>
        ))}
      </div>

      {hint && (isEmpty || !voice) ? (
        <p
          role="alert"
          data-testid="text-generate-hint"
          className="mt-4 text-lg font-bold md:text-right"
        >
          {hint}
        </p>
      ) : null}

      <div ref={resultRef} className="scroll-mb-8 empty:hidden">
        {working ? (
          <div
            className="mt-6 rounded-3xl bg-background p-5 sm:p-8"
            data-testid="panel-progress"
          >
            <div
              role="progressbar"
              aria-label="Generating audio"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={fraction > 0 ? percent : undefined}
            >
              <SoundBars
                count={48}
                progress={fraction}
                active
                className="h-20 w-full"
              />
            </div>
            <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <p
                className="font-display text-2xl font-bold"
                data-testid="status-job"
              >
                {completed > 0
                  ? `${completed} of ${total} parts done`
                  : createJob.isPending
                    ? 'Sending your text'
                    : 'Getting started'}
              </p>
              {completed > 0 ? (
                <p
                  className="font-display text-2xl font-bold text-primary tabular-nums"
                  data-testid="text-job-percent"
                >
                  {percent}%
                </p>
              ) : (
                <p className="text-lg">
                  The first run can take a while because the voice has to load.
                </p>
              )}
            </div>
          </div>
        ) : null}

        {!working && createJob.isError ? (
          <div className="mt-6">
            <ErrorNotice
              title="Could not start the audio"
              message={errorMessage(createJob.error)}
              testId="error-create-job"
            />
          </div>
        ) : null}

        {!working && jobQuery.isError ? (
          <div className="mt-6">
            <ErrorNotice
              title="Lost track of the audio"
              message={errorMessage(jobQuery.error)}
              testId="error-job-status"
            >
              <button
                type="button"
                onClick={() => void jobQuery.refetch()}
                data-testid="button-retry-job"
                className="min-h-11 rounded-xl bg-primary px-5 font-bold text-primary-foreground"
              >
                {jobQuery.isFetching ? 'Checking' : 'Check again'}
              </button>
            </ErrorNotice>
          </div>
        ) : null}

        {!working && data?.status === 'error' ? (
          <div className="mt-6">
            <ErrorNotice
              title="The audio could not be made"
              message={
                data.error || 'The server reported a failure without a reason.'
              }
              testId="error-job"
            />
          </div>
        ) : null}

        {!working && job && data?.status === 'done' ? (
          <div className="mt-6 rounded-3xl bg-background p-5 sm:p-8">
            {data.audioUrl ? (
              <AudioPlayer
                audioUrl={data.audioUrl}
                description={`${job.voiceName}, ${job.speed}x speed`}
                audioRef={audioRef}
                onPlay={onPlay}
                rate={speed / job.speed}
              />
            ) : (
              <ErrorNotice
                title="The audio is missing"
                message="The server finished but did not return an MP3."
                testId="error-missing-audio"
              />
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}
