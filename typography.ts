type Measure = (text: string, size: number) => number;
const words = new Intl.Segmenter("zh", { granularity: "word" });
const graphemes = new Intl.Segmenter("zh", { granularity: "grapheme" });
export function fitText(
  text: string,
  width: number,
  height: number,
  max: number,
  min: number,
  measure: Measure,
) {
  const tokens = Array.from(words.segment(text), (p) => p.segment);
  // Keep identifiers and URLs intact when a smaller single line can fit.
  if (/^[a-z0-9_.:/-]+$/i.test(text)) {
    for (let size = max; size >= min; size--) {
      const leading = Math.ceil(size * 1.24);
      if (leading <= height && measure(text, size) <= width)
        return { lines: [text], size, leading, shortened: false };
    }
  }
  function wrap(size: number) {
    const lines: string[] = [];
    let line = "";
    function add(s: string) {
      if (!line) s = s.trimStart();
      if (!s) return;
      if (measure(line + s, size) > width && line) {
        if (/^[，。！？、：；）】,.!?]/u.test(s)) {
          const parts = Array.from(graphemes.segment(line), (p) => p.segment);
          const tail = parts.pop()!;
          if (parts.length && measure(tail + s, size) <= width) {
            lines.push(parts.join("").trimEnd());
            line = tail + s;
            return;
          }
        }
        lines.push(line.trimEnd());
        line = "";
      }
      line += line ? s : s.trimStart();
    }
    for (const token of tokens) {
      if (measure(token, size) > width)
        for (const p of graphemes.segment(token)) add(p.segment);
      else add(token);
    }
    if (line) lines.push(line.trimEnd());
    return lines;
  }
  for (let size = max; ; size = Math.max(min, size - 2)) {
    const lines = wrap(size),
      leading = Math.ceil(size * 1.24);
    if (lines.length * leading <= height)
      return { lines, size, leading, shortened: false };
    if (size === min) {
      const keep = lines.slice(0, Math.max(1, Math.floor(height / leading)));
      const tail = Array.from(graphemes.segment(keep.pop()!), (p) => p.segment);
      while (tail.length && measure(tail.join("") + "…", size) > width)
        tail.pop();
      keep.push(tail.join("").trimEnd() + "…");
      return { lines: keep, size, leading, shortened: true };
    }
  }
}
