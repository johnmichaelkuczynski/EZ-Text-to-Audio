import type { ReactNode } from 'react';
import { CircleAlert, X } from 'lucide-react';

interface ErrorNoticeProps {
  title: string;
  message: string;
  testId: string;
  onDismiss?: () => void;
  children?: ReactNode;
}

export function ErrorNotice({
  title,
  message,
  testId,
  onDismiss,
  children,
}: ErrorNoticeProps) {
  return (
    <div
      role="alert"
      data-testid={testId}
      className="flex items-start gap-3 rounded-2xl border-2 border-destructive bg-[hsl(350_100%_98%)] p-4 text-lg"
    >
      <CircleAlert
        aria-hidden="true"
        className="mt-0.5 size-6 shrink-0 text-destructive"
      />
      <div className="min-w-0 flex-1">
        <p className="font-bold text-destructive">{title}</p>
        <p className="break-words whitespace-pre-wrap">{message}</p>
        {children ? <div className="mt-3">{children}</div> : null}
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss this message"
          data-testid={`button-dismiss-${testId}`}
          className="-m-1 flex size-11 shrink-0 items-center justify-center rounded-xl text-destructive hover:bg-[hsl(350_90%_93%)]"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      ) : null}
    </div>
  );
}
