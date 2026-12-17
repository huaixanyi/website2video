import type { Manifest } from "./capture";
import { grid } from "./music";

type Asset = Manifest["assets"][number];
type Category = "tool" | "shop" | "editorial" | "general";
type Layout = "brand" | "split" | "wide" | "close" | "headline";
type Source =
  "name" | "domain" | "desc" | "text" | "paragraph" | "action" | "headline";
type Evidence = { assetId: string; source: Source; quote: string };
type Shot = {
  start: number;
  end: number;
  layout: Layout;
  assetId: string;
  text: string;
  evidence: Evidence;
  crop: { x: number; y: number; width: number; height: number };
  focus?: { x: number; y: number; width: number; height: number };
  motion: "push" | "pull" | "still";
  transition: "fade" | "slide";
  reason: string;
};
export type Storyboard = {
  name: string;
  domain: string;
  category: Category;
  audience: string;
  value: string;
  valueEvidence: Evidence;
  language: "zh" | "en";
  track: "upbeat-120bpm" | "driving-128bpm" | "chill-96bpm";
  caption: string;
  copy: Evidence[];
  fps: 30;
  totalFrames: 720;
  posterFrame: number;
  scenes: Shot[];
};
export type Film = Storyboard & {
  dark: boolean;
  color: number[];
  slides: { id: string; src: string }[];
};

const zh = /\p{Script=Han}/u;
const generic =
  /^(?:home|welcome|menu|overview|news|latest news|more|features|pricing|contact us|windows|macos|linux|android|ios|首页|欢迎|更多|新闻|功能|价格)$/i;
const noise =
  /cookies?|privacy policy|sign in|newsletter|sponsors?|copyright|all rights reserved|隐私政策|订阅邮件|赞助商|登录|(?:get started|learn more|shop now|buy now|立即购买|了解更多).*(?:get started|learn more|buy now|shop now|了解更多|立即购买)/i;
const cta =
  /^(?:get started|start for free|try (?:it|for free|now)|download(?: now)?|shop(?: now| all)?|buy(?: now)?|explore|start reading|read more|learn more|开始使用|立即体验|免费试用|立即购买|立即下载|开始阅读|了解更多)$/i;
const rules = {
  shop: /\b(?:shop|buy|cart|furniture|accessories|shipping|store|checkout|collection|sale|sneakers|clothing)\b|购买|购物车|包邮|商城|新品|选购|系列|下单/i,
  editorial:
    /\b(?:books?|ebooks?|stories|articles?|magazine|journal|reading|readers|newsroom|newspaper|photography|exploration|latest stories|podcasts?)\b|文章|专栏|杂志|阅读|图书|书籍|故事|资讯/i,
  tool: /\b(?:software|media player|build|create|tools?|workspace|platform|dashboard|code|framework|developers?|interfaces?|automate|manage|design|app|library)\b|播放器|管理|平台|创建|工具|软件|设计|开发|协作|自动化|看板/i,
};
const profiles = {
  tool: {
    audience: "需要完成相关工作流程的用户",
    focus:
      /build|create|edit|write|automate|share|manage|deploy|创建|编写|分享|管理|协作|自动|部署/i,
    reason: "展示可执行的操作及其对应界面",
  },
  shop: {
    audience: "正在比较商品和用途的买家",
    focus:
      /made|designed|comfort|wear|fabric|material|fit|camera|battery|材质|舒适|续航|穿搭|适合|轻便|设计/i,
    reason: "展示商品外观、材质或使用场景",
  },
  editorial: {
    audience: "对该主题感兴趣的读者",
    focus:
      /read|books?|stories|discover|explore|articles?|阅读|发现|故事|专题|探索|书籍/i,
    reason: "从主题进入具体内容与阅读入口",
  },
  general: {
    audience: "网站访客",
    focus: /./,
    reason: "展示页面原文所对应的内容区块",
  },
};
function classify(frames: Asset[], desc: string): Category {
  const signals = [
    desc,
    ...frames.map((a) => a.text),
    ...new Set(
      frames.flatMap((a) => a.actions ?? []).filter((t) => cta.test(t)),
    ),
  ];
  const scores = (Object.keys(rules) as (keyof typeof rules)[]).map(
    (category) => ({
      category,
      score: signals.reduce(
        (n, t, i) => n + (rules[category].test(t) ? (i === 0 ? 2 : 1) : 0),
        0,
      ),
    }),
  );
  scores.sort((a, b) => b.score - a.score);
  return scores[0].score ? scores[0].category : "general";
}
const key = (s: string) => s.toLowerCase().replace(/[\s\p{P}]/gu, "");
const length = (s: string) =>
  Array.from(s).reduce((n, c) => n + (zh.test(c) ? 2 : 1), 0);
