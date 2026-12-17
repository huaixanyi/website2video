import type { Film } from "./capture";
export async function prepare(f: Film) {
  const canvas = document.createElement("canvas");
  canvas.width = 1920;
  canvas.height = 1080;
  document.body.replaceChildren(canvas);
  const c = canvas.getContext("2d", { alpha: false })!;
  const images = await Promise.all(
    f.slides.map(async (s) => {
      const im = new Image();
      im.src = s.src;
      await im.decode();
      return im;
    }),
  );
  const ink = f.dark ? "#fcfcff" : "#141419";
  const bg = f.dark ? "#101014" : "#f7f7f4";
  const accent = "rgb(" + f.color.join(",") + ")";
  const ease = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 4;
  function label(
    str: string,
    x: number,
    y: number,
    size: number,
    width: number,
    weight = 700,
  ) {
    c.font = weight + " " + size + "px Arial,sans-serif";
    c.fillText(str, x, y, width);
  }
  function wrap(text: string, size: number, w: number) {
    c.font = "700 " + size + "px Arial,sans-serif";
    const lines = [""];
    for (const word of text.split(/(?<=\s)|(?=[\u3000-\u9fff])/u)) {
      if (lines.at(-1) && c.measureText(lines.at(-1) + word).width > w)
        lines.push("");
      lines[lines.length - 1] += word;
    }
    return lines;
  }
  return (frame: number, png = false) => {
    const t = frame / 30;
    const beat = f.dark ? 60 / 128 : f.track.startsWith("chill") ? 0.625 : 0.5;
    const n = Math.max(3, images.length);
    const end = beat * Math.round(21 / beat);
    const opening = 4 * beat;
    const times = Array.from(
      { length: n + 1 },
      (_, i) => opening + Math.round(((end - opening) * i) / n / beat) * beat,
    );
    const j = times.filter((v) => v <= t).length - 1;
    const start = times[j] ?? 0;
    const p = (t - start) / ((times[j + 1] ?? (j < 0 ? opening : 24)) - start);
    const reveal = ease((t - start) * 1.35);
    c.fillStyle = bg;
    c.fillRect(0, 0, 1920, 1080);
    const g = c.createRadialGradient(
      1400 + 250 * Math.sin(t * 0.4),
      680,
      0,
      1440,
      680,
      1250,
    );
    g.addColorStop(0, accent);
    g.addColorStop(1, bg);
    c.globalAlpha = 0.33;
    c.fillStyle = g;
    c.fillRect(0, 0, 1920, 1080);
    c.globalAlpha = 1;
    c.fillStyle = ink;
    if (j < 0 || j === n) {
      c.textAlign = "center";
      c.save();
      c.translate(960, 540);
      c.scale(1 + p * 0.05, 1 + p * 0.05);
      c.beginPath();
      c.rect(-900, -180, 1800, 260);
      c.clip();
      label(f.name, 0, 50 + 240 * (1 - reveal), 190, 1660);
      c.restore();
      c.globalAlpha = reveal;
      label(f.domain, 960, 740, 46, 1480, 400);
      c.globalAlpha = 1;
      c.fillStyle = accent;
      c.fillRect(960 - 90 * reveal, 298, 180 * reveal, 14);
      c.textAlign = "left";
    } else {
      const idx = Math.min(j, images.length - 1);
      const wide = j === 1;
      const im = images[idx];
      const text =
        j >= images.length
          ? ((j === 2 && f.detail) || f.desc || f.name).slice(0, 125)
          : f.slides[idx].text;
      c.fillStyle = accent;
      c.beginPath();
      c.arc(106, 85, 16, 0, 7);
      c.fill();
      c.fillStyle = ink;
      label(f.name, 143, 101, 43, 900);
      c.textAlign = "right";
      label(f.domain, 1825, 98, 32, 720, 400);
      c.textAlign = "left";
      const w = wide ? 1650 : 1060;
      c.save();
      c.translate((wide ? 960 : 1300) + 160 * (1 - reveal), wide ? 880 : 552);
      const zoom = 0.94 + 0.06 * reveal + 0.055 * p;
      c.scale(zoom, zoom);
      c.shadowColor = "#0005";
      c.shadowBlur = 55;
      c.shadowOffsetY = 22;
      c.fillStyle = bg;
      c.beginPath();
      c.roundRect(-w / 2, -w * 0.3125, w, w * 0.625, 28);
      c.fill();
      c.clip();
      c.shadowColor = "transparent";
      c.drawImage(im, -w / 2, -w * 0.3125, w, w * 0.625);
      c.restore();
      c.fillStyle = ink;
      if (wide) {
        c.textAlign = "center";
        const lines = wrap(text, text.length > 45 ? 49 : 76, 1680);
        lines
          .slice(0, 3)
          .forEach((line, i) =>
            label(
              line,
              960,
              250 +
                60 * (1 - reveal) +
                (i - (Math.min(3, lines.length) - 1) / 2) * 54,
              text.length > 45 ? 49 : 76,
              1710,
            ),
          );
        c.textAlign = "left";
      } else {
        let size = 100,
          lines = wrap(text, size, 620);
        while (lines.length * size > 620 && size > 42)
          lines = wrap(text, (size -= 4), 620);
        lines.forEach((l, i) => {
          c.globalAlpha = ease((t - start - i * 0.045) * 2);
          label(
            l,
            90,
            570 +
              (i - (lines.length - 1) / 2) * size * 1.05 +
              48 * (1 - c.globalAlpha),
            size,
            625,
          );
        });
        c.globalAlpha = 1;
      }
    }
    c.fillStyle = accent;
    c.fillRect(0, 1070, (1920 * t) / 24, 10);
    return canvas
      .toDataURL(png ? "image/png" : "image/jpeg", 0.94)
      .split(",")[1];
  };
}
