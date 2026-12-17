import type { Film } from "./director";
import { fitText } from "./typography";
type Shot = Film["scenes"][number];
const sans = 'Arial,"Microsoft YaHei","Noto Sans CJK SC",sans-serif';
const serif = 'Georgia,"Songti SC","SimSun",serif';
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => clamp(v) ** 2 * (3 - 2 * clamp(v));

export async function prepare(f: Film) {
  const canvas = document.createElement("canvas");
  canvas.width = 1920;
  canvas.height = 1080;
  document.body.replaceChildren(canvas);
  const c = canvas.getContext("2d", { alpha: false })!;
  const images = new Map<string, HTMLImageElement>();
  await Promise.all(
    f.slides.map(async (s) => {
      const im = new Image();
      im.src = s.src;
      await im.decode();
      if (!im.naturalWidth || !im.naturalHeight)
        throw Error("Undecoded capture");
      images.set(s.id, im);
    }),
  );
  await document.fonts.ready;
  // A sparse document may have no visual below its heading. Inspect the
  // proposed crop once, then fall back to the upper part of that same capture.
  for (const shot of f.scenes) {
    if (shot.layout !== "wide" || shot.focus) continue;
    const a = shot.crop;
    c.drawImage(
      images.get(shot.assetId)!,
      a.x,
      a.y,
      a.width,
      a.height,
      0,
      0,
      120,
      48,
    );
    const px = c.getImageData(0, 0, 120, 48).data;
    let different = 0;
    for (let j = 0; j < px.length; j += 4)
      if (
        Math.abs(px[j] - px[0]) +
          Math.abs(px[j + 1] - px[1]) +
          Math.abs(px[j + 2] - px[2]) >
        40
      )
        different++;
    if (different < 16) a.y = 0;
  }
  const ink = f.dark ? "#f9f9f6" : "#16171a",
    bg = f.dark ? "#111216" : "#f7f7f4";
  const accent = "rgb(" + f.color.join(",") + ")";
  const plans = new Map<string, ReturnType<typeof fitText>>();
  function text(
    copy: string,
    x: number,
    y: number,
    w: number,
    h: number,
    max: number,
    min: number,
    reveal = 1,
    align: "left" | "center" | "right" = "left",
    font = sans,
    weight = 700,
  ) {
    const k = JSON.stringify([copy, w, h, max, min, font, weight]);
    if (!plans.has(k))
      plans.set(
        k,
        fitText(copy, w - 12, h, max, min, (s, size) => {
          c.font = weight + " " + size + "px " + font;
          const metrics = c.measureText(s);
          return Math.max(
            metrics.width,
            metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight,
          );
        }),
      );
    const { size, leading, lines } = plans.get(k)!;
    c.save();
    c.font = weight + " " + size + "px " + font;
    c.textAlign = align;
    c.fillStyle = ink;
    const left = x + (align === "center" ? w / 2 : align === "right" ? w : 0);
    lines.forEach((line, i) => {
      const top = y + (h - lines.length * leading) / 2 + i * leading;
      const r = smooth(
        (reveal - (0.3 * i) / Math.max(1, lines.length - 1)) / 0.7,
      );
      c.save();
      c.beginPath();
      c.rect(x - 6, top - 4, w + 12, leading + 8);
      c.clip();
      c.globalAlpha *= r;
      c.fillText(
        line,
        left,
        top + leading * 0.5 + size * 0.34 + (1 - r) * leading,
      );
      c.restore();
    });
    c.restore();
  }
  function picture(s: Shot, p: number, enter: number) {
    const im = images.get(s.assetId)!;
    const wide = s.layout === "wide",
      w =
        s.layout === "detail"
          ? Math.min(
              1420,
              ((s.panelTitle ? 680 : 800) * s.crop.width) / s.crop.height,
            )
          : wide
            ? 1550
            : 1040;
    const a = s.crop,
      h = (w * a.height) / a.width;
    const x = wide || s.layout === "detail" ? 960 : 1300,
      y = s.panelTitle ? 645 : s.layout === "detail" ? 585 : wide ? 695 : 553;
    const target = s.focus;
    const strength = target
      ? Math.max(
          1.04,
          Math.min(
            1.85,
            0.92 * Math.min(a.width / target.width, a.height / target.height),
          ),
        )
      : s.layout === "detail"
        ? 1
        : wide
          ? 1.11
          : 1.055;
    const q = s.motion === "pull" ? 1 - p : p;
    const zoom = 1 + (strength - 1) * q;
    const sw = a.width / zoom,
      sh = a.height / zoom;
    const fx = target ? target.x + target.width / 2 : a.x + a.width * 0.5;
    const fy = target
      ? target.y + target.height / 2
      : a.y + a.height * (wide ? 0.65 : 0.48);
    const sx = Math.max(a.x, Math.min(a.x + a.width - sw, fx - sw / 2));
    const sy = Math.max(a.y, Math.min(a.y + a.height - sh, fy - sh / 2));
    c.save();
    c.translate(
      x + (s.transition === "slide" ? 64 * (1 - enter) : 0),
      y + 28 * (1 - enter),
    );
    c.scale(0.97 + 0.03 * enter, 0.97 + 0.03 * enter);
    if (s.layout === "detail") c.scale(0.88 + 0.12 * q, 0.88 + 0.12 * q);
    c.shadowColor = "#0004";
    c.shadowBlur = 54;
    c.shadowOffsetY = 18;
    c.fillStyle = bg;
    c.beginPath();
    c.roundRect(-w / 2, -h / 2, w, h, 26);
    c.fill();
    c.clip();
    c.shadowColor = "transparent";
    c.drawImage(im, sx, sy, sw, sh, -w / 2, -h / 2, w, h);
    c.restore();
  }
  function paint(s: Shot, frame: number) {
    const local = frame - s.start,
      duration = s.end - s.start;
    const t = local / duration;
    const enter = smooth(local / Math.min(16, duration * 0.36));
    const reveal = Math.min(1, (local + 5) / Math.min(23, duration * 0.45));
    // A still interval around the midpoint keeps poster and video identical.
    const p = 0.72 * smooth(t / 0.43) + 0.28 * smooth((t - 0.61) / 0.39);
    c.fillStyle = bg;
    c.fillRect(0, 0, 1920, 1080);
    const light = c.createRadialGradient(
      1400 + 140 * p,
      540,
      0,
      1410,
      560,
      1250,
    );
    light.addColorStop(0, accent);
    light.addColorStop(1, bg);
    c.globalAlpha = 0.3;
    c.fillStyle = light;
    c.fillRect(0, 0, 1920, 1080);
    c.globalAlpha = 1;
    if (s.layout === "brand" || s.layout === "close") {
      c.save();
      c.translate(960, 540);
      const k = s.layout === "close" ? 1 - enter : p;
      for (let i = 0; i < 3; i++) {
        c.save();
        c.rotate((i + 1) * (0.07 + 0.06 * k));
        c.strokeStyle = ink;
        c.globalAlpha = 0.11 - i * 0.02;
        c.lineWidth = 2;
        c.beginPath();
        c.roundRect(
          -828 - i * 44,
          -347 - i * 34,
          1656 + i * 88,
          694 + i * 68,
          82,
        );
        c.stroke();
        c.restore();
      }
      c.restore();
      c.fillStyle = accent;
      c.fillRect(960 - 94 * enter, 261, 188 * enter, 12);
      text(
        s.text,
        150,
        308,
        1620,
        366,
        164,
        48,
        s.layout === "brand" ? 1 : Math.max(0.5, reveal),
        "center",
      );
      const sub = s.text === f.domain ? f.name : f.domain;
      if (sub !== s.text)
        text(sub, 180, 694, 1560, 122, 46, 32, reveal, "center", sans, 400);
    } else {
      c.fillStyle = accent;
      c.beginPath();
      c.arc(106, 86, 15, 0, Math.PI * 2);
      c.fill();
      text(f.name, 143, 48, 870, 78, 43, 30);
      text(f.domain, 1060, 48, 758, 78, 32, 26, 1, "right", sans, 400);
      if (s.layout === "detail") {
        if (s.panelTitle)
          text(s.text, 110, 139, 1700, 138, 86, 38, reveal, "center");
        picture(s, p, enter);
      } else if (s.layout === "kinetic") {
        c.save();
        c.translate(960, 540);
        c.scale(0.95 + 0.05 * p, 0.95 + 0.05 * p);
        text(s.text, -815, -300, 1630, 600, 176, 48, smooth(t * 2.6), "center");
        c.fillStyle = accent;
        const width = 720 * smooth(t * 1.8);
        c.fillRect(-width / 2, 330, width, 12);
        c.restore();
      } else if (s.layout === "headline") {
        text(s.text, 112, 178, 1670, 695, 118, 44, reveal, "left", serif);
        c.fillStyle = ink;
        c.fillRect(112, 934, 1696 * enter, 3);
      } else {
        picture(s, p, enter);
        if (s.layout === "wide")
          text(s.text, 110, 142, 1700, 202, 79, 38, reveal, "center");
        else text(s.text, 92, 175, 620, 756, 98, 42, reveal);
      }
    }
  }
  const hold = document.createElement("canvas");
  hold.width = 1920;
  hold.height = 1080;
  const prev = hold.getContext("2d")!;
  let held = -1;
  return (frame: number, png = false) => {
    const i = f.scenes.findIndex((s) => frame >= s.start && frame < s.end);
    if (i < 0) throw Error("Frame outside timeline");
    const s = f.scenes[i],
      local = frame - s.start;
    const next = f.scenes[i + 1];
    const cut = next && frame >= s.end - 3 ? i + 1 : i > 0 && local < 4 ? i : 0;
    if (cut) {
      const incoming = f.scenes[cut];
      if (held !== cut) {
        paint(f.scenes[cut - 1], incoming.start - 1);
        prev.drawImage(canvas, 0, 0);
        held = cut;
      }
      paint(incoming, Math.max(incoming.start, frame));
      const edge = Math.round(1920 * smooth((frame - incoming.start + 4) / 8));
      c.save();
      c.beginPath();
      c.rect(edge, 0, 1920 - edge, 1080);
      c.clip();
      c.drawImage(hold, 0, 0);
      c.restore();
      c.fillStyle = accent;
      c.fillRect(edge - 4, 0, 8, 1080);
    } else paint(s, frame);
    c.fillStyle = accent;
    c.fillRect(0, 1072, (1920 * (frame + 1)) / f.totalFrames, 8);
    return canvas
      .toDataURL(png ? "image/png" : "image/jpeg", 0.94)
      .split(",")[1];
  };
}
