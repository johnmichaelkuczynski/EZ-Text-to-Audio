import { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import type { CurrentJob } from '@/components/generate-panel';
import { errorStatus } from '@/lib/errors';
import { Home } from '@/pages/home';

const queryClient = new QueryClient({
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

function Reader() {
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

  return (
    <Home
      text={text}
      setText={setText}
      speed={speed}
      setSpeed={setSpeed}
      job={job}
      setJob={setJob}
    />
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary>
        <Reader />
      </ErrorBoundary>
    </QueryClientProvider>
  );
}

export default App;
