import { test } from "node:test";
import assert from "node:assert/strict";
import { direct, validate } from "../packages/director/director";
import { grid } from "../packages/director/music";
import type { Manifest } from "../packages/analyzer/capture";

test("prefer product actions to platform download headings", () => {
  const m = example(
    "Open source media player.",
    ["Desktop player", "Customize", "Windows"],
    "Download",
  );
  m.assets[1].headlines = ["Create skins with the editor."];
  const b = direct(m);
  assert.equal(b.category, "tool");
  assert.equal(b.scenes[2].layout, "wide");
  assert.equal(b.scenes[2].crop.height, 576);
  assert.deepEqual(
    b.scenes
      .filter((s) => ["wide", "split"].includes(s.layout))
      .map((s) => s.text),
    ["Desktop player", "Create skins with the editor."],
  );
});

test("poster avoids failed assets, transition frames and incomplete motion", () => {
  const m = example(
    "A tool for planning.",
    ["Plan together", "Share progress"],
    "",
  );
  m.rejected.push({ y: 0, reason: "broken" });
  const b = direct(m);
  assert.ok(
    b.posterFrame > b.scenes[2].start && b.posterFrame < b.scenes[2].end,
  );
  assert.throws(() => validate(m, { ...b, posterFrame: b.scenes[2].start }));
  m.rejected.push({ y: 900, reason: "broken" });
  assert.ok(direct(m).posterFrame < b.scenes[0].end);
});

test("dense stories keep whole headlines within their reading budget", () => {
  const titles = ["A", "B", "C", "D"].map(
    (letter) =>
      letter + " story " + "with many details ".repeat(4) + "tomorrow",
  );
  const m = example("A magazine of stories.", titles, "");
  const b = direct(m);
  for (const scene of b.scenes.slice(1, -1)) {
    assert.ok(scene.end - scene.start <= 120);
    if (scene.layout === "detail")
      assert.ok(titles.includes(scene.evidence.quote));
    else assert.ok(scene.text === m.name || titles.includes(scene.text));
  }
  assert.deepEqual(
    new Set(
      b.scenes.filter((s) => s.layout === "detail").map((s) => s.assetId),
    ),
    new Set(m.assets.map((a) => a.id)),
  );
  assert.equal(b.scenes.at(-1)?.end, 720);
});

function example(desc: string, titles: string[], action: string): Manifest {
  const assets = titles.map((text, i) => ({
    id: "shot-" + i,
    file: i + ".jpg",
    frame: true,
    text,
    box: { x: 0, y: i * 900, width: 1440, height: 900 },
    anchor: { x: 40, y: i * 900 + 130, width: 600, height: 90 },
    kind: i ? "feature" : "hero",
    rank: 1,
    label: "",
    paragraphs: [] as string[],
    actions: [action],
    headlines: [] as string[],
  }));
  return {
    name: "Studio",
    domain: "studio.example",
    url: "https://studio.example/launch",
    desc,
    descriptionSource: "metadata",
    assets,
    shots: assets.map((a) => ({ id: a.id, text: a.text, y: a.box.y })),
    version: 2,
    color: [32, 40, 120],
    dark: false,
    rejected: [],
  };
}

