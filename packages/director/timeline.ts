import type { Shot } from "../shared/types";
export function schedule(
  scenes: Shot[],
  body: Shot[],
  minBeats: (s: Shot) => number,
  endBeat: number,
  frame: (i: number) => number,
) {
  const counts = body.map(minBeats);
  const duration = endBeat - 4;
  while (counts.reduce((a, b) => a + b, 0) < duration) {
    const shortest = counts.indexOf(Math.min(...counts));
    counts[shortest]++;
  }
  scenes.splice(1, scenes.length - 2, ...body);
  let point = 4;
  scenes.forEach((s, i) => {
    s.start = i ? scenes[i - 1].end : 0;
    if (i > 0 && i <= body.length) point += counts[i - 1];
    s.end = i === scenes.length - 1 ? 720 : frame(point);
  });
}
