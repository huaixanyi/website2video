import { capture, CaptureError } from "./capture";
import { encode } from "./encode";
import { NoCopyError } from "./director";
import { planWithVision } from "./vision";
import { writeFile } from "node:fs/promises";
const [url, dir] = process.argv.slice(2);
try {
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
  await encode(film, dir, (n) => process.send?.(n));
} catch (e) {
  if (e instanceof CaptureError) process.send?.({ error: e.message });
  if (e instanceof NoCopyError)
    process.send?.({
      error:
        "Not enough clear product copy. Try a public page with a product description.",
    });
  console.error(e);
  process.exitCode = 1;
}
