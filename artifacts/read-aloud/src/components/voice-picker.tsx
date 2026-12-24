import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Play, Square } from 'lucide-react';
import type { Voice } from '@workspace/api-client-react';
import { ErrorNotice } from '@/components/notice';
import { SoundBars } from '@/components/sound-bars';
import type { VoiceSample } from '@/hooks/use-voice-sample';
import { errorMessage } from '@/lib/errors';
import { cn } from '@/lib/utils';

const GRID =
  'grid grid-cols-[repeat(auto-fill,minmax(min(100%,9.5rem),1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] sm:gap-4';

interface VoicePickerProps {
  voices: Voice[] | undefined;
  error: unknown;
  retrying: boolean;
  onRetry: () => void;
  selectedId: string | undefined;
  onSelect: (id: string) => void;
  sample: VoiceSample;
}

export function VoicePicker({
  voices,
  error,
  retrying,
  onRetry,
  selectedId,
  onSelect,
  sample,
}: VoicePickerProps) {
  const [showAll, setShowAll] = useState(false);
  const others = voices?.filter((v) => !v.featured) ?? [];
  // A chosen voice always stays on screen, even with the extra ones hidden.
  const shown = [
    ...(voices?.filter((v) => v.featured) ?? []),
    ...(showAll ? others : others.filter((v) => v.id === selectedId)),
  ];

  return (
    <section aria-labelledby="voice-heading">
      <h2
        id="voice-heading"
        className="mb-4 font-display text-2xl font-bold sm:text-3xl"
      >
        Pick a voice
      </h2>

      {voices && voices.length > 0 ? (
        <>
          <div className="space-y-6">
            {(['female', 'male', 'neutral'] as const)
              .filter((gender) => shown.some((v) => v.gender === gender))
              .map((gender) => (
              <div key={gender} role="group" aria-labelledby={`voices-${gender}`}>
                <h3 id={`voices-${gender}`} className="mb-3 text-xl font-bold">
                  {{ female: 'Female', male: 'Male', neutral: 'Neutral' }[gender]}
                </h3>
                <div className={GRID}>
                  {shown
                    .filter((voice) => voice.gender === gender)
                    .map((voice) => (
                      <VoiceCard
                        key={voice.id}
                        voice={voice}
                        selected={voice.id === selectedId}
                        samplePhase={
                          sample.activeId === voice.id ? sample.phase : null
                        }
                        onSelect={() => onSelect(voice.id)}
                        onSample={() => sample.toggle(voice)}
                        readsOwnText={sample.readsOwnText}
                      />
                    ))}
                </div>
              </div>
            ))}
          </div>
          {others.length > 0 ? (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              aria-expanded={showAll}
              data-testid="button-more-voices"
              className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-xl bg-secondary px-5 text-lg font-bold text-secondary-foreground hover:bg-[hsl(203_92%_82%)]"
            >
              {showAll ? 'Fewer voices' : 'More voices'}
              {showAll ? (
                <ChevronUp aria-hidden="true" className="size-5" />
              ) : (
                <ChevronDown aria-hidden="true" className="size-5" />
              )}
            </button>
          ) : null}
        </>
      ) : error || voices ? (
        <ErrorNotice
          title="The voices did not load"
          message={
            error ? errorMessage(error) : 'The server returned an empty list of voices.'
          }
          testId="error-voices"
        >
          <button
            type="button"
            onClick={onRetry}
            data-testid="button-retry-voices"
            className="min-h-11 rounded-xl bg-primary px-5 font-bold text-primary-foreground"
          >
            {retrying ? 'Trying again' : 'Try again'}
          </button>
        </ErrorNotice>
      ) : (
        <div className={GRID} role="status" aria-label="Loading voices">
          {Array.from({ length: 6 }, (_, i) => (
            <div
              key={i}
              className="h-40 rounded-3xl bg-muted motion-safe:animate-pulse"
            />
          ))}
        </div>
      )}

      {sample.error ? (
        <div className="mt-4">
          <ErrorNotice
            title={`The sample for ${sample.error.voiceName} did not play`}
            message={sample.error.message}
            testId="error-sample"
            onDismiss={sample.clearError}
          />
        </div>
      ) : null}
    </section>
  );
}

interface VoiceCardProps {
  voice: Voice;
  selected: boolean;
  samplePhase: 'loading' | 'playing' | null;
  onSelect: () => void;
  onSample: () => void;
  readsOwnText: boolean;
}

function VoiceCard({
  voice,
  selected,
  samplePhase,
  onSelect,
  onSample,
  readsOwnText,
}: VoiceCardProps) {
  // "Heart (American, warm)" reads better on two lines.
  const parts = /^(.+?)\s*\((.+)\)$/.exec(voice.name);
  const name = parts?.[1] ?? voice.name;
  const detail = parts?.[2];
  const label =
    samplePhase === 'loading'
      ? 'Loading'
      : samplePhase === 'playing'
        ? 'Stop'
        : readsOwnText
          ? 'Play my text'
          : 'Play sample';

  return (
    <div
      data-testid={`card-voice-${voice.id}`}
      className={cn(
        'flex flex-col rounded-3xl transition-colors',
        selected
          ? 'bg-primary text-primary-foreground'
          : 'bg-muted hover:bg-secondary',
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        data-testid={`button-voice-${voice.id}`}
        className="flex min-h-24 flex-1 items-start justify-between gap-2 rounded-3xl p-4 text-left sm:p-5"
      >
        <span className="min-w-0">
          <span className="block font-display text-2xl leading-tight font-bold break-words">
            {name}
          </span>
          {detail ? (
            <span className="mt-1 block text-base leading-snug sm:text-lg">
              {detail}
            </span>
          ) : null}
        </span>
        <span
          aria-hidden="true"
          className={cn(
            'mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full',
            selected ? 'bg-background text-primary' : 'border-2 border-input bg-background',
          )}
        >
          {selected ? <Check strokeWidth={3.5} className="size-4" /> : null}
        </span>
      </button>
      <div className="px-3 pb-3">
        <button
          type="button"
          onClick={onSample}
          aria-label={`${label}: ${voice.name}`}
          aria-busy={samplePhase === 'loading'}
          data-testid={`button-sample-${voice.id}`}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-background px-3 font-bold text-primary hover:text-[hsl(216_92%_30%)]"
        >
          {samplePhase === 'loading' ? (
            <SoundBars count={4} active className="h-5 w-5" />
          ) : samplePhase === 'playing' ? (
            <Square aria-hidden="true" className="size-4 fill-current" />
          ) : (
            <Play aria-hidden="true" className="size-4 fill-current" />
          )}
          {label}
        </button>
      </div>
    </div>
  );
}
