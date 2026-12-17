import type { Shot } from "../shared/types";
export function picture(
  c: CanvasRenderingContext2D,
  images: Map<string, HTMLImageElement>,
  bg: string,
  s: Shot,
  p: number,
  enter: number,
) {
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
