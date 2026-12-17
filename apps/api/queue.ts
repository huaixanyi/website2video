import { fork } from "node:child_process";
import { resolve } from "node:path";
import { mkdirSync } from "node:fs";
import { nextJob, setProgress, setError } from "./database";
let busy = false;
export function run() {
  if (busy) return;
  const job = nextJob();
  if (!job) return;
  busy = true;
  const dir = resolve("out", String(job.id));
  mkdirSync(dir, { recursive: true });
  setProgress(job.id, "reading", 5);
  const child = fork("./apps/worker/worker.ts", [String(job.url), dir], {
    execArgv: ["--import", "tsx"],
    timeout: 540000,
  });
  child.on("message", (n) => {
    if (typeof n === "number")
      setProgress(job.id, "rendering", 20 + Math.floor(n / 9));
    else if (
      n &&
      typeof n === "object" &&
      "error" in n &&
      typeof n.error === "string"
    )
      setError(job.id, n.error);
  });
  child.on("exit", (code) => {
    setProgress(job.id, code === 0 ? "ready" : "failed", code === 0 ? 100 : 0);
    busy = false;
    run();
  });
}