test("tool story follows visible actions and preserves the exact page path", () => {
  const m = example(
    "A shared workspace for developers. Build a dashboard with your team.",
    [
      "Build a dashboard",
      "Share a report",
      "Share a report",
      "Get StartedLearn More",
    ],
    "Get started",
  );
  const b = direct(m);
  assert.equal(b.category, "tool");
  assert.equal(b.audience, "开发者");
  assert.equal(b.scenes.at(-1)?.text, "Get started");
  assert.equal(b.scenes[2].layout, "wide");
  assert.ok(b.scenes[2].crop.height < 900);
  assert.equal(
    b.scenes.filter((s) => s.layout !== "detail" && s.text === "Share a report")
      .length,
    1,
  );
  assert.ok(!JSON.stringify(b).includes("StartedLearn"));
  assert.ok(b.caption.endsWith(m.url));
  assert.deepEqual(b, direct(m));
});
test("Chinese shop prioritizes product, fit and real CTA without English metadata", () => {
  const m = example(
    "Shop the collection online.",
    ["轻便运动鞋系列", "适合日常通勤的透气鞋面", "Shop now"],
    "立即购买",
  );
  m.assets[0].paragraphs = [
    "轻便运动鞋采用透气面料。无论日常通勤还是周末出游，都能自在穿搭。",
  ];
  const b = direct(m);
  assert.equal(b.category, "shop");
  assert.equal(b.language, "zh");
  assert.equal(b.scenes[1].layout, "wide");
  assert.equal(b.scenes[1].motion, "pull");
  assert.equal(b.scenes.at(-1)?.text, "立即购买");
  assert.ok(!b.caption.includes("Shop"));
  assert.ok(b.caption.includes("透气面料。"));
  assert.equal(b.copy.length, 2);
});
test("editorial uses a specific linked headline and falls back to domain", () => {
  const m = example(
    "A magazine about wildlife.",
    ["Latest Stories", "Oceans"],
    "Sign in",
  );
  m.assets[0].headlines = ["How whales find food beneath the ice"];
  m.assets[1].headlines = ["Tracking sea turtles across the ocean"];
  const b = direct(m);
  assert.equal(b.category, "editorial");
  assert.equal(b.track, "chill-96bpm");
  assert.equal(b.scenes[1].text, m.assets[0].headlines[0]);
  assert.equal(b.scenes[2].layout, "headline");
  assert.equal(b.scenes[2].text, m.assets[1].headlines[0]);
  assert.equal(b.scenes.at(-1)?.text, m.domain);
});
test("short pages use distinct DOM crops and stay on beat at all three tempos", () => {
  for (const [desc, dark, track] of [
    ["A developer tool for building software.", false, "upbeat-120bpm"],
    ["A developer tool for building software.", true, "driving-128bpm"],
    ["A magazine of stories.", false, "chill-96bpm"],
  ] as const) {
    const m = example(desc, ["Organize projects"], "Create a project");
    m.dark = dark;
    m.assets[0].regions = [
      { control: false, box: { x: 700, y: 215, width: 620, height: 320 } },
      { control: true, box: { x: 100, y: 450, width: 360, height: 50 } },
    ];
    const b = direct(m);
    assert.equal(b.track, track);
    const g = grid(b.track);
    for (const s of b.scenes) {
      assert.ok(s.end - s.start <= 120);
      assert.equal(s.start, g.frame(Math.round(s.start / g.beat)));
    }
    assert.ok(
      b.scenes.some(
        (s) => s.layout === "kinetic" && s.text === "Create a project",
      ),
    );
    for (const { box } of m.assets[0].regions)
      assert.ok(
        b.scenes.some(
          (s) =>
            s.layout === "detail" &&
            s.crop.x === box.x - 6 &&
            s.crop.width === box.width + 12,
        ),
      );
  }
});

test("one screen, no truncated copy and no fabricated claims", () => {
  const m = example("A simple app for the", ["Organize projects"], "");
  const b = direct(m);
  assert.ok(b.scenes.slice(1, -1).every((s) => s.end - s.start <= 120));
  assert.ok(b.scenes.some((s) => String(s.layout) === "kinetic"));
  assert.ok(new Set(b.scenes.map((s) => JSON.stringify(s.crop))).size >= 3);
  assert.equal(b.value, "Organize projects");
  assert.equal(b.scenes.at(-1)?.end, 720);
  assert.throws(() => direct({ ...m, assets: [] }));
});
test("reject broken timing, missing images, ungrounded text, invalid crops and unreadable durations", () => {
  const m = example(
    "A tool for shared planning.",
    ["Plan projects", "Share a calendar"],
    "",
  );
  for (const change of [
    (b: ReturnType<typeof direct>) => b.scenes[1].start++,
    (b: ReturnType<typeof direct>) => (b.scenes[1].assetId = "missing"),
    (b: ReturnType<typeof direct>) =>
      (b.scenes[1].text = "Guaranteed 20% growth"),
    (b: ReturnType<typeof direct>) => (b.scenes[1].crop.x = -1),
    (b: ReturnType<typeof direct>) => (b.scenes[0].end = 1),
    (b: ReturnType<typeof direct>) => (b.scenes[b.scenes.length - 1].end = 719),
    (b: ReturnType<typeof direct>) => (b.caption = "Fake"),
  ]) {
    const b = direct(m);
    change(b);
    assert.throws(() => validate(m, b));
  }
});
