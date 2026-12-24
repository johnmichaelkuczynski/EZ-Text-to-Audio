import express, { Router, type IRouter, type RequestHandler } from "express";
import { ExtractTextBody } from "@workspace/api-zod";
import { extractText } from "../lib/extract";
import { voices } from "../lib/voices";

const router: IRouter = Router();

router.get("/voices", (_req, res) => {
  res.json(voices);
});

router.post("/extract", express.json({ limit: "200mb" }), async (req, res) => {
  const { filename, dataBase64 } = ExtractTextBody.parse(req.body);
  res.json({ text: await extractText(filename, Buffer.from(dataBase64, "base64")) });
});

// No voice engine is connected. A new one plugs into these three routes.
const noEngine: RequestHandler = (_req, res) => {
  res.status(501).json({ error: "No voice engine is connected yet." });
};
router.get("/voices/:voiceId/sample", noEngine);
router.post("/voices/:voiceId/preview", noEngine);
router.post("/jobs", noEngine);

export default router;
