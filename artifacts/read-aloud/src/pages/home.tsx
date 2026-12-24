import {
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { LogOut } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getGetSessionQueryKey,
  getListVoicesQueryKey,
  useListVoices,
  useLogout,
} from '@workspace/api-client-react';
import { GeneratePanel, type CurrentJob } from '@/components/generate-panel';
import { ErrorNotice } from '@/components/notice';
import { Wordmark } from '@/components/sound-bars';
import { TextBox } from '@/components/text-box';
import { VoicePicker } from '@/components/voice-picker';
import { useVoiceSample } from '@/hooks/use-voice-sample';
import { errorMessage } from '@/lib/errors';

const VOICE_KEY = 'read-aloud:voice';
const DEFAULT_VOICE = 'af_heart';

function storedVoice(): string {
  try {
    return localStorage.getItem(VOICE_KEY) ?? DEFAULT_VOICE;
  } catch {
    return DEFAULT_VOICE;
  }
}

interface HomeProps {
  text: string;
  setText: Dispatch<SetStateAction<string>>;
  speed: number;
  setSpeed: (speed: number) => void;
  job: CurrentJob | null;
  setJob: (job: CurrentJob) => void;
  onUnauthorized: () => void;
}

export function Home({
  text,
  setText,
  speed,
  setSpeed,
  job,
  setJob,
  onUnauthorized,
}: HomeProps) {
  const queryClient = useQueryClient();
  const logout = useLogout();
  const voicesQuery = useListVoices({
    query: { enabled: true, queryKey: getListVoicesQueryKey() },
  });
  const [voiceId, setVoiceId] = useState(storedVoice);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const sample = useVoiceSample(
    () => audioRef.current?.pause(),
    onUnauthorized,
  );

  const voices = voicesQuery.data;
  const voice =
    voices?.find((v) => v.id === voiceId) ??
    voices?.find((v) => v.id === DEFAULT_VOICE) ??
    voices?.[0];

  const selectVoice = (id: string) => {
    setVoiceId(id);
    try {
      localStorage.setItem(VOICE_KEY, id);
    } catch {
      // Storage can be blocked; the choice still holds for this visit.
    }
  };

  return (
    <div className="min-h-[100dvh] bg-background px-4 pb-10 sm:px-8 lg:px-12">
      <header className="flex items-center justify-between gap-4 py-5 sm:py-7">
        <h1>
          <Wordmark />
        </h1>
        <button
          type="button"
          onClick={() => {
            if (logout.isPending) return;
            logout.mutate(undefined, {
              onSuccess: (session) =>
                queryClient.setQueryData(getGetSessionQueryKey(), session),
            });
          }}
          data-testid="button-logout"
          className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-xl px-3 text-lg font-bold text-primary hover:bg-muted sm:px-4"
        >
          <LogOut aria-hidden="true" className="size-5" />
          {logout.isPending ? 'Logging out' : 'Log out'}
        </button>
      </header>

      <main className="space-y-10">
        {logout.isError ? (
          <ErrorNotice
            title="Could not log out"
            message={errorMessage(logout.error)}
            testId="error-logout"
            onDismiss={() => logout.reset()}
          />
        ) : null}
        <VoicePicker
          voices={voices}
          error={voicesQuery.error}
          retrying={voicesQuery.isFetching}
          onRetry={() => void voicesQuery.refetch()}
          selectedId={voice?.id}
          onSelect={selectVoice}
          sample={sample}
        />
        <TextBox text={text} setText={setText} textareaRef={textareaRef} />
        <GeneratePanel
          text={text}
          voice={voice}
          speed={speed}
          setSpeed={setSpeed}
          job={job}
          setJob={setJob}
          textareaRef={textareaRef}
          audioRef={audioRef}
          onPlay={sample.stop}
          onUnauthorized={onUnauthorized}
        />
      </main>
    </div>
  );
}
