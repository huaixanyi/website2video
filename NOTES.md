# Notes

## Local milestone

From this directory use Node 22.22 or newer with FFmpeg (libx264 and AAC) and ffprobe on PATH. Run `npm ci`, `npx playwright install chromium`, `npm run build`, then `npm start`. Visit http://127.0.0.1:4173, enter a public site, click Generate video and leave the worker running. Open the resulting hash URL to return to a job. Each folder under out/<job id> contains the three outputs.

## Decisions

SQLite records queued jobs and a single child process handles one site at a time to bound CPU usage. Playwright reads visible headings and page copy, captures corresponding scroll positions and samples the first screenshot for color and brightness. The timeline chooses a supplied track using brightness and shot count, rounds cuts to its nominal BPM and draws each frame at a known timestamp in Canvas. FFmpeg receives JPEGs through stdin. The poster is a lossless export from the first product shot. No paid API calls or external video generator were used.

## Checks and changes

With the server running and Chrome installed, run `npm test -- https://react.dev` or `npm test -- https://vuejs.org`. Pass a quoted hash including the job ID instead of a URL to retest an existing result. The browser test clicks each download, compares bytes with the worker output, checks the PNG and caption, and plays the MP4. The worker also checks streams with ffprobe.

Initial runs from form submission to preview took 64.45 s for Vue and 86.74 s for React on this machine, including queue time. Inspecting the actual stills and captions revealed that Vue repeated its title and React promoted a code filename. I added punctuation-insensitive brand matching, favored an introductory paragraph when metadata repeats the title, and filtered filenames and sponsor headings. A repeated brand heading can now give way to product copy.

Vue's grouped action links also appeared as a single run-on sentence in an intermediate render. Excluding linked paragraphs fixed that in the next six-frame contact sheet. The selected Vue and React runs took 58.17 and 107.06 seconds respectively, including queue time. Both played in Chrome with matching downloads. FFprobe reported 720 H.264 frames in 24 seconds at 1920×1080 plus AAC, and 1920×1080 posters. FFmpeg measured mean audio levels of -14.0 and -12.9 dB respectively. Local work so far took approximately 15 minutes including initial planning.

## T02 capture checks

Run `npm run test:capture` for five offline Chromium and pixel tests. I inspected light, dark, Chinese, single-screen and long-page fixtures as well as Vue, Python and React captures. A partial Python masthead and a floating donation banner prompted first-viewport alignment and selective suppression of small non-modal banners. A second test protects distinct crops without image labels. Repeated frames are no longer added just to meet a minimum shot count.

Network errors initially affected Vue and React. Vue later yielded two usable frames, though sponsor graphics remain visible below the features. Chrome replay and three byte-matched downloads passed for python.org (60.68 s) and react.dev (52.47 s) after retry. Timings are per successful job. Crop classification, access detection and near-duplicate comparisons are heuristic. IDs depend on source text and DOM media order. Captures consume additional local disk space. T03 still needs to select product-relevant regions from the manifest.

## T03 story checks

The worker now saves a validated storyboard before encoding. The director works without model calls. It allocates whole beats according to text length and drops lower-ranked shots if complete quotes would exceed the reading budget. The poster comes from the midpoint of the first product shot. All six director tests and five capture tests passed. A Chinese shop fixture exercises product-first framing and a source-backed purchase action. Live commerce pages had inconsistent coverage, including a maintenance page and a region overlay.

Chrome submission through preview took 40.26 s for React and 37.56 s for National Geographic on the selected successful runs. React initially timed out or disconnected. Both passed playback and three download comparisons. FFprobe found 720 frames of 1080p H.264 and 24 s of AAC in each, with 1080p PNGs. I inspected contact sheets and measured mean audio levels of -12.9 and -14.0 dB respectively.

| Shot | React, developer tool, 120 BPM | National Geographic, editorial, 96 BPM |
|---|---|---|
| 1 | Establish the library name in its light palette. | Introduce the publication against its dark background. |
| 2 | Show the homepage definition to explain which interfaces it supports. | Match the lead shark photograph with the tagging story. Sorting links by visible area replaced an unrelated sidebar headline. |
| 3 | Widen the component example to show how interfaces are assembled. | Highlight the longevity article in type because the card images did not load. |
| 4 | Pair markup and code with the rendered example. | Use the hammerhead headline as a short second reading choice. Skip a repeated shark title. |
| 5 | Show the interaction example as the outcome of the preceding steps. | Close on the domain because there was no suitable action. |
| 6 | Close on the domain for the same reason. | End after five shots. |

The language rule primarily distinguishes Chinese and English. Headline ranking by visible area cannot guarantee image relevance. The editorial fallback avoids enlarging later empty cards, but missing thumbnails may still be visible within a full-page shot. Fine-grained visual direction remains T05 work.

## T04 optional vision checks

The initial no-API milestone above predates five real Gemini 2.5 Flash vision requests. The gateway reported 24,105 input and 740 output tokens in total, without CNY charges or a verified tariff. Monetary cost is unknown. Tests used the explicitly authorized plaintext gateway. Do not include credentials in shared exports.

I compared the same saved React and National Geographic frames through the rule and vision paths. The first model pass chose long React descriptions and generic section labels for the magazine. I narrowed the options to concise excerpts and specific article headlines where available. On the second pass both complete storyboards matched the rule output, including factual evidence and image assignments. React took 13.31 ms for rules vs 3,144 ms including vision, National Geographic 1.65 ms vs 2,760 ms. These two examples did not justify enabling external calls by default.

A separate React run in on mode selected the validated model plan, took 3.317 s for planning and 41.485 s from browser submission to results. Playback and all three file comparisons passed. Six offline vision tests cover selection, disabled and missing credentials, malformed evidence, timeouts, retry behavior and budget fallback.

