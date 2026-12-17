import type { Film } from "./director";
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
    const shot = f.scenes.find((s) => frame >= s.start && frame < s.end)!;
    const t = frame / f.fps,
      start = shot.start / f.fps;
    const p = (frame - shot.start) / (shot.end - shot.start);
    const reveal = ease((t - start) * 1.35);
    const slide = shot.transition === "slide" ? 1 - reveal : 0;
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
    c.save();
    if (shot.transition === "fade") c.globalAlpha = reveal;
    if (shot.layout === "brand" || shot.layout === "close") {
      c.textAlign = "center";
      c.save();
      c.translate(960, 540);
      const z =
        shot.motion === "still"
          ? 1
          : shot.motion === "pull"
            ? 1.05 - p * 0.05
            : 1 + p * 0.05;
      c.scale(z, z);
      c.beginPath();
      c.rect(-900, -180, 1800, 260);
      c.clip();
      label(shot.text, 0, 50 + 200 * slide, 160, 1660);
      c.restore();
      c.globalAlpha = reveal;
      label(
        shot.text === f.domain ? f.name : f.domain,
        960,
        740,
        46,
        1480,
        400,
      );
      c.globalAlpha = 1;
      c.fillStyle = accent;
      c.fillRect(960 - 90 * reveal, 298, 180 * reveal, 14);
      c.textAlign = "left";
    } else if (shot.layout === "headline") {
      c.fillStyle = ink;
      label(f.name, 120, 130, 42, 1200);
      c.textAlign = "right";
      label(f.domain, 1800, 130, 32, 540, 400);
      c.textAlign = "left";
      c.save();
      c.translate(120, 554);
      const zoom = 1 + p * 0.035;
      c.scale(zoom, zoom);
      c.font = "bold 118px Georgia,serif";
      const lines = [""];
      for (const part of shot.text.split(/(?<=\s)|(?=[\u3000-\u9fff])/u)) {
        if (lines.at(-1) && c.measureText(lines.at(-1) + part).width > 1580)
          lines.push("");
        lines[lines.length - 1] += part;
      }
      const lineHeight = Math.min(140, 680 / lines.length);
      c.font = "bold " + Math.round(lineHeight * 0.84) + "px Georgia,serif";
      lines.forEach((line, i) => {
        const shown = ease((t - start - i * 0.07) * 2);
        c.globalAlpha = shown;
        c.fillText(
          line,
          0,
          (i - (lines.length - 1) / 2) * lineHeight +
            lineHeight * 0.28 +
            42 * (1 - shown),
          1580,
        );
      });
      c.restore();
      c.fillRect(120, 956, 1680 * reveal, 3);
    } else {
      const wide = shot.layout === "wide";
      const im = images[f.slides.findIndex((a) => a.id === shot.assetId)];
      const text = shot.text;
      const crop = shot.crop;
      c.fillStyle = accent;
      c.beginPath();
      c.arc(106, 85, 16, 0, 7);
      c.fill();
      c.fillStyle = ink;
      label(f.name, 143, 101, 43, 900);
      c.textAlign = "right";
      label(f.domain, 1825, 98, 32, 720, 400);
      c.textAlign = "left";
      const w = wide ? 1580 : 1060,
        h = (w * crop.height) / crop.width;
      c.save();
      c.translate((wide ? 960 : 1300) + 160 * slide, wide ? 705 : 552);
      const zoom =
        1 - 0.06 * slide + 0.045 * (shot.motion === "pull" ? 1 - p : p);
      c.scale(zoom, zoom);
      c.shadowColor = "#0005";
      c.shadowBlur = 55;
      c.shadowOffsetY = 22;
      c.fillStyle = bg;
      c.beginPath();
      c.roundRect(-w / 2, -h / 2, w, h, 28);
      c.fill();
      c.clip();
      c.shadowColor = "transparent";
      c.drawImage(
        im,
        crop.x,
        crop.y,
        crop.width,
        crop.height,
        -w / 2,
        -h / 2,
        w,
        h,
      );
      c.restore();
      c.fillStyle = ink;
      if (wide) {
        c.textAlign = "center";
        const lines = wrap(text, text.length > 45 ? 49 : 76, 1680);
        lines.forEach((line, i) =>
          label(
            line,
            960,
            250 + 60 * (1 - reveal) + (i - (lines.length - 1) / 2) * 54,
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
    c.restore();
    c.fillStyle = accent;
    c.fillRect(0, 1070, (1920 * frame) / f.totalFrames, 10);
    return canvas
      .toDataURL(png ? "image/png" : "image/jpeg", 0.94)
      .split(",")[1];
  };
}
