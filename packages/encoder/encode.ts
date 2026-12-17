import { chromium } from "playwright";
import { validateDelivery } from "./delivery";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { writeFileSync } from "node:fs";
import type { Film } from "../shared/types";
import type { prepare } from "../renderer/film";
declare global {
  interface Window {
    prepare: typeof prepare;
    draw: Awaited<ReturnType<typeof prepare>>;
  }
}
export async function encode(
  f: Film,
  dir: string,
  progress: (n: number) => void,
) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(process.env.ORIGIN + "/?render");
    await page.waitForFunction(() => !!window.prepare);
    await page.evaluate(async (data) => {
      window.draw = await window.prepare(data);
    }, f);
    writeFileSync(dir + "/caption.txt", f.caption);
    writeFileSync(
      dir + "/poster.png",
      Buffer.from(
        await page.evaluate((frame) => window.draw(frame, true), f.posterFrame),
        "base64",
      ),
    );
    const path = dir + "/video.mp4";
    const child = spawn(
      "ffmpeg",
      [
        "-loglevel",
        "error",
        "-y",
        "-f",
        "image2pipe",
        "-framerate",
        String(f.fps),
        "-vcodec",
        "mjpeg",
        "-i",
        "pipe:0",
        "-stream_loop",
        "-1",
        "-i",
        "assets/music/" + f.track + ".wav",
        "-t",
        "24",
        "-c:v",
        "libx264",
        "-threads",
        "4",
        "-preset",
        "veryfast",
        "-crf",
        "18",
        "-vf",
        "scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p",
        "-color_range",
        "tv",
        "-colorspace",
        "bt709",
        "-pix_fmt",
        "yuv420p",
        "-af",
        "volume=-2dB,afade=t=out:st=22.8:d=1.2",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-movflags",
        "+faststart",
        path,
      ],
      { stdio: ["pipe", "ignore", "inherit"] },
    );
    const closed = once(child, "close");
    child.stdin.on("error", () => {});
    try {
      for (let i = 0; i < f.totalFrames; i++) {
        const bytes = Buffer.from(
          await page.evaluate((i) => window.draw(i), i),
          "base64",
        );
        if (child.stdin.destroyed) throw Error("Encoder stopped");
        if (!child.stdin.write(bytes)) await once(child.stdin, "drain");
        if (i % 15 === 0) progress(i);
      }
      child.stdin.end();
      if ((await closed)[0] !== 0) throw Error("Encoding failed");
    } finally {
      child.kill();
    }
    const report = await validateDelivery(dir, f.caption);
    writeFileSync(dir + "/validation.json", JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
  }
}
