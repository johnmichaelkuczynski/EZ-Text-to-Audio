import { createHmac, timingSafeEqual } from "node:crypto";
import type { CookieOptions, Request, RequestHandler } from "express";

export const COOKIE = "ra_session";
const MAX_AGE = 30 * 24 * 60 * 60 * 1000;

// SameSite=None + Partitioned lets the sign-in work inside the Replit preview frame.
export const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "none",
  partitioned: true,
  path: "/api",
};

function env(name: "APP_PASSWORD" | "SESSION_SECRET"): string {
  const value = process.env[name];
  if (!value) throw new Error(`The ${name} secret is not set.`);
  return value;
}

const hmac = (value: string) =>
  createHmac("sha256", env("SESSION_SECRET")).update(value).digest();

export function passwordMatches(given: string): boolean {
  return timingSafeEqual(hmac(given), hmac(env("APP_PASSWORD")));
}

const sign = (expires: string) =>
  hmac(`${expires}|${env("APP_PASSWORD")}`).toString("base64url");

export function newSession(): { value: string; options: CookieOptions } {
  const expires = String(Date.now() + MAX_AGE);
  return {
    value: `${expires}.${sign(expires)}`,
    options: { ...cookieOptions, maxAge: MAX_AGE },
  };
}

export function isSignedIn(req: Request): boolean {
  const [expires, signature] = String(req.cookies?.[COOKIE] ?? "").split(".");
  if (!expires || !signature || !(Number(expires) > Date.now())) return false;
  const expected = Buffer.from(sign(expires));
  const actual = Buffer.from(signature);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export const requireAuth: RequestHandler = (req, res, next) => {
  if (isSignedIn(req)) next();
  else res.status(401).json({ error: "Please enter the password again." });
};
