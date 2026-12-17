# Notes

## Local milestone

From this directory use Node 22.22 or newer with FFmpeg (libx264 and AAC) and ffprobe on PATH. Run `npm ci`, `npx playwright install chromium`, `npm run build`, then `npm start`. Visit http://127.0.0.1:4173, enter a public site, click Generate video and leave the worker running. Open the resulting hash URL to return to a job. Each folder under out/<job id> contains the three outputs.

## Decisions

SQLite records queued jobs and a single child process handles one site at a time to bound CPU usage. Playwright reads visible headings and page copy, captures corresponding scroll positions and samples the first screenshot for color and brightness. The timeline chooses a supplied track using brightness and shot count, rounds cuts to its nominal BPM and draws each frame at a known timestamp in Canvas. FFmpeg receives JPEGs through stdin. The poster is a lossless export from the first product shot. No paid API calls or external video generator were used.

## Checks and changes

With the server running and Chrome installed, run `npm test -- https://react.dev` or `npm test -- https://vuejs.org`. Pass a quoted hash including the job ID instead of a URL to retest an existing result. The browser test clicks each download, compares bytes with the worker output, checks the PNG and caption, and plays the MP4. The worker also checks streams with ffprobe.

Initial runs from form submission to preview took 64.45 s for Vue and 86.74 s for React on this machine, including queue time. Inspecting the actual stills and captions revealed that Vue repeated its title and React promoted a code filename. I added punctuation-insensitive brand matching, favored an introductory paragraph when metadata repeats the title, and filtered filenames and sponsor headings. A repeated brand heading can now give way to product copy.

Vue's grouped action links also appeared as a single run-on sentence in an intermediate render. Excluding linked paragraphs fixed that in the next six-frame contact sheet. The selected Vue and React runs took 58.17 and 107.06 seconds respectively, including queue time. Both played in Chrome with matching downloads. FFprobe reported 720 H.264 frames in 24 seconds at 1920×1080 plus AAC, and 1920×1080 posters. FFmpeg measured mean audio levels of -14.0 and -12.9 dB respectively. Local work so far took approximately 15 minutes including initial planning.

## Limitations

This iteration is local only by request. Remote deployment and final submission including complete session exports remain pending. Keep the server on loopback. URL checks alone do not isolate browser egress or protect against DNS rebinding. Jobs are retained on disk until manually removed. Before public use add network isolation, request limits, access controls and retention policies.

The editorial logic uses page text and geometry without a model. Sparse pages can repeat screenshots, dynamic content can change between captures, and cookie walls, login requirements or slow sites can prevent useful results. The music grid assumes the downbeat starts at zero.
