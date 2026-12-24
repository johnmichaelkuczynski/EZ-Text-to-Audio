import express, { Router, type IRouter } from "express";
import { LoginBody } from "@workspace/api-zod";
import {
  COOKIE,
  cookieOptions,
  isSignedIn,
  newSession,
  passwordMatches,
} from "../middlewares/auth";

const router: IRouter = Router();
const failures = new Map<string, { count: number; until: number }>();

router.get("/auth/session", (req, res) => {
  res.json({ authenticated: isSignedIn(req) });
});

router.post("/auth/login", express.json({ limit: "4kb" }), (req, res) => {
  const ip = req.ip ?? "unknown";
  const now = Date.now();
  let entry = failures.get(ip);
  if (!entry || entry.until < now) entry = { count: 0, until: now + 15 * 60_000 };
  if (entry.count >= 10) {
    res.status(429).json({ error: "Too many wrong passwords. Try again in 15 minutes." });
    return;
  }
  const { password } = LoginBody.parse(req.body);
  if (!passwordMatches(password)) {
    failures.set(ip, { ...entry, count: entry.count + 1 });
    res.status(401).json({ error: "Wrong password." });
    return;
  }
  failures.delete(ip);
  const session = newSession();
  res.cookie(COOKIE, session.value, session.options);
  res.json({ authenticated: true });
});

router.post("/auth/logout", (_req, res) => {
  res.clearCookie(COOKIE, cookieOptions);
  res.json({ authenticated: false });
});

export default router;
