import sharp from "sharp";

export function luminance(rgb: number[]) {
  return rgb.reduce((y, v, i) => {
    const s = v / 255;
    return (
      y +
      [0.2126, 0.7152, 0.0722][i] *
        (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4)
    );
  }, 0);
}
export function contrast(a: number[], b: number[]) {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
export async function analyze(image: Buffer) {
  const pixels = await sharp(image)
    .resize(96, 60, { fit: "fill" })
    .removeAlpha()
    .toColourspace("srgb")
    .raw()
    .toBuffer();
  const bins = new Map<number, { count: number; rgb: number[] }>();
  let sum = 0,
    changed = 0;
  const first = pixels.subarray(0, 3);
  for (let i = 0; i < pixels.length; i += 3) {
    const rgb = [...pixels.subarray(i, i + 3)];
    const key = rgb.reduce((v, c) => v * 16 + (c >> 4), 0);
    const bin = bins.get(key) ?? { count: 0, rgb: [0, 0, 0] };
    bin.count++;
    rgb.forEach((c, j) => (bin.rgb[j] += c));
    bins.set(key, bin);
    sum += luminance(rgb);
    if (rgb.some((c, j) => Math.abs(c - first[j]) > 12)) changed++;
  }
  const dark = sum / (pixels.length / 3) < 0.34;
  const ink = dark ? [252, 252, 255] : [20, 20, 25];
  const bg = dark ? [16, 16, 20] : [247, 247, 244];
  let color = dark ? [121, 181, 255] : [48, 95, 175],
    best = 0;
  for (const { count, rgb } of bins.values()) {
    const candidate = rgb.map((v) => Math.round(v / count));
    const saturation = Math.max(...candidate) - Math.min(...candidate);
    if (saturation < 30 || count < 4) continue;
    const score =
      Math.sqrt(count) * saturation * Math.min(contrast(candidate, bg), 4);
    if (score <= best) continue;
    best = score;
    color = candidate;
    // The film draws text over a gradient with at most 33% accent.
    while (
      contrast(
        ink,
        bg.map((b, i) => b * 0.67 + color[i] * 0.33),
      ) < 4.5
    )
      color = color.map((c, i) => Math.round((c + bg[i]) / 2));
  }
  return { pixels, dark, color, blank: changed < 5 };
}
export function duplicate(a: Buffer, b: Buffer) {
  let total = 0,
    significant = 0;
  for (let i = 0; i < a.length; i++) {
    const d = Math.abs(a[i] - b[i]);
    total += d;
    if (d > 24) significant++;
  }
  return total / a.length < 1.6 && significant / a.length < 0.012;
}