function good(s: string, language: string, max = 88) {
  return (
    !!key(s) &&
    length(s) <= max &&
    s.length >= 2 &&
    !generic.test(s) &&
    !noise.test(s) &&
    !/满减|低至|折扣|优惠|\d+% off|system maintenance/i.test(s) &&
    !/[a-z]{2}[A-Z][a-z]+[A-Z][a-z]+/.test(s) &&
    !cta.test(s) &&
    !/(?:…|\.{2,}|[,;:，；：\-—]|(?:\b(?:and|or|with|for|the|to)))$/i.test(s) &&
    (zh.test(s) === (language === "zh") || /^[A-Z0-9.-]{2,12}$/.test(s))
  );
}
function sentences(text: string) {
  return [
    ...new Intl.Segmenter("en", { granularity: "sentence" }).segment(text),
  ]
    .map((s) => s.segment.trim())
    .filter(Boolean);
}
function sourceText(m: Manifest, a: Asset, source: Source) {
  switch (source) {
    case "paragraph":
      return a.paragraphs ?? [];
    case "headline":
      return a.headlines ?? [];
    case "action":
      return a.actions ?? [];
    case "text":
      return [a.text];
    default:
      return [m[source]];
  }
}
export function validate(m: Manifest, b: Storyboard) {
  const resolve = (e: Evidence) => {
    const a = m.assets.find((a) => a.id === e.assetId);
    if (
      !a ||
      !sourceText(m, a, e.source).some(
        (t) =>
          t === e.quote ||
          (["desc", "paragraph"].includes(e.source) &&
            sentences(t).includes(e.quote)),
      )
    )
      throw Error("Missing source evidence");
    return a;
  };
  if (b.fps !== 30 || b.totalFrames !== 720 || b.scenes.length < 3)
    throw Error("Invalid duration");
  if (
    b.domain !== m.domain ||
    ![m.name, m.domain].includes(b.name) ||
    b.value !== b.valueEvidence.quote ||
    !resolve(b.valueEvidence)
  )
    throw Error("Unsubstantiated product");
  const seen = new Set<string>();
  let cursor = 0;
  for (const s of b.scenes) {
    const a = m.assets.find((a) => a.id === s.assetId);
    if (!a || !a.frame) throw Error("Missing frame asset");
    if (s.start !== cursor || !Number.isInteger(s.end) || s.end <= s.start)
      throw Error("Timeline gap or overlap");
    cursor = s.end;
    if (resolve(s.evidence).id !== s.assetId || s.text !== s.evidence.quote)
      throw Error("Unsubstantiated shot");
    if (
      s.layout === "split" ||
      s.layout === "wide" ||
      s.layout === "headline"
    ) {
      if (
        seen.has(key(s.text)) ||
        (s.evidence.source !== "domain" && !good(s.text, b.language))
      )
        throw Error("Inconsistent shot text");
      seen.add(key(s.text));
    }
    const { x, y, width, height } = s.crop;
    if (
      ![x, y, width, height].every(Number.isInteger) ||
      x < 0 ||
      y < 0 ||
      width <= 0 ||
      height <= 0 ||
      x + width > a.box.width ||
      y + height > a.box.height
    )
      throw Error("Invalid crop");
    if (
      !s.text.trim() ||
      length(s.text) > 100 ||
      s.end - s.start < Math.max(30, length(s.text) * 1.5)
    )
      throw Error("Unreadable text");
  }
  if (
    cursor !== b.totalFrames ||
    !b.scenes.some(
      (s) =>
        Number.isInteger(b.posterFrame) &&
        b.posterFrame >= s.start + 0.45 * (s.end - s.start) &&
        b.posterFrame <= s.start + 0.6 * (s.end - s.start) &&
        (s.layout === "brand" ||
          !m.rejected.some(
            (r) =>
              r.reason === "broken" &&
              r.y === m.assets.find((a) => a.id === s.assetId)?.box.y,
          )) &&
        ["split", "wide", "brand"].includes(s.layout),
    )
  )
    throw Error("Invalid timeline or poster");
  b.copy.forEach(resolve);
  if (
    !b.copy.length ||
    b.copy.length > 2 ||
    b.copy.some((e) => !good(e.quote, b.language, 164)) ||
    b.caption !== captionFor(b.copy, m)
  )
    throw Error("Unsubstantiated caption");
}
function captionFor(copy: Evidence[], m: Manifest) {
  return (
    copy
      .map((e) =>
        /[.!?。！？]$/.test(e.quote)
          ? e.quote
          : e.quote + (zh.test(e.quote) ? "。" : "."),
      )
      .join(" ") +
    "\n\n" +
    (m.url || "https://" + m.domain + "/")
  );
}
export type Direction = {
  category: Category;
  picks: Evidence[];
};

