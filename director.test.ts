import { test } from "node:test";
import assert from "node:assert/strict";
import { direct, validate } from "./director";
import type { Manifest } from "./capture";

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
    b.scenes.slice(1, -1).map((s) => s.text),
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
  assert.equal(b.scenes.length, 5);
  assert.equal(
    direct(
      example(
        m.desc,
        titles.map((t) => t.replace("tomorrow", "today")),
        "",
      ),
    ).scenes.length,
    6,
  );
  for (const scene of b.scenes.slice(1, -1))
    assert.ok(titles.includes(scene.text));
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
  assert.equal(b.scenes.filter((s) => s.text === "Share a report").length, 1);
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
test("one screen, no truncated copy and no fabricated claims", () => {
  const m = example("A simple app for the", ["Organize projects"], "");
  const b = direct(m);
  assert.equal(b.scenes.length, 3);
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
