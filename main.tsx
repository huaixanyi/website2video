import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import "./style.css";
import { prepare } from "./film";

function Caption({ url }: { url: string }) {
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

function App() {
  const [id, setId] = useState(location.hash.slice(1));
  const [job, setJob] = useState<any>();
  const [error, setError] = useState("");
  const [sending, send] = useState(false);
  useEffect(() => {
    if (!id) return;
    let disposed = false;
    async function poll() {
      try {
        const r = await fetch("/api/jobs/" + id);
        if (!r.ok) throw Error();
        const j = await r.json();
        if (disposed) return;
        setJob(j);
        if (j.state === "failed")
          setError(
            j.error || "Could not finish this site. Try another public page.",
          );
        else if (j.state !== "ready")
          setTimeout(() => !disposed && poll(), 900);
      } catch {
        if (!disposed) setError("Job unavailable. Check the local server.");
      }
    }
    poll();
    return () => {
      disposed = true;
    };
  }, [id]);
  const base = "/files/" + id + "/";
  const busy = sending || (!!id && !error && job?.state !== "ready");
  return (
    <main className="mx-auto max-w-5xl px-6 pb-16">
      <header className="flex justify-between items-center py-7 border-b border-black/15">
        <strong className="text-2xl tracking-tight">
          <span className="text-[#fa5226]">◩</span> Framecut
        </strong>
        <small>LOCAL STUDIO</small>
      </header>
      <section className="py-14">
        <small>01 / WEBSITE TO VIDEO</small>
        <h1 className="text-5xl sm:text-7xl tracking-[-.06em] font-semibold mt-5 mb-9">
          Your site, in motion.
        </h1>
        <form
          className="flex flex-wrap gap-2 bg-white rounded-xl p-2 shadow-sm"
          onSubmit={async (e) => {
            e.preventDefault();
            const raw = String(new FormData(e.currentTarget).get("url")).trim();
            send(true);
            setError("");
            try {
              const r = await fetch("/api/jobs", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                  url: /^https?:/i.test(raw) ? raw : "https://" + raw,
                }),
              });
              const j = await r.json();
              if (!r.ok) throw Error(j.error);
              setJob(null);
              location.hash = j.id;
              setId(j.id);
            } catch (e) {
              setError(String(e));
            } finally {
              send(false);
            }
          }}
        >
          <input
            className="p-4 flex-1 min-w-44"
            name="url"
            aria-label="Website URL"
            required
            placeholder="https://yourwebsite.com"
          />
          <button
            disabled={busy}
            className="bg-[#ff602e] rounded-lg px-7 py-4 font-semibold disabled:opacity-50"
          >
            {busy ? "Creating…" : "Generate video ↗"}
          </button>
        </form>
        <div className="mt-4 text-sm text-black/60">
          24 seconds · 1080p MP4 · Music, poster & social caption included
        </div>
      </section>
      {error ? (
        <p role="alert" className="rounded-xl bg-white p-5 text-red-800">
          {error} Edit the URL above and try again.
        </p>
      ) : job?.state === "ready" ? (
        <>
          <video
            className="w-full rounded-xl bg-black"
            controls
            poster={base + "poster.png"}
            src={base + "video.mp4"}
          />
          <div className="flex flex-wrap gap-3 mt-5">
            {["video.mp4", "poster.png", "caption.txt"].map((file) => (
              <a
                key={file}
                className="rounded-lg bg-black text-white py-3 px-5"
                href={base + file}
                download={file}
              >
                ↓ {file}
              </a>
            ))}
          </div>
          <Caption key={id} url={base + "caption.txt"} />
        </>
      ) : busy ? (
        <section aria-live="polite">
          <p>
            {job?.state === "rendering"
              ? "Rendering video"
              : job?.state === "reading"
                ? "Reading website"
                : "Queued"}{" "}
            · {job?.progress || 0}%
          </p>
          <motion.div
            className="bg-orange-600 mt-4 h-1"
            animate={{ width: (job?.progress || 1) + "%" }}
          />
        </section>
      ) : (
        <div
          className="flex h-44 overflow-hidden rounded-xl bg-[#171715] items-center justify-center gap-2"
          aria-hidden
        >
          {Array.from({ length: 66 }, (_, i) => (
            <i
              key={i}
              className="w-2 rounded-full"
              style={{
                height:
                  14 +
                  120 *
                    Math.pow(Math.sin(i * 0.133), 2) *
                    (0.55 + 0.45 * Math.cos(i * 0.35)),
                background: i < 33 ? "#ff602e" : "#f6f2e8",
              }}
            />
          ))}
        </div>
      )}
    </main>
  );
}
if (location.search === "?render") window.prepare = prepare;
else createRoot(document.getElementById("root")!).render(<App />);
