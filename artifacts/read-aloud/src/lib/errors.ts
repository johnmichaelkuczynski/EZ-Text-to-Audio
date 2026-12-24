/** The server's own error text when there is one, otherwise the thrown message. */
export function errorMessage(err: unknown): string {
  if (typeof err === 'object' && err !== null) {
    const { data, message } = err as { data?: unknown; message?: unknown };
    if (typeof data === 'object' && data !== null && 'error' in data) {
      const { error } = data as { error: unknown };
      if (typeof error === 'string' && error) return error;
    }
    if (typeof message === 'string' && message) return message;
  }
  return String(err);
}

export function errorStatus(err: unknown): number | undefined {
  if (typeof err === 'object' && err !== null && 'status' in err) {
    const { status } = err as { status: unknown };
    if (typeof status === 'number') return status;
  }
  return undefined;
}

/** Reads the error out of a failed raw fetch() response. */
export async function responseError(response: Response): Promise<string> {
  const body = await response.text();
  try {
    const parsed: unknown = JSON.parse(body);
    if (typeof parsed === 'object' && parsed !== null && 'error' in parsed) {
      const { error } = parsed as { error: unknown };
      if (typeof error === 'string' && error) return error;
    }
  } catch {
    // Not JSON: fall through to the status line.
  }
  return `The server answered ${response.status} ${response.statusText}`.trim();
}
