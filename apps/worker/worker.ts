import { generate } from "./pipeline";
import { CaptureError } from "../../packages/analyzer/capture";
import { NoCopyError } from "../../packages/director/director";
const [url, dir] = process.argv.slice(2);
try {
  await generate(url, dir, (n) => process.send?.(n));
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
