import type { Evidence } from "../shared/types";
import type { Manifest } from "../analyzer/capture";
export function captionFor(copy: Evidence[], m: Manifest) {
  return (
    copy
      .map((e) =>
        /[.!?。！？]$/.test(e.quote)
          ? e.quote
          : e.quote + (/\p{Script=Han}/u.test(e.quote) ? "。" : "."),
      )
      .join(" ") +
    "\n\n" +
    (m.url || "https://" + m.domain + "/")
  );
}
