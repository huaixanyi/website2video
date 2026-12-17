import { DatabaseSync } from "node:sqlite";
import type { Job } from "../../packages/shared/types";
import { mkdirSync } from "node:fs";
mkdirSync("out", { recursive: true });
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

export function findJob(id: string) {
  return db.prepare("SELECT * FROM jobs WHERE id=?").get(id) as Job | undefined;
}
export function enqueue(id: string, url: string) {
  db.prepare(
    "INSERT INTO jobs(id,url,state,progress) VALUES(?,?,'queued',0)",
  ).run(id, url);
}
export function nextJob() {
  return db
    .prepare("SELECT * FROM jobs WHERE state='queued' ORDER BY rowid LIMIT 1")
    .get() as Job | undefined;
}
export function setProgress(id: string, state: Job["state"], progress: number) {
  update.run(state, progress, id);
}
export function setError(id: string, error: string) {
  db.prepare("UPDATE jobs SET error=? WHERE id=?").run(error, id);
}
