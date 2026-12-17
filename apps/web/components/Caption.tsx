import { useEffect, useState } from "react";
export function Caption({ url }: { url: string }) {
  const [copy, setCopy] = useState("");
  const [status, setStatus] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    fetch(url, { signal: abort.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        setCopy(await r.text());
      })
      .catch(() => {
        if (!abort.signal.aborted)
          setStatus("Preview unavailable. Download caption.txt above.");
      });
    return () => abort.abort();
  }, [url]);
  return (
    <section
      aria-label="Social caption"
      className="mt-6 rounded-xl bg-white p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-semibold tracking-tight">Social caption</h2>
        <button
          type="button"
          disabled={!copy}
          className="rounded-lg px-4 py-2 font-semibold bg-[#ff602e] disabled:opacity-50"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(copy);
              setStatus("Copied");
            } catch {
              setStatus("Select the text below and copy it manually.");
            }
          }}
        >
          Copy caption
        </button>
      </div>
      <span role="status" className="text-sm">
        {status}
      </span>
      <p className="mt-4 whitespace-pre-wrap wrap-anywhere leading-relaxed select-all">
        {copy}
      </p>
    </section>
  );
}
