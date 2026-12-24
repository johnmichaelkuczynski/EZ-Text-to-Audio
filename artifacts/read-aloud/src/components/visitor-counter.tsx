import { useEffect, useState } from 'react';
import { getVisitCount, recordVisit } from '@workspace/api-client-react';
import { errorMessage, errorStatus } from '@/lib/errors';

const KEY = 'read-aloud:visit-counted';

/** Counts each browser once a day. Kept outside React so it runs once per load. */
let pending: ReturnType<typeof recordVisit> | null = null;

async function loadCount() {
  const today = new Date().toISOString().slice(0, 10);
  let counted = false;
  try {
    counted = localStorage.getItem(KEY) === today;
  } catch {
    // Storage blocked: count the visit.
  }
  if (counted) return getVisitCount();
  const result = await recordVisit();
  try {
    localStorage.setItem(KEY, today);
  } catch {
    // Nothing to remember it with.
  }
  return result;
}

export function VisitorCounter() {
  const [message, setMessage] = useState('');

  useEffect(() => {
    let timer: number | undefined;
    let gone = false;
    const attempt = () => {
      pending ??= loadCount();
      pending.then(
        ({ count }) => {
          if (!gone) setMessage(`Visitors: ${count.toLocaleString()}`);
        },
        (error) => {
          // Don't keep a failed result: try again shortly.
          pending = null;
          if (gone) return;
          setMessage(
            errorStatus(error) === 404
              ? 'Visitor count unavailable (error 404). Trying again.'
              : `Visitor count failed: ${errorMessage(error)}`,
          );
          timer = window.setTimeout(attempt, 10_000);
        },
      );
    };
    attempt();
    return () => {
      gone = true;
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <footer className="mt-10 text-center text-lg font-bold" data-testid="text-visitor-count">
      {message}
    </footer>
  );
}
