import { capture } from "../../packages/analyzer/capture";
import { encode } from "../../packages/encoder/encode";
import { planWithVision } from "../../packages/intelligence/vision";
import { writeFile } from "node:fs/promises";
export async function generate(
  url: string,
  dir: string,
  progress: (n: number) => void,
) {
  const captureData = await capture(url, dir);
  const plan = await planWithVision(captureData, dir);
  await writeFile(dir + "/storyboard.json", JSON.stringify(plan, null, 2));
  const film = {
    ...plan,
    slides: captureData.slides,
    dark: captureData.dark,
    color: captureData.color,
  };
  console.log(film.domain, film.category, film.track);
  await encode(film, dir, progress);
}
