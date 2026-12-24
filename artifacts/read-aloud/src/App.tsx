import { useCallback, useEffect, useState } from 'react';
import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import {
  getGetSessionQueryKey,
  useGetSession,
  type Session,
} from '@workspace/api-client-react';
import { ErrorBoundary } from '@/components/error-boundary';
import type { CurrentJob } from '@/components/generate-panel';
import { ErrorNotice } from '@/components/notice';
import { PasswordScreen } from '@/components/password-screen';
import { SoundBars } from '@/components/sound-bars';
import { errorMessage, errorStatus } from '@/lib/errors';
import { Home } from '@/pages/home';

function createQueryClient(onUnauthorized: () => void): QueryClient {
  const onError = (error: unknown) => {
    if (errorStatus(error) === 401) onUnauthorized();
  };
  return new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        // Fail with the real network error instead of pausing while offline.
        networkMode: 'always',
        refetchOnWindowFocus: false,
        retry: (failures, error) => {
          const status = errorStatus(error);
          if (status !== undefined && status < 500) return false;
          return failures < 2;
        },
      },
      mutations: { networkMode: 'always' },
    },
  });
}

interface GateProps {
  expired: boolean;
  onLoggedIn: () => void;
  onUnauthorized: () => void;
}

/** Holds the work in progress above the login check so a 401 never loses it. */
function Gate({ expired, onLoggedIn, onUnauthorized }: GateProps) {
  const session = useGetSession();
  const [text, setText] = useState('');
  const [speed, setSpeed] = useState(1);
  const [job, setJob] = useState<CurrentJob | null>(null);

  // A file dropped outside the text box must not replace the page.
  useEffect(() => {
    const guard = (event: DragEvent) => {
      if (event.defaultPrevented) return;
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'none';
    };
    window.addEventListener('dragover', guard);
    window.addEventListener('drop', guard);
    return () => {
      window.removeEventListener('dragover', guard);
      window.removeEventListener('drop', guard);
    };
  }, []);

  if (session.data?.authenticated) {
    return (
      <Home
        text={text}
        setText={setText}
        speed={speed}
        setSpeed={setSpeed}
        job={job}
        setJob={setJob}
        onUnauthorized={onUnauthorized}
      />
    );
  }

  if (session.data || errorStatus(session.error) === 401) {
    return (
      <PasswordScreen
        expired={expired}
        hasText={text !== ''}
        onLoggedIn={onLoggedIn}
      />
    );
  }

  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-background p-6">
      {session.isError ? (
        <div className="w-full max-w-xl">
          <ErrorNotice
            title="Read Aloud could not open"
            message={errorMessage(session.error)}
            testId="error-session"
          >
            <button
              type="button"
              onClick={() => void session.refetch()}
              data-testid="button-retry-session"
              className="min-h-11 rounded-xl bg-primary px-5 font-bold text-primary-foreground"
            >
              {session.isFetching ? 'Trying again' : 'Try again'}
            </button>
          </ErrorNotice>
        </div>
      ) : (
        <div role="status" aria-label="Opening Read Aloud">
          <SoundBars count={16} active className="h-20 w-56" />
        </div>
      )}
    </main>
  );
}

function App() {
  const [expired, setExpired] = useState(false);
  const [queryClient] = useState(() => {
    const client: QueryClient = createQueryClient(() => endSession(client));
    return client;
  });

  function endSession(client: QueryClient) {
    const key = getGetSessionQueryKey();
    // A wrong password is also a 401, but nobody was logged in then.
    if (client.getQueryData<Session>(key)?.authenticated) setExpired(true);
    client.setQueryData<Session>(key, { authenticated: false });
  }

  const onUnauthorized = useCallback(() => {
    const key = getGetSessionQueryKey();
    setExpired(true);
    queryClient.setQueryData<Session>(key, { authenticated: false });
  }, [queryClient]);
  const onLoggedIn = useCallback(() => setExpired(false), []);

  return (
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary>
        <Gate
          expired={expired}
          onLoggedIn={onLoggedIn}
          onUnauthorized={onUnauthorized}
        />
      </ErrorBoundary>
    </QueryClientProvider>
  );
}

export default App;
