import express, { Router, type IRouter } from "express";
import { randomUUID } from "node:crypto";
import { readdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { CreateJobBody, ExtractTextBody } from "@workspace/api-zod";
import { call, jobDir, sampleDir, send } from "../lib/engine";
import { voices } from "../lib/voices";

type Job = {
  id: string;
  status: "queued" | "running" | "done" | "error";
  completedChunks: number;
  totalChunks: number;
  error?: string;
  audioUrl?: string;
};

const jobs = new Map<string, Job>();
const KEEP_MS = 6 * 60 * 60 * 1000;

async function removeOldAudio() {
  for (const name of await readdir(jobDir)) {
    const file = path.join(jobDir, name);
    const info = await stat(file).catch(() => null);
    if (info && Date.now() - info.mtimeMs > KEEP_MS) {
      await rm(file, { force: true });
      jobs.delete(path.parse(name).name);
    }
  }
}

const router: IRouter = Router();
// No practical text limit.
const bigJson = express.json({ limit: "200mb" });

router.get("/voices", (_req, res) => {
  res.json(voices);
});

router.get("/voices/:voiceId/sample", async (req, res) => {
  const voice = voices.find((v) => v.id === req.params.voiceId);
  if (!voice) {
    res.status(404).json({ error: "Unknown voice." });
    return;
  }
  const file = path.join(sampleDir, `${voice.id}.mp3`);
  await call({ type: "sample", voice: voice.id, path: file });
  res.sendFile(file, { dotfiles: "allow" });
});

// Reads a short excerpt of the user's own text. Runs ahead of long jobs.
router.post("/voices/:voiceId/preview", express.json({ limit: "16kb" }), async (req, res) => {
  const voice = voices.find((v) => v.id === req.params.voiceId);
  const { text, speed } = req.body ?? {};
  if (
    !voice ||
    typeof text !== "string" ||
    !text.trim() ||
    text.length > 1000 ||
    typeof speed !== "number" ||
    !(speed >= 0.5 && speed <= 2)
  ) {
    res.status(400).json({ error: "That preview request is not valid." });
    return;
  }
  const file = path.join(jobDir, `preview-${randomUUID()}.mp3`);
  await call({ type: "sample", voice: voice.id, text, speed, path: file });
  res.sendFile(file, () => void rm(file, { force: true }));
});

router.post("/extract", bigJson, async (req, res) => {
  const { filename, dataBase64 } = ExtractTextBody.parse(req.body);
  const result = await call({ type: "extract", filename, data: dataBase64 });
  res.json({ text: result.text ?? "" });
});

router.post("/jobs", bigJson, async (req, res) => {
  const { text, voice, speed } = CreateJobBody.parse(req.body);
  if (!voices.some((v) => v.id === voice)) {
    res.status(400).json({ error: "Unknown voice." });
    return;
  }
  if (!text.trim()) {
    res.status(400).json({ error: "There is no text to read." });
    return;
  }
  await removeOldAudio();
  const id = randomUUID();
  const job: Job = { id, status: "queued", completedChunks: 0, totalChunks: 0 };
  jobs.set(id, job);
  send(
    { type: "tts", text, voice, speed, path: path.join(jobDir, `${id}.mp3`) },
    (e) => {
      if (e.event === "progress") {
        job.status = "running";
        job.completedChunks = e.done;
        job.totalChunks = e.total;
      } else if (e.event === "done") {
        job.status = "done";
        job.audioUrl = `/api/jobs/${id}/audio`;
      } else {
        job.status = "error";
        job.error = e.error;
      }
    },
    id,
  );
  res.status(201).json(job);
});

router.get("/jobs/:jobId", (req, res) => {
  const job = jobs.get(req.params.jobId);
  if (!job) {
    res.status(404).json({ error: "This audio is no longer available (the server restarted or it expired). Please generate it again." });
    return;
  }
  res.set("Cache-Control", "no-store").json(job);
});

router.get("/jobs/:jobId/audio", (req, res) => {
  const job = jobs.get(req.params.jobId);
  if (job?.status !== "done") {
    res.status(404).json({ error: "This audio is not available. Please generate it again." });
    return;
  }
  const file = path.join(jobDir, `${job.id}.mp3`);
  if (req.query["download"]) res.download(file, "ez-text-to-audio.mp3");
  else res.sendFile(file);
});

export default router;
