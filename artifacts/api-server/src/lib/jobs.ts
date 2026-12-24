import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { speak } from "./elevenlabs";

const run = promisify(execFile);
const dir = path.join(os.tmpdir(), "ez-text-to-audio");
const KEEP_MS = 6 * 60 * 60 * 1000;
const CHUNK_CHARS = 2500;

export type Job = {
  id: string;
  status: "queued" | "running" | "done" | "error";
  completedChunks: number;
  totalChunks: number;
  error?: string;
  audioUrl?: string;
};

export const jobs = new Map<string, Job>();
export const audioFile = (id: string) => path.join(dir, `${id}.mp3`);

/** Cuts at sentence ends. The pieces joined together equal the original text. */
function split(text: string): string[] {
  const out: string[] = [];
  let rest = text;
  while (rest.length > CHUNK_CHARS) {
    const head = rest.slice(0, CHUNK_CHARS);
    const sentence = /^[\s\S]*(?:[.!?\u2026]["'\u201d\u2019)\]]*(?=\s)|\n)/.exec(head)?.[0];
    const space = head.lastIndexOf(" ");
    const cut = sentence?.length || (space > 0 ? space : CHUNK_CHARS);
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  out.push(rest);
  return out.filter((piece) => piece.trim() !== "");
}

async function removeOld() {
  for (const name of await readdir(dir)) {
    const file = path.join(dir, name);
    const info = await stat(file).catch(() => null);
    if (info && Date.now() - info.mtimeMs > KEEP_MS) {
      await rm(file, { force: true, recursive: true });
      jobs.delete(path.parse(name).name);
    }
  }
}

async function produce(job: Job, text: string, voice: string, speed: number) {
  const work = path.join(dir, `${job.id}-parts`);
  await mkdir(work, { recursive: true });
  try {
    const chunks = split(text);
    job.status = "running";
    job.totalChunks = chunks.length;
    const list: string[] = [];
    for (const [i, chunk] of chunks.entries()) {
      const part = path.join(work, `${i}.mp3`);
      await writeFile(part, await speak(voice, chunk));
      list.push(`file '${part}'`);
      job.completedChunks = i + 1;
    }
    const listFile = path.join(work, "list.txt");
    await writeFile(listFile, list.join("\n"));
    // Join the parts and apply the speed without changing the pitch.
    await run("ffmpeg", [
      "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", listFile,
      "-filter:a", `atempo=${speed}`, "-b:a", "128k", audioFile(job.id),
    ]);
    job.status = "done";
    job.audioUrl = `/api/jobs/${job.id}/audio`;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

export async function startJob(text: string, voice: string, speed: number): Promise<Job> {
  await mkdir(dir, { recursive: true });
  await removeOld();
  const job: Job = { id: randomUUID(), status: "queued", completedChunks: 0, totalChunks: 0 };
  jobs.set(job.id, job);
  produce(job, text, voice, speed).catch((err: Error) => {
    job.status = "error";
    job.error = err.message;
  });
  return job;
}
