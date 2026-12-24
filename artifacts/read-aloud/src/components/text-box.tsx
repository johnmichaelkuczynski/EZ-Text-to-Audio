import {
  useDeferredValue,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type Dispatch,
  type DragEvent,
  type RefObject,
  type SetStateAction,
} from 'react';
import { FileText, Trash2, Undo2, Upload } from 'lucide-react';
import { useExtractText } from '@workspace/api-client-react';
import { ErrorNotice } from '@/components/notice';
import { SoundBars } from '@/components/sound-bars';
import { errorMessage } from '@/lib/errors';

const ACCEPTED = /\.(txt|docx|pdf)$/i;

type Note =
  | { kind: 'cleared'; previous: string }
  | { kind: 'loaded'; filename: string }
  | { kind: 'appended'; filename: string; fileText: string };

function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () =>
      reject(reader.error ?? new Error('The browser could not read this file.'));
    reader.onload = () => {
      const url = String(reader.result);
      const comma = url.indexOf(',');
      resolve(comma === -1 ? '' : url.slice(comma + 1));
    };
    reader.readAsDataURL(file);
  });
}

function hasFiles(event: DragEvent): boolean {
  return Array.from(event.dataTransfer.types).includes('Files');
}

interface TextBoxProps {
  text: string;
  setText: Dispatch<SetStateAction<string>>;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
}

