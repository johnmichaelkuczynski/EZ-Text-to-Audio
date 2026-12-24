import { useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { getGetSessionQueryKey, useLogin } from '@workspace/api-client-react';
import { ErrorNotice } from '@/components/notice';
import { SoundBars } from '@/components/sound-bars';
import { errorMessage } from '@/lib/errors';

interface PasswordScreenProps {
  expired: boolean;
  hasText: boolean;
  onLoggedIn: () => void;
}

export function PasswordScreen({
  expired,
  hasText,
  onLoggedIn,
}: PasswordScreenProps) {
  const queryClient = useQueryClient();
  const login = useLogin();
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (login.isPending) return;
    login.mutate(
      { data: { password } },
      {
        onSuccess: (session) => {
          onLoggedIn();
          queryClient.setQueryData(getGetSessionQueryKey(), session);
        },
      },
    );
  };

  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-background p-4 sm:p-8">
      <div className="w-full max-w-xl rounded-[2rem] bg-muted p-6 sm:p-12">
        <SoundBars count={28} active={login.isPending} className="h-20 w-full sm:h-24" />
        <h1 className="mt-8 font-display text-5xl font-extrabold tracking-tight sm:text-6xl">
          Read Aloud
        </h1>
        <p className="mt-3 text-xl" data-testid="text-login-intro">
          {expired
            ? `You were logged out.${hasText ? ' Your text is still here.' : ''} Enter the password to carry on.`
            : 'Enter the password to start listening.'}
        </p>

        <form onSubmit={submit} className="mt-8 space-y-4">
          <label htmlFor="password" className="block text-lg font-bold">
            Password
          </label>
          <div className="relative">
            <input
              id="password"
              type={visible ? 'text' : 'password'}
              autoComplete="current-password"
              autoFocus
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              data-testid="input-password"
              className="h-16 w-full rounded-2xl border-2 border-input bg-background pr-16 pl-5 text-xl"
            />
            <button
              type="button"
              onClick={() => setVisible((v) => !v)}
              aria-label={visible ? 'Hide password' : 'Show password'}
              data-testid="button-toggle-password"
              className="absolute inset-y-2 right-2 flex w-12 items-center justify-center rounded-xl text-primary hover:bg-muted"
            >
              {visible ? (
                <EyeOff aria-hidden="true" className="size-6" />
              ) : (
                <Eye aria-hidden="true" className="size-6" />
              )}
            </button>
          </div>
          {login.isError ? (
            <ErrorNotice
              title="Could not log in"
              message={errorMessage(login.error)}
              testId="error-login"
            />
          ) : null}
          <button
            type="submit"
            aria-disabled={login.isPending}
            data-testid="button-login"
            className="h-16 w-full rounded-2xl bg-primary text-xl font-bold text-primary-foreground transition-transform hover:bg-[hsl(216_92%_35%)] active:scale-[0.99]"
          >
            {login.isPending ? 'Checking' : 'Log in'}
          </button>
        </form>
      </div>
    </main>
  );
}
