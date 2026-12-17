// Re-render a local manifest without network access or billable model calls.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { direct } from "../packages/director/director";
import { encode } from "../packages/encoder/encode";
import type { Manifest } from "../packages/analyzer/capture";
import { grid } from "../packages/director/music";
import assert from "node:assert/strict";

process.env.ORIGIN ??= "http://127.0.0.1:4173";
for (const id of process.argv.slice(2)) {
  if (!/^[\w.-]+$/.test(id) || id.includes(".."))
    throw Error("Invalid capture ID");
  const source = "out/" + id + "/capture/";
  const m: Manifest = JSON.parse(
    readFileSync(source + "manifest.json", "utf8"),
  );
  if (!m.domain) {
    m.domain = "demo.example";
    m.name = "协作空间";
  }
  const slides = m.assets
    .filter((a) => a.frame)
    .map((a) => {
      assert.match(a.file, /^[a-f0-9]+\.jpg$/);
      return {
        id: a.id,
        src:
          "data:image/jpeg;base64," +
          readFileSync(source + a.file).toString("base64"),
      };
    });
  const plan = direct(m);
  const dir = "out/review-" + id;
  mkdirSync(dir, { recursive: true });
  const g = grid(plan.track);
  for (const s of plan.scenes)
    assert.equal(s.start, g.frame(Math.round(s.start / g.beat)));
  writeFileSync(dir + "/storyboard.json", JSON.stringify(plan, null, 2));
  console.log(
    id,
    plan.track,
    plan.posterFrame,
    plan.scenes.map((s) => s.start),
  );
  await encode(
    { ...plan, color: m.color, dark: m.dark, slides },
    dir,
    () => {},
  );
  console.log(readFileSync(dir + "/validation.json", "utf8"));
}
