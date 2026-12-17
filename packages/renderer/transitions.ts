import type { Film, Shot } from "../shared/types";
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => clamp(v) ** 2 * (3 - 2 * clamp(v));

export function createTransition(
  c: CanvasRenderingContext2D,
  f: Film,
  accent: string,
  paint: (s: Shot, frame: number) => void,
) {
  const canvas = c.canvas;
  const hold = document.createElement("canvas");
  hold.width = 1920;
  hold.height = 1080;
  const prev = hold.getContext("2d")!;
  let held = -1;
  return (frame: number) => {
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
  };
}
