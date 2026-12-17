import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { analyze } from "../analyzer/quality";

export function checkAudio(path: string) {
  const bytes = execFileSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-xerror",
      "-i",
      path,
      "-map",
      "0:a:0",
      "-ac",
      "1",
      "-ar",
      "16000",
      "-f",
      "s16le",
      "pipe:1",
    ],
    { maxBuffer: 2_000_000 },
  );
  const pcm = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2);
  function db(x: number) {
    return 20 * Math.log10(Math.max(x / 32768, 1e-6));
  }
  function rms(samples: Int16Array) {
    return db(
      Math.sqrt(samples.reduce((n, s) => n + s * s, 0) / samples.length),
    );
  }
  const peak = db(pcm.reduce((a, b) => Math.max(a, Math.abs(b)), 0));
  const mean = rms(pcm),
    tail = rms(pcm.slice(-1600));
  if (
    Math.abs(pcm.length / 16000 - 24) > 0.1 ||
    mean < -45 ||
    tail > mean - 10 ||
    peak >= 0
  )
    throw Error("Invalid audio duration, level or fade");
  return { mean, peak, tail };
}
// Compare with the start of each hold, not the previous frame: tiny
// per-frame camera movements accumulate. Ignore the progress strip.
export function checkMotion(samples: Buffer) {
  const stride = 96 * 54;
  let reference = 0,
    longest = 0;
  for (let i = 0; i < samples.length / stride; i++) {
    let changed = 0;
    for (let p = 96 * 6; p < stride - 96 * 2; p++) {
      if (
        Math.abs(samples[i * stride + p] - samples[reference * stride + p]) > 12
      )
        changed++;
    }
    if (changed >= 24) reference = i;
    longest = Math.max(longest, i - reference + 1);
    if (longest > 120)
      throw Error("Static video exceeds four seconds at frame " + reference);
  }
  return { longestStaticFrames: longest };
}
export async function validateDelivery(dir: string, caption: string) {
  const raw = new TextDecoder("utf-8", { fatal: true }).decode(
    readFileSync(dir + "/caption.txt"),
  );
  if (!raw.trim() || raw !== caption || raw.includes("\0"))
    throw Error("Invalid caption");
  const png = readFileSync(dir + "/poster.png");
  const image = sharp(png, { failOn: "warning" });
  const meta = await image.metadata();
  if (
    meta.format !== "png" ||
    meta.width !== 1920 ||
    meta.height !== 1080 ||
    (await analyze(png)).blank
  )
    throw Error("Invalid poster");
  await image.raw().toBuffer();
  const path = dir + "/video.mp4";
  const { streams } = JSON.parse(
    execFileSync(
      "ffprobe",
      ["-v", "error", "-show_streams", "-of", "json", path],
      { encoding: "utf8" },
    ),
  );
  const [v, a] = streams;
  if (
    v?.width !== 1920 ||
    v.height !== 1080 ||
    v.codec_name !== "h264" ||
    v.pix_fmt !== "yuv420p" ||
    +v.nb_frames !== 720 ||
    v.avg_frame_rate !== "30/1" ||
    a?.codec_name !== "aac" ||
    !(Math.abs(+v.duration - 24) < 0.05)
  )
    throw Error("Invalid video streams");
  // Decode every frame. Reject uniform frames, including faded-to-black cuts.
  const samples = execFileSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-xerror",
      "-threads",
      "3",
      "-i",
      path,
      "-an",
      "-vf",
      "scale=96:54,format=gray",
      "-f",
      "rawvideo",
      "pipe:1",
    ],
    { maxBuffer: 5_000_000 },
  );
  const stride = 96 * 54;
  if (samples.length !== 720 * stride) throw Error("Incomplete video");
  let minRange = 255;
  for (let i = 0; i < 720; i++) {
    const pixels = samples.subarray(i * stride, (i + 1) * stride);
    const range = Math.max(...pixels) - Math.min(...pixels);
    minRange = Math.min(minRange, range);
    if (range < 12) throw Error("Empty frame " + i);
  }
  return {
    frames: 720,
    minRange,
    ...checkMotion(samples),
    audioDb: checkAudio(path),
  };
}