export function TextBox({ text, setText, textareaRef }: TextBoxProps) {
  const extract = useExtractText();
  const fileInput = useRef<HTMLInputElement>(null);
  const latestText = useRef(text);
  latestText.current = text;

  const [reading, setReading] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const [error, setError] = useState<{ title: string; message: string } | null>(
    null,
  );

  const replaceText = (next: string) => {
    latestText.current = next;
    setText(next);
  };

  const addFiles = async (files: File[]) => {
    if (files.length === 0) return;
    if (reading) {
      setError({
        title: 'One file at a time',
        message: `${reading} is still being read. Add the next file when it is done.`,
      });
      return;
    }
    setError(null);
    setNote(null);
    for (const file of files) {
      try {
        if (!ACCEPTED.test(file.name)) {
          throw new Error('Only .txt, .docx and .pdf files work here.');
        }
        setReading(file.name);
        const dataBase64 = await readBase64(file);
        const { text: fileText } = await extract.mutateAsync({
          data: { filename: file.name, dataBase64 },
        });
        if (fileText.trim() === '') {
          throw new Error('No text was found in this file.');
        }
        const existing = latestText.current;
        if (existing.trim() === '') {
          replaceText(fileText);
          setNote({ kind: 'loaded', filename: file.name });
        } else {
          replaceText(`${existing}\n\n${fileText}`);
          setNote({ kind: 'appended', filename: file.name, fileText });
        }
      } catch (err) {
        setError({
          title: `Could not add ${file.name}`,
          message: errorMessage(err),
        });
        break;
      } finally {
        setReading(null);
      }
    }
  };

  const onPick = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = ''; // lets the same file be picked again
    void addFiles(files);
  };

  // Only file drags are intercepted, so dragging selected text stays native.
  const onDragOver = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setDragging(true);
  };
  const onDragLeave = (event: DragEvent<HTMLElement>) => {
    const to = event.relatedTarget;
    if (!(to instanceof Node) || !event.currentTarget.contains(to)) {
      setDragging(false);
    }
  };
  const onDrop = (event: DragEvent) => {
    setDragging(false);
    if (!hasFiles(event)) return;
    event.preventDefault();
    void addFiles(Array.from(event.dataTransfer.files));
  };

  const clear = () => {
    setNote({ kind: 'cleared', previous: text });
    setError(null);
    replaceText('');
    textareaRef.current?.focus();
  };

  return (
    <section aria-labelledby="text-heading">
      <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3">
        <h2
          id="text-heading"
          className="font-display text-2xl font-bold sm:text-3xl"
        >
          Add your text
        </h2>
        <WordCount text={text} />
        <div className="flex w-full gap-3 sm:ml-auto sm:w-auto">
          <input
            ref={fileInput}
            type="file"
            accept=".txt,.docx,.pdf"
            multiple
            hidden
            onChange={onPick}
            data-testid="input-file"
          />
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            data-testid="button-upload"
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-secondary px-5 text-lg font-bold text-secondary-foreground hover:bg-[hsl(203_92%_82%)] sm:flex-none"
          >
            <Upload aria-hidden="true" className="size-5" />
            Upload
          </button>
          <button
            type="button"
            onClick={clear}
            disabled={text === ''}
            data-testid="button-clear"
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border-2 border-border bg-background px-5 text-lg font-bold text-secondary-foreground hover:bg-muted disabled:cursor-default disabled:border-muted disabled:bg-muted disabled:text-muted-foreground sm:flex-none"
          >
            <Trash2 aria-hidden="true" className="size-5" />
            Clear
          </button>
        </div>
      </div>

      {error ? (
        <div className="mb-4">
          <ErrorNotice
            {...error}
            testId="error-file"
            onDismiss={() => setError(null)}
          />
        </div>
      ) : null}

      <div aria-live="polite">
        {reading ? (
          <div
            data-testid="status-reading-file"
            className="mb-4 flex min-h-14 items-center gap-3 rounded-2xl bg-muted px-4 text-lg"
          >
            <SoundBars count={5} active className="h-6 w-7 shrink-0" />
            <span className="min-w-0 break-words">Reading {reading}</span>
          </div>
        ) : note ? (
          <div
            data-testid="status-text-note"
            className="mb-4 flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-muted px-4 py-2 text-lg"
          >
            <span className="min-w-0 break-words">
              {note.kind === 'cleared'
                ? 'Text cleared.'
                : note.kind === 'loaded'
                  ? `Added ${note.filename}. You can edit it below.`
                  : `Added ${note.filename} after the text you already had.`}
            </span>
            {note.kind === 'cleared' ? (
              <button
                type="button"
                onClick={() => {
                  replaceText(note.previous);
                  setNote(null);
                }}
                data-testid="button-undo-clear"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 font-bold text-primary hover:bg-secondary"
              >
                <Undo2 aria-hidden="true" className="size-5" />
                Bring it back
              </button>
            ) : null}
            {note.kind === 'appended' ? (
              <button
                type="button"
                onClick={() => {
                  replaceText(note.fileText);
                  setNote({ kind: 'loaded', filename: note.filename });
                }}
                data-testid="button-use-only-file"
                className="min-h-11 rounded-xl px-3 font-bold text-primary hover:bg-secondary"
              >
                Use only this file
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      <div
        className="relative"
        onDragEnter={onDragOver}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        <textarea
          ref={textareaRef}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setNote(null);
          }}
          aria-labelledby="text-heading"
          placeholder="Type or paste here, or drop in a .txt, .docx or .pdf file."
          spellCheck={false}
          data-testid="input-text"
          className="block h-[68vh] min-h-[60vh] w-full resize-none overflow-y-auto rounded-3xl border-[3px] border-[hsl(203_88%_76%)] bg-background p-5 text-xl leading-[1.7] placeholder:text-muted-foreground focus:border-primary focus:outline-none sm:p-8 sm:text-[1.375rem]"
        />
        {dragging ? (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-4 rounded-3xl border-4 border-dashed border-primary bg-secondary p-6 text-center">
            <FileText aria-hidden="true" className="size-14 text-primary" />
            <p className="font-display text-3xl font-bold sm:text-4xl">
              Drop it here
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function WordCount({ text }: { text: string }) {
  const deferred = useDeferredValue(text);
  const words = useMemo(
    () => deferred.match(/\S+/g)?.length ?? 0,
    [deferred],
  );
  if (words === 0) return null;
  return (
    <p
      className="text-lg text-muted-foreground tabular-nums"
      data-testid="text-word-count"
    >
      {words.toLocaleString()} {words === 1 ? 'word' : 'words'}
    </p>
  );
}
