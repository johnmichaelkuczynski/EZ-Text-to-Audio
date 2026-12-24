import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { logger } from "./logger";

// The bundle lives in artifacts/api-server/dist.
const root = path.resolve(__dirname, "../../..");
const python = path.join(root, ".pythonlibs/bin/python");
const script = path.join(root, "artifacts/api-server/python/worker.py");
const hfHome = path.join(root, ".hf-cache");
export const sampleDir = path.join(hfHome, "samples");
export const jobDir = path.join(os.tmpdir(), "read-aloud-jobs");
mkdirSync(sampleDir, { recursive: true });
mkdirSync(jobDir, { recursive: true });

export type WorkerEvent =
  | { id: string; event: "progress"; done: number; total: number }
  | { id: string; event: "done"; text?: string }
  | { id: string; event: "error"; error: string };

const listeners = new Map<string, (e: WorkerEvent) => void>();
let worker: ChildProcessWithoutNullStreams | null = null;

function start(): ChildProcessWithoutNullStreams {
  const child = spawn(python, [script], {
    env: { ...process.env, HF_HOME: hfHome },
  });
  let stderrTail = "";
  let failed = false;
  const fail = (reason: string) => {
    if (failed) return;
    failed = true;
    if (worker === child) worker = null;
    const error = `The voice engine stopped: ${reason}${stderrTail ? `\n${stderrTail.trim()}` : ""}`;
    logger.error({ error }, "Voice worker failed");
    for (const [id, listener] of listeners) {
      listener({ id, event: "error", error });
    }
    listeners.clear();
  };
  child.stderr.on("data", (d: Buffer) => {
    stderrTail = (stderrTail + d.toString()).slice(-1500);
    logger.info({ worker: d.toString().trim() }, "Voice worker");
  });
  readline.createInterface({ input: child.stdout }).on("line", (line) => {
    const msg = JSON.parse(line) as WorkerEvent;
    listeners.get(msg.id)?.(msg);
    if (msg.event !== "progress") listeners.delete(msg.id);
  });
  child.on("error", (err) => fail(err.message));
  child.stdin.on("error", (err) => fail(err.message));
  child.on("close", (code, signal) => fail(`exit ${signal ?? code}`));
  return child;
}

export function send(
  request: Record<string, unknown>,
  listener: (e: WorkerEvent) => void,
  id: string = randomUUID(),
) {
  worker ??= start();
  listeners.set(id, listener);
  worker.stdin.write(`${JSON.stringify({ ...request, id })}\n`);
}

/** Send a request and wait for its final result. */
export function call(request: Record<string, unknown>) {
  return new Promise<{ text?: string }>((resolve, reject) => {
    send(request, (e) => {
      if (e.event === "done") resolve(e);
      else if (e.event === "error") reject(new Error(e.error));
    });
  });
}