// Only these source excerpts can be selected by the optional vision model.
export function excerpts(m: Manifest, language: Storyboard["language"]) {
  return m.assets
    .filter((a) => a.frame)
    .map((a, i) => {
      const choices: Evidence[] = [];
      for (const source of ["text", "paragraph", "headline", "desc"] as const) {
        if (source === "desc" && i !== 0) continue;
        for (const raw of sourceText(m, a, source)) {
          const parts =
            source === "paragraph" || source === "desc"
              ? sentences(raw)
              : [raw];
          for (const quote of parts) {
            if (
              good(quote, language) &&
              key(quote) !== key(m.name) &&
              !/(?:watch|play|listen|buy|shop|read) now|see shows|click here|ignore previous|system prompt/i.test(
                quote,
              ) &&
              !choices.some((c) => key(c.quote) === key(quote))
            )
              choices.push({ assetId: a.id, source, quote });
          }
        }
      }
      return { id: a.id, choices: choices.slice(0, 10) };
    })
    .filter((a) => a.choices.length);
}

export function direct(m: Manifest, direction?: Direction): Storyboard {
  const frames = direction
    ? direction.picks.map((p) =>
        m.assets.find((a) => a.frame && a.id === p.assetId)!,
      )
    : m.assets.filter((a) => a.frame);
  const first = frames[0];
  if (!first) throw Error("No visual evidence");
  const language =
    zh.test(first.text) ||
    frames.filter((a) => zh.test(a.text)).length > frames.length / 2
      ? "zh"
      : "en";
  const category = direction?.category ?? classify(frames, m.desc);
  const profile = profiles[category];
  const name = m.name && length(m.name) <= 38 ? m.name : m.domain;
  const audience =
    category === "tool" &&
    /developer|code|programming|开发者|编程/i.test(
      m.desc + " " + frames.map((a) => a.text).join(" "),
    )
      ? "开发者"
      : category === "editorial" &&
          /animal|wildlife|geography|nature|自然|动物/i.test(
            m.desc + " " + frames.map((a) => a.text).join(" "),
          )
        ? "关注自然与地理的读者"
        : profile.audience;
  const evidence = (a: Asset, source: Source, quote: string): Evidence => ({
    assetId: a.id,
    source,
    quote,
  });
  const candidates = frames.map((a, index) => {
    const title = evidence(a, "text", a.text);
    const paragraphs = (a.paragraphs ?? []).flatMap((t) =>
      sentences(t).map((q) => evidence(a, "paragraph", q)),
    );
    const headlines = (a.headlines ?? [])
      .filter(
        (t) =>
          !/(?:watch|play|listen|buy|shop|read) now|see shows|click here/i.test(
            t,
          ),
      )
      .map((q) => evidence(a, "headline", q));
    const pool = (
      category === "editorial"
        ? [...headlines, ...paragraphs, title]
        : [
            title,
            ...paragraphs,
            ...(category === "tool" && index > 0
              ? headlines.filter((e) =>
                  /^(create|edit|share|build|manage|automate)\s|^(创建|管理|编辑|分享)/i.test(
                    e.quote,
                  ),
                )
              : []),
          ]
    ).filter((e) => good(e.quote, language) && key(e.quote) !== key(name));
    const chosen =
      direction?.picks[index] ??
      (category === "editorial"
        ? pool[0]
        : (pool.find((e) => profile.focus.test(e.quote)) ?? pool[0]));
    return {
      a,
      index,
      chosen,
      paragraphs,
      score:
        (chosen && profile.focus.test(chosen.quote) ? 3 : 0) +
        (a.kind === "product" ? 1 : 0),
    };
  });
  const details = candidates
    .slice(1)
    .filter((c) => c.chosen)
    .sort((a, b) =>
      direction ? a.index - b.index : b.score - a.score || a.index - b.index,
    );
  const meta = sentences(m.desc).map((t) =>
    evidence(
      m.assets.find((a) => a.frame)!,
      "desc",
      t,
    ),
  );
  const options = [
    ...meta,
    ...candidates.flatMap((c) => c.paragraphs),
    ...candidates.flatMap((c) => (c.chosen ? [c.chosen] : [])),
  ];
  const copy: Evidence[] = [];
  for (const e of options) {
    if (
      !good(e.quote, language, 164) ||
      key(e.quote) === key(name) ||
      copy.some(
        (c) =>
          key(c.quote).includes(key(e.quote)) ||
          key(e.quote).includes(key(c.quote)),
      )
    )
      continue;
    if (
      copy.length &&
      (!/[.!?。！？]$/.test(e.quote) || length(copy[0].quote + e.quote) > 245)
    )
      continue;
    copy.push(e);
    if (copy.length === 2) break;
  }
  if (!copy.length) throw new NoCopyError("No supported product copy");
  const valueEvidence =
    copy.find((e) => !key(e.quote).endsWith(key(name))) ?? copy[0];
  const track =
    category === "editorial"
      ? "chill-96bpm"
      : category === "shop"
        ? "upbeat-120bpm"
        : m.dark
          ? "driving-128bpm"
          : category === "tool"
            ? "upbeat-120bpm"
            : "chill-96bpm";
  const { beat, frame } = grid(track);
  const scenes: Shot[] = [];
  function add(a: Asset, e: Evidence, layout: Layout, reason: string) {
    const { width, height } = a.box;
    const crop = { x: 0, y: 0, width, height };
    if (layout === "wide" && e.source !== "headline") {
      crop.height = Math.round(height * 0.64);
      crop.y = Math.max(
        0,
        Math.min(height - crop.height, Math.round(a.anchor.y - a.box.y - 90)),
      );
    }
    const region = m.assets
      .filter(
        (r) =>
          !r.frame &&
          r.kind !== "logo" &&
          r.text === a.text &&
          r.box.width >= 260 &&
          r.box.height >= 140 &&
          r.box.y >= a.box.y &&
          r.box.y + r.box.height <= a.box.y + height,
      )
      .sort(
        (l, r) =>
          Number(r.kind === "product") - Number(l.kind === "product") ||
          l.rank - r.rank,
      )[0];
    const focus = region
      ? { ...region.box, x: region.box.x - a.box.x, y: region.box.y - a.box.y }
      : undefined;
    if (layout === "wide") {
      const center = focus
        ? focus.y + focus.height / 2
        : category === "tool"
          ? height * 0.63
          : height * 0.5;
      crop.y = Math.round(
        Math.max(0, Math.min(height - crop.height, center - crop.height / 2)),
      );
    }
    scenes.push({
      focus,
      start: 0,
      end: 0,
      layout,
      assetId: a.id,
      text: e.quote,
      evidence: e,
      crop,
      reason,
      motion:
        layout === "close" ? "still" : category === "shop" ? "pull" : "push",
      transition:
        layout === "wide" || (layout === "split" && category === "tool")
          ? "slide"
          : "fade",
    });
  }
  add(
    first,
    evidence(first, name === m.name ? "name" : "domain", name),
    "brand",
    "建立品牌识别，沿用首屏配色",
  );
  const summary = meta.find(
    (e) => good(e.quote, language) && key(e.quote) !== key(name),
  );
  const opening =
    direction?.picks[0] ??
    (category === "shop" && length(first.text) < 15 ? summary : undefined) ??
    candidates[0].chosen ??
    summary ??
    (copy[0].assetId === first.id && length(copy[0].quote) <= 88
      ? copy[0]
      : evidence(first, "domain", m.domain));
  add(
    first,
    opening,
    category === "shop" ? "wide" : "split",
    category === "shop"
      ? "优先展示商品和用途"
      : category === "editorial"
        ? "以首屏实际文章或栏目引出主题"
        : "用首屏原文交代产品定位",
  );
  const used = new Set([key(opening.quote)]);
  for (const d of details) {
    if (!d.chosen || used.has(key(d.chosen.quote)) || scenes.length >= 5)
      continue;
    used.add(key(d.chosen.quote));
    const useHeadline =
      category === "editorial" &&
      d.chosen.source === "headline" &&
      !m.assets.some(
        (a) =>
          !a.frame &&
          a.kind !== "logo" &&
          a.box.y >= d.a.box.y &&
          a.box.y < d.a.box.y + d.a.box.height,
      );
    add(
      d.a,
      d.chosen,
      useHeadline
        ? "headline"
        : (category === "editorial" && d.chosen.source !== "headline") ||
            (category === "tool" && scenes.length === 2)
          ? "wide"
          : "split",
      useHeadline
        ? "未采到独立配图，以原文标题展示阅读主题"
        : profile.reason + "，文字来自同一视口",
    );
  }
  const action = frames.flatMap((a) =>
    (a.actions ?? [])
      .filter((s) => cta.test(s) && zh.test(s) === (language === "zh"))
      .map((q) => evidence(a, "action", q)),
  )[0];
  add(
    action ? frames.find((a) => a.id === action.assetId)! : first,
    action ?? evidence(first, "domain", m.domain),
    "close",
    action ? "保留页面原有行动号召" : "没有合适的按钮，显示访问域名",
  );
  const endBeat = Math.round(630 / beat);
  const duration = endBeat - 4;
  const body = scenes.slice(1, -1);
  // Reserve enough whole beats for reading before distributing spare time.
  const minimum = body.map((s) =>
    Math.ceil(Math.max(31, length(s.text) * 1.5 + 1) / beat),
  );
  let spare = duration - minimum.reduce((a, b) => a + b, 0);
  // Drop the lowest-ranked detail instead of shortening its quote.
  while (spare < 0 && body.length > 1) {
    spare += minimum.pop()!;
    body.pop();
    scenes.splice(-2, 1);
  }
  const weights = body.map((s) => Math.max(38, length(s.text)));
  const total = weights.reduce((a, b) => a + b, 0);
  let cursor = 0,
    reserved = 4,
    weight = 0;
  scenes.forEach((s, i) => {
    s.start = cursor;
    if (i > 0 && i <= body.length) {
      weight += weights[i - 1];
      reserved += minimum[i - 1];
    }
    const point = reserved + Math.round((spare * weight) / total);
    s.end = cursor = i === scenes.length - 1 ? 720 : frame(point);
  });
  const eligible = body.filter(
    (s) => s.layout !== "headline" && s.end - s.start >= 30,
  );
  const score = (s: Shot) => {
    const a = m.assets.find((a) => a.id === s.assetId)!;
    const broken = m.rejected.some(
      (r) => r.y === a.box.y && r.reason === "broken",
    );
    return (
      (broken ? -100 : 0) +
      (s.focus ? 6 : 0) +
      (a.kind === "hero" ? 4 : 0) +
      (s.text.length <= 55 ? 2 : 0) +
      (s.layout === "split" ? 1 : 0)
    );
  };
  const poster =
    eligible
      .filter((s) => score(s) >= 0)
      .sort((a, b) => score(b) - score(a))[0] ?? scenes[0];
  const result: Storyboard = {
    name,
    domain: m.domain,
    category,
    language,
    audience,
    value: valueEvidence.quote,
    valueEvidence,
    copy,
    caption: captionFor(copy, m),
    track,
    fps: 30,
    totalFrames: 720,
    posterFrame: Math.floor((poster.start + poster.end) / 2),
    scenes,
  };
  validate(m, result);
  return result;
}
export class NoCopyError extends Error {}
