import express, { Router, type IRouter } from "express";
import { CreateJobBody, ExtractTextBody } from "@workspace/api-zod";
import { findVoice, listVoices, speak } from "../lib/elevenlabs";
import { extractText } from "../lib/extract";
import { audioFile, jobs, startJob } from "../lib/jobs";

const router: IRouter = Router();
const bigJson = express.json({ limit: "200mb" });

router.get("/voices", async (_req, res) => {
  res.json((await listVoices()).map(({ previewUrl: _, ...voice }) => voice));
});

// ElevenLabs' own recorded sample: costs no credits.
router.get("/voices/:voiceId/sample", async (req, res) => {
  const voice = await findVoice(req.params.voiceId);
  if (!voice?.previewUrl) {
    res.status(404).json({ error: "This voice has no sample." });
    return;
  }
  const sample = await fetch(voice.previewUrl);
  if (!sample.ok) throw new Error(`The sample could not be fetched (${sample.status}).`);
  res.type("audio/mpeg").send(Buffer.from(await sample.arrayBuffer()));
});

// Used by Play. Made at normal speed; the browser applies the slider.
router.post("/voices/:voiceId/preview", express.json({ limit: "16kb" }), async (req, res) => {
  const voice = await findVoice(String(req.params.voiceId));
  const { text } = req.body ?? {};
  if (!voice || typeof text !== "string" || !text.trim() || text.length > 1000) {
    res.status(400).json({ error: "That play request is not valid." });
    return;
  }
  res.type("audio/mpeg").send(await speak(voice.id, text));
});

router.post("/extract", bigJson, async (req, res) => {
  const { filename, dataBase64 } = ExtractTextBody.parse(req.body);
  res.json({ text: await extractText(filename, Buffer.from(dataBase64, "base64")) });
});

router.post("/jobs", bigJson, async (req, res) => {
  const { text, voice, speed } = CreateJobBody.parse(req.body);
  if (!(await findVoice(voice))) {
    res.status(400).json({ error: "Unknown voice." });
    return;
  }
  if (!text.trim()) {
    res.status(400).json({ error: "There is no text to read." });
    return;
  }
  res.status(201).json(await startJob(text, voice, speed));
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
  if (req.query["download"]) res.download(audioFile(job.id), "ez-text-to-audio.mp3");
  else res.sendFile(audioFile(job.id));
});

export default router;