## T05 motion, music and delivery

The camera now follows a captured region when available. A sparse Chinese fixture exposed a blank crop, so the renderer checks the crop before zooming. Long domains stay on one line when possible. Text is measured with the selected font and segmented by words and graphemes. The fallback ellipsis only affects the rendered line. The first title is fully visible at frame zero. Overlapping crossfades became short wipes centered on the beat. Cover ranking excludes captures flagged for broken images and favors a product region or hero. The camera holds around the midpoint. If all visuals are flagged, the cover uses a stable brand frame.

An initial output was full-range yuvj420p. The encoder now explicitly converts to limited-range BT.709 yuv420p. Before a job becomes ready, the worker checks UTF-8 text against planned copy, decodes the PNG, probes the streams, decodes every video frame and checks audio levels and fade. It rejects missing files and uniform frames.

| Sample | BPM | First strong beat after pickup | Max cut error in frames | Mean / peak / final 100 ms RMS in dBFS |
|---|---:|---:|---:|---|
| National Geographic, saved capture | 96 | 2.500 s | 0.50 | -22.1 / -3.9 / -57.9 |
| React, live generation in 36.53 s | 120 | 2.000 s | 0 | -20.4 / -3.6 / -84.4 |
| Chinese dark fixture, synthetic dashboard | 128 | 1.875 s | 0.25 | -20.5 / -3.8 / -47.8 |

I inspected the opening, each cut at offsets -4, -1, 0, +4 and +23, the selected poster and frame 719. Text is partially masked during the intended reveals. There were no uniform frames or unintended overlaps in settled shots. Each video decoded to 720 frames. Chrome reached 24 seconds and registered audio in all 24 one-second windows. It reported 2 to 3 dropped frames for React, including 2 in a separate run, and none on the other two samples. Audio was downmixed to 16 kHz mono for measurements. Each half-second window correlated at least 0.988 with the source after applying the planned fade. No measured clipping or silent interval was found. The audio tool omitted the listening output, so subjective listening remains unconfirmed.

## Reduced T06/T07 and T08 local checks

Kept the single worker and existing progress UI. A file URL and a loopback address returned 400. Failed captures returned 404 for the unavailable video. The same form accepted another submission after an error. Chrome checked all downloads, caption preview and clipboard text with Windows line endings normalized. At 375 CSS pixels the result fit without horizontal scrolling.

In one warm queue batch, Nature failed behind an overlay after 16.27 s. The Metropolitan Museum of Art finished after 61.83 s and VLC after 128.65 s from batch start. Both files had 720 H.264 frames at 1080p and AAC audio. This tests recovery and queued completion, not cold startup or universal access. Blender, Smithsonian Magazine, W3C and Raspberry Pi restricted access. Other attempts also encountered network or address validation errors.

VLC initially featured a download platform as a standalone scene. The director now prefers visible action text to platform labels. The resulting editor link exposed a wide screenshot overlapping its title. I applied the same bounded wide crop to linked actions and added a regression assertion. The corrected render uses the existing capture under out/review-91771a8d-3ac8-4d0f-80ab-ad0ae4d18ed5, separate from the original browser job.

## Limitations

This iteration is local only by request. Remote deployment and final submission including complete session exports remain pending. Keep the server on loopback. URL checks alone do not isolate browser egress or protect against DNS rebinding. Jobs are retained on disk until manually removed. Before public use add network isolation, request limits, access controls and retention policies.

The default editorial logic uses page text and geometry without a model. Sparse pages may have very little visual variety, dynamic content can change between captures, and cookie walls, login requirements or slow sites can prevent useful results. The music grid is specific to the three supplied recordings.

## Short-page pacing

Node.js previously received one 19-second body shot. Six beat-aligned body shots now share that time, with a four-second cap. Visible DOM bounds provide detail crops and page labels supply kinetic type. No tab clicks are simulated. After reviewing clipped lines in the first render, I switched to scaling entire element crops. The second local run for https://nodejs.org/en (765158cb-c9a2-43ac-9e40-ca1688d87f7b) had eight shots including intro and outro, at most 3.5 seconds each. Reviewed all eight midpoint samples. FFprobe confirmed 720 consecutive timestamps at 30 fps. Chrome played through 24 seconds with audio and reported 9 dropped frames in isolation, 160 during concurrent tests. All 25 tests passed.

## Interactive capture and freeze checks

After static captures, Playwright tries up to six controls and keeps up to three distinct changed regions. ARIA tabs require a selected tab and a visible linked panel. Carousel next buttons use recognized carousel containers. A local fixture covers wraparound and unchanged panels. Unsupported controls fall back to static captures.

Node.js run 50b54d61-cdbc-49fe-881e-540c4e6d02ac displayed three different code panels from 9 to 18 seconds, confirmed on the encoded contact sheet. The longest near-static interval measured 79 frames. Delivery rejects more than 120 near-static frames using a downsampled grayscale comparison excluding the header and progress strip. A five-second cloned-frame sample was rejected. This heuristic may miss color-only changes or count unrelated motion. All 27 tests passed.

## Single-package layout

Run the existing npm commands from the repository root. apps/ holds the Web, API and Worker entry points. packages/ separates capture, intelligence, direction, rendering, encoding and shared contracts. Tests live in tests/ and local verification tools in scripts/. The SQLite path, port and output paths are unchanged.

The build and 27 tests passed. An initial render stalled during concurrent checks and Windows reported a memory allocation failure. Restarting recovered the interrupted job. A fresh serial Chrome run for https://nodejs.org/en (f4ad1553-1d50-4fb3-8b9d-0d17d45ed97b) reached preview in 40.952 seconds. Playback, caption, clipboard and three downloads passed. An older job also passed the browser checks.
