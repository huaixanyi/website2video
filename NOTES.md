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

## Limitations

This iteration is local only by request. Remote deployment and final submission including complete session exports remain pending. Keep the server on loopback. URL checks alone do not isolate browser egress or protect against DNS rebinding. Jobs are retained on disk until manually removed. Before public use add network isolation, request limits, access controls and retention policies.

The editorial logic uses page text and geometry without a model. Sparse pages can repeat screenshots, dynamic content can change between captures, and cookie walls, login requirements or slow sites can prevent useful results. The music grid assumes the downbeat starts at zero.
