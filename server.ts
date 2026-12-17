import Fastify from "fastify";
import serve from "@fastify/static";
import { DatabaseSync } from "node:sqlite";
import { fork } from "node:child_process";
import { resolve } from "node:path";
import { mkdirSync } from "node:fs";
import { check } from "./capture";

const app = Fastify({ bodyLimit: 4096 });
const db = new DatabaseSync("out/jobs.sqlite");
db.exec(
  "CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY,url TEXT,state TEXT,progress INTEGER); UPDATE jobs SET state='queued' WHERE state IN ('reading','rendering')",
);
if (
  !db
    .prepare("PRAGMA table_info(jobs)")
    .all()
    .some((c) => c.name === "error")
)
  db.exec("ALTER TABLE jobs ADD COLUMN error TEXT");
const update = db.prepare("UPDATE jobs SET state=?,progress=? WHERE id=?");
let busy = false;
function run() {
  if (busy) return;
  const job = db
    .prepare("SELECT * FROM jobs WHERE state='queued' ORDER BY rowid LIMIT 1")
    .get();
  if (!job) return;
  busy = true;
  const dir = resolve("out", String(job.id));
  mkdirSync(dir, { recursive: true });
  update.run("reading", 5, job.id);
  const child = fork("./worker.ts", [String(job.url), dir], {
    execArgv: ["--import", "tsx"],
    timeout: 540000,
  });
  child.on("message", (n) => {
    if (typeof n === "number")
      update.run("rendering", 20 + Math.floor(n / 9), job.id);
    else if (
      n &&
      typeof n === "object" &&
      "error" in n &&
      typeof n.error === "string"
    )
      db.prepare("UPDATE jobs SET error=? WHERE id=?").run(n.error, job.id);
  });
  child.on("exit", (code) => {
    update.run(code === 0 ? "ready" : "failed", code === 0 ? 100 : 0, job.id);
    busy = false;
    run();
  });
}
await app.register(serve, { root: resolve("out/web") });
app.post<{ Body: { url: string } }>("/api/jobs", async (req, res) => {
  if (req.headers.origin && req.headers.origin !== "http://" + req.headers.host)
    return res.code(403).send();
  let url;
  try {
    url = await check(req.body.url);
  } catch {
    return res.code(400).send({ error: "Enter a public website address." });
  }
  const id = crypto.randomUUID();
  db.prepare(
    "INSERT INTO jobs(id,url,state,progress) VALUES(?,?,'queued',0)",
  ).run(id, url);
  run();
  return { id };
});
app.get<{ Params: { id: string } }>("/api/jobs/:id", (req, res) => {
  const row = db.prepare("SELECT * FROM jobs WHERE id=?").get(req.params.id);
  return row ?? res.code(404).send();
});
app.get<{ Params: { id: string; file: string } }>(
  "/files/:id/:file",
  (req, res) => {
    const { id, file } = req.params;
    if (
      !["video.mp4", "caption.txt", "poster.png"].includes(file) ||
      !db.prepare("SELECT id FROM jobs WHERE id=? AND state='ready'").get(id)
    )
      return res.code(404).send();
    return res.sendFile(file, resolve("out", id));
  },
);
process.env.ORIGIN = await app.listen({
  port: Number(process.env.PORT || 4173),
  host: "127.0.0.1",
});
console.log(process.env.ORIGIN);
run();
