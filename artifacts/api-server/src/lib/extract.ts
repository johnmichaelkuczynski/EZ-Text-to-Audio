import { spawn } from "node:child_process";
import path from "node:path";

// The bundle lives in artifacts/api-server/dist.
const root = path.resolve(__dirname, "../../..");
const python = path.join(root, ".pythonlibs/bin/python");
const script = path.join(root, "artifacts/api-server/python/extract.py");

export function extractText(filename: string, data: Buffer) {
  return new Promise<string>((resolve, reject) => {
    const child = spawn(python, [script, filename]);
    const out: Buffer[] = [];
    let errors = "";
    child.stdout.on("data", (d: Buffer) => out.push(d));
    child.stderr.on("data", (d: Buffer) => (errors = (errors + d.toString()).slice(-1500)));
    child.on("error", reject);
    child.stdin.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve(Buffer.concat(out).toString("utf8"));
      else reject(new Error(errors.trim() || `Text extraction stopped (exit ${code}).`));
    });
    child.stdin.end(data);
  });
}
