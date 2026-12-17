import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium, type Browser } from "playwright";
import { collect, CaptureError } from "../packages/analyzer/capture";
import { direct } from "../packages/director/director";
import { analyze, duplicate, contrast } from "../packages/analyzer/quality";
import sharp from "sharp";
import { readFile } from "node:fs/promises";
test("real tab and carousel changes reach the storyboard once, ignoring no-ops and wraparound", async () => {
  const m = await sample(`<main><h1>Build creative projects</h1>
 <div role="tablist">
 <button role="tab" aria-selected="true" aria-controls="pane">First</button>
 <button role="tab" aria-selected="false" aria-controls="pane" onclick="this.previousElementSibling.setAttribute('aria-selected','false');this.setAttribute('aria-selected','true'); document.getElementById('pane').style.background='gold'">Write Tests</button>
 <button role="tab" aria-selected="false" aria-controls="pane" onclick="this.setAttribute('aria-selected','true')">No change</button>
 </div>
 <div id="pane" style="background:red;height:140px;font-size:50px">Testing tools</div>
 <div class="carousel" style="background:blue;height:180px"><h2>Cloud storage</h2>
 <button aria-label="Next slide" onclick="this.parentElement.style.background=this.parentElement.style.background==='blue'?'orange':'blue'">Next</button></div></main>`);
  const states = m.assets.filter((a) => a.interaction);
  assert.deepEqual(
    states.map((a) => a.kind),
    ["tab", "carousel"],
  );
  // setContent runs on about:blank, which has no hostname.
  const plan = direct({ ...m, domain: "sample.invalid", name: "Sample" });
  for (const a of states)
    assert.deepEqual(
      plan.scenes.find((s) => s.assetId === a.id)?.crop,
      a.interaction,
    );
});

let browser: Browser;
before(async () => {
  browser = await chromium.launch();
});
after(async () => browser.close());
async function sample(html: string, dir?: string) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  try {
    await page.setContent(
      '<!doctype html><meta charset="UTF-8"><style>body,h1,h2{margin:0} section{height:1000px;padding:60px}h1,h2{font-size:60px}</style>' +
        html,
    );
    return await collect(page, "https://sample.invalid/", dir);
  } finally {
    await page.close();
  }
}

test("light single screen, logo and stable source mapping", async () => {
  const html =
    '<header><svg aria-label="logo" width="120" height="60"><circle cx="32" cy="30" r="26" fill="blue"/></svg></header><main><h1>Plan a trip</h1><p>Keep your family itinerary in one place.</p><h2>Settings</h2></main>';
  const dir = "out/test-light";
  const film = await sample(html, dir);
  assert.equal(film.slides.length, 1);
  assert.equal(film.dark, false);
  assert.equal(film.assets.find((a) => a.kind === "logo")?.rank, 1);
  const data = JSON.parse(
    await readFile(dir + "/capture/manifest.json", "utf8"),
  );
  assert.equal(data.shots[0].id, film.slides[0].id);
  assert.equal(data.assets[0].text, "Plan a trip");
  assert.equal(
    data.assets[0].paragraphs[0],
    "Keep your family itinerary in one place.",
  );
  assert.deepEqual((await sample(html)).shots, film.shots);
  for (const a of film.assets) {
    const meta = await sharp(dir + "/capture/" + a.file).metadata();
    assert.deepEqual([meta.width, meta.height], [a.box.width, a.box.height]);
  }
});

test("retain distinct unlabelled media and ignore non-modal donation banners", async () => {
  const film = await sample(`<h1>Product workspace</h1>
 <svg width="400" height="250"><circle cx="90" cy="90" r="70" fill="navy"/></svg>
 <svg width="350" height="200"><rect width="250" height="150" fill="green"/></svg>
 <aside style="position:fixed;bottom:0;width:100%;height:240px;background:red">Donate now</aside>`);
  const crops = film.assets.filter((a) => !a.frame);
  assert.equal(crops.length, 2);
  assert.notEqual(crops[0].id, crops[1].id);
  assert.ok(crops[0].rank < crops[1].rank);
  const pixel = await sharp(
    Buffer.from(film.slides[0].src.split(",")[1], "base64"),
  )
    .extract({ left: 300, top: 800, width: 1, height: 1 })
    .raw()
    .toBuffer();
  assert.ok(pixel[1] > 245);
});

test("dark Chinese long page with lazy product and feature regions", async () => {
  const film = await sample(
    `<style>body{background:#13151d;color:white}</style>
 <main><section><h1>团队协作空间</h1><p>将所有项目文档放在一个地方，方便全员查找。</p></section>
 <section><h2>实时看板</h2><canvas width="800" height="400"></canvas></section>
 <section><h2>分享工作进度</h2><p>成员可以在一个界面查看任务分配。</p></section></main>
 <script>addEventListener('scroll',()=>{if(scrollY>600)setTimeout(()=>{const c=document.querySelector('canvas').getContext('2d');c.fillStyle='orange';c.fillRect(0,0,600,300)},130)})</script>`,
    "out/test-dark",
  );
  assert.equal(film.dark, true);
  assert.deepEqual(
    film.shots.map((s) => s.text),
    ["团队协作空间", "实时看板", "分享工作进度"],
  );
  assert.ok(film.assets.some((a) => a.kind === "product" && !a.frame));
  assert.ok(film.assets.some((a) => a.kind === "feature"));
  for (const shot of film.shots) {
    const a = film.assets.find((a) => a.id === shot.id)!;
    assert.equal(a.text, shot.text);
    assert.ok(
      a.anchor.y >= a.box.y &&
        a.anchor.y + a.anchor.height <= a.box.y + a.box.height,
    );
  }
});
test("empty, restricted, login, occluded and failed image cases", async () => {
  for (const [html, code] of [
    ["<p><button>Click</button></p>", "empty"],
    ["<h1>Access denied</h1>", "restricted"],
    ["<h1>Sign in</h1><input type=password>", "login"],
    [
      '<h1>Store</h1><dialog open style="position:fixed;inset:0;width:100%;height:100%">Choose</dialog>',
      "covered",
    ],
    [
      '<h1>Store</h1><img src="data:image/png,invalid" width="900" height="500">',
      "broken",
    ],
  ])
    await assert.rejects(
      () => sample(html),
      (e) => e instanceof CaptureError && e.code === code,
    );
});
test("reject blank and near-identical captures, weight color by frequency", async () => {
  const draw = async (shapes: string) =>
    analyze(
      await sharp(
        Buffer.from(
          '<svg width="960" height="600" xmlns="http://www.w3.org/2000/svg"><rect width="960" height="600" fill="white"/>' +
            shapes +
            "</svg>",
        ),
      )
        .png()
        .toBuffer(),
    );
  const blank = await draw("");
  assert.ok(blank.blank);
  const shape = '<rect width="400" height="400" fill="#2363ae"/>';
  const a = await draw(shape);
  const b = await draw(shape + '<rect width="12" height="12" fill="red"/>');
  assert.ok(duplicate(a.pixels, b.pixels));
  assert.ok(!duplicate(blank.pixels, b.pixels));
  assert.ok(b.color[2] > b.color[0]);
  assert.ok(
    contrast(
      [20, 20, 25],
      b.color.map((v) => 247 * 0.67 + v * 0.33),
    ) >= 4.5,
  );
});
