# BeatFlow

A three-lane rhythm game for your own local music. The original 32-second Neon Drift demo is included. Core play is offline. Optional English word scanning downloads a runtime and model.

## Play

For a portable file run `python3 bundle.py` and open BeatFlow.html in a modern browser. This standalone edition embeds the artwork, demo, and worker. It cannot install a service worker. Some Android file viewers disable JavaScript, file selection, or storage. Use a stable HTTPS deployment for persistent use.

For development serve this directory with `python3 -m http.server 8000` and visit http://localhost:8000. For phone installation serve the project at a stable HTTPS URL and use Chrome's Add to Home screen option. Stay online for the first full load. Increment cacheName in sw.js when deploying updates. This repository alone does not publish a site.

Press Play, then tap at the horizontal line. Hold long notes and swipe upward on arrows. Early releases earn partial credit. A wrong tap or miss ends a ranked run. Each clear loops faster up to 1.5x. Three stars for clearing the original, then a crown per Encore through three. Keyboard D/F/J also works. A perfect round is 1,000,000 points.

## Local library

Import supported audio in Library. Titles come from filenames (Artist - Title.mp3). The optional Spotify YourLibrary.json checklist matches normalized titles only and does not import audio. SHA-256 identifiers include full decoded channel data at the app's 44.1 kHz sample rate. Identical decoded copies are skipped. Different encodings may remain if samples differ. Only the first five minutes are charted and played. Very large files can exceed phone memory because the entire file is decoded.

Songs, charts and records live in this browser's IndexedDB under the current origin. Keep original audio and export scores in Settings before changing browser, URL or device. Restore merges best records, then reimport the same audio to reconnect them. Do not put your music, account export or backups in this repo.

## Test

Run `python3 bundle.py && node tests/smoke.mjs` from the repository root with Node 24 and FFmpeg installed. The smoke test uses the demo's decoded samples with mock browser, touch, clock, storage and canvas APIs. It does not measure device latency or verify real browser rendering.

## Word sync

Open Word sync on Home to scan English vocals or import Enhanced LRC or JSON (an array of word start times in seconds, or words with numeric start fields). The optional scan downloads Transformers.js from jsDelivr and Whisper Tiny English from Hugging Face. It uses local WebAssembly, has no upload step and can mistake instruments for words or skip singing. Keep the original timing file. Timings are stored locally per song, outside the scores backup. Vocals uses a single tap per timestamp for all difficulties, merging fragments under 95 ms. Select Use vocal estimates instead to clear that song's custom timing. Unscanned songs use sparse acoustic estimates. Full retains denser percussion.

Run node tests/words.mjs to check imported start times and sparse melodic taps over fast percussion.

## Vocal and beat layers

Adaptive uses saved word timings plus prominent drum hits in gaps. Without timings, it estimates the melody. Main beats targets strong percussion alone. Vocals keeps saved timing taps alone, or estimated melodic attacks when timings are absent. Open the focus menu to keep the beginning of an individual song free of tiles. This setting leaves playback unchanged. Use node tests/layers.mjs to check faint intro suppression and combined charts.
