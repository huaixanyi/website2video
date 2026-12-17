import { capture } from "./capture";
import { encode } from "./encode";
const [url, dir] = process.argv.slice(2);
try {
  const film = await capture(url);
  console.log(film.domain, film.shots, film.track);
  await encode(film, dir, (n) => process.send?.(n));
} catch (e) {
  console.error(e);
  process.exitCode = 1;
}
