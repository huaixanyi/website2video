// The supplied loops have a four-beat pickup before the first strong kick.
export const music = {
  "chill-96bpm": { bpm: 96, downbeat: 2.5 },
  "upbeat-120bpm": { bpm: 120, downbeat: 2 },
  "driving-128bpm": { bpm: 128, downbeat: 1.875 },
} as const;
export function grid(track: keyof typeof music) {
  const { bpm, downbeat } = music[track];
  const period = 60 / bpm;
  return {
    beat: 30 * period,
    frame: (index: number) =>
      Math.round(30 * (downbeat + (index - 4) * period)),
  };
}
