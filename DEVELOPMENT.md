# Developing and hosting OpenStream

## 0.9.1 checks

Run `npm test` for the existing suite plus session tests. The new browser checks use local fake video and simulate route denial, a cancelled picker, an invalid file, temporary interruption, failed peer, capture ending, manual exit and a second Pair. The route unit check uses synthetic candidate statistics. A real TURN relay is still unverified.

Session events use page-relative times. The viewer’s replyReadyToFrameMs includes manual reply transfer time. It cannot measure screen latency. The most recent 100 stage changes are retained alongside the full live sample list. Never export raw network records, identifiers, URLs or file content.

## Reproducing the 0.8 checks

Install Playwright Firefox and Chromium. Run `node pattern.test.js` for the Firefox preview and `BROWSER=firefox node cadence.test.js` for the isolated canvas comparison. Set OLD_CLIENT to an extracted 0.7 public/client.js path to repeat the original preview test. Run `DURATION=68000 node stream08.test.js` to check a longer Chromium session and JSON export. Run `node gpu.test.js` to inspect GPU negotiation and recorded fallback diagnostics. These environment variable examples use Linux shell syntax.

## Build and test

Use Node 24.

```
npm ci
npm run build
npx playwright install chromium
npm test
npm run resize
npm run watchtest
npm run codectest
```

| Command | Checks |
|---|---|
| `npm run codectest` | Negotiated codec, readouts and WebRTC statistics on a generated pattern |
| `npm run gputest` | Experimental WebGPU backend or its fallback |
| `node scale.test.js` | Upscaling error on clean patterns |
| `node color.test.js` | Upscaling error on a compressed clip (needs FFmpeg) |
| `SYNC_ONLY=1 DELAY_MS=180 npm run watchtest` | Sync delay compensation (Linux or CI) |
| `python experiment.py --help` | Codec and preset comparison (needs FFmpeg) |

Run `npm start` from the project root. Tests use fake devices and camera permission in isolated browser contexts for loopback ICE. The app itself requests screen capture only. Push the extracted contents, including .github, to a repository root for CI. GitHub Pages alone cannot run the signaling server.

### Filter timing

On Linux run `TIMING=1 node bench.js`, adding `FILTER=Detail` for Detail. `TIMING=gpu FILTER=Edge node bench.js` uses GPU timers where the adapter supports them. To repeat the v0.1 comparison in PowerShell:

```powershell
$env:TIMING='1'
node bench.js fixtures/v01.js renderer.js renderer.js fixtures/v01.js
```

## Hosting

The room server listens on loopback. For a private network trial:

1. Put an access-controlled HTTPS reverse proxy in front of port 4780, with WebSocket upgrades at /room. Keep the Node port private.
2. Set the environment and restart after any change.

| Variable | Value |
|---|---|
| `ORIGIN` | Exact external HTTPS origin, no trailing slash |
| `ICE_SERVERS` | JSON array of RTCIceServer objects, with short-lived TURN credentials |
| `LIVEKIT_URL` | wss address, Relay only |
| `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Relay only, never in source control |

Direct peers may see each other's IP. Relay operators can access media. Before public use add user authentication, quotas, abuse controls, token revocation and production monitoring. No public deployment is included.

## How it behaves

- **Upload.** Every direct viewer needs another upload. The room server permits three. Relay uses LiveKit if configured and otherwise falls back to direct. There is no automatic migration.
- **Capture.** Direct and Pair request a native encoder size limit, check whether the browser kept it, and fall back to proportional scaling. Source changes trigger recalculation. Only the Relay selection keeps a canvas fallback for oversized input, including when it falls back to direct. That costs power and may slow in a background tab.
- **Content hints.** Slides requests text treatment, HD requests detail and the others request motion.
- **Audio.** The app requests two channels, 48 kHz, window-specific audio and no voice cleanup.
- **Codec probes.** Auto queries host encoding and guest decoding at the selected budget, limited to 350 ms per side. It needs supported, smooth and power efficient from both. This is a browser estimate for a codec family, not proof of hardware acceleration. Relay uses LiveKit's codec selection.
- **Codec timings.** The host shows mean encode time and the viewer mean decode time over the latest sample. They exclude network travel, buffering, capture and display. Several outgoing streams show separate values.
- **Buffer readout.** The codec line shows recent video buffer residence, plus codec implementation and sender limitation when exposed.
- **Viewer Auto.** Output is capped at the physical display area up to 1080p. Repeated missed presentations move Detail, Clean or Edge to Fast, then a 720p ceiling, then Native. Each 300 smooth frames allow one step up.
- **Filters.** Fast is one WebGL2 pass with adjusted interpolation weights and one filtered lookup. Detail checks four neighbors at source resolution, sharpens less in low contrast, clamps to the local range, then enlarges with Fast. Edge is one pass with a contrast threshold and bounded correction. All run on video frame callbacks and skip hidden tabs. The active filter shown can differ from the requested one.
- **Sync.** The host sends timing on changes and every two seconds. The guest corrects drift with small speed changes or seeks, and the next host update can override a local pause. Transit time is estimated at connection, after 750 ms and every 30 seconds, and applied only while the host is playing.

## Priorities

1. **Field test between two homes.** Every result so far is local and synthetic. Record connection success, received size, FPS, drops, payload and CPU/GPU use for the same 60-second text, motion and gameplay clips on a desktop and a laptop, comparing native, 720p, 1080p and Auto. Film a source timer and the viewer together for median and p95 delay. Aim for under 250 ms on a good network.
2. **TURN.** Pairing fails outright where direct connections are blocked. Test TURN and LiveKit over separate networks with one, three and ten viewers.
3. **Retest two presets in the browser.** Slides at 24 fps, and HD with grainy sources on VP8. RESULTS.md explains why.
4. **Filters on compressed video.** Extend color.test.js to several real clips before promoting any filter.
5. Automatic migration, microphone and voice chat.
6. A signed Windows shell, persistent channels, accounts, friends, chat and optional Discord invites.

### Research, only if the above is solid

- AMD FSR 1 style edge handling as an optional mode.
- WebGPU neural reconstruction against the current shader at matched bitrates, checking small text, flicker, frame time and laptop power.
- Optical-flow motion smoothing on the viewer. It must wait for the next real frame, about 33 ms at 30 fps. Skip cuts, static screens and low-confidence motion around text. Never report synthetic frames as RTC FPS.
- DLSS Super Resolution is not a fit. It expects game-engine buffers a generic viewer does not have.

References: [FSR](https://gpuopen.com/fidelityfx-superresolution/), [DLSS guide](https://github.com/NVIDIA-RTX/Streamline/blob/main/docs/ProgrammingGuideDLSS.md), [Optical Flow SDK](https://developer.nvidia.com/optical-flow-sdk)

## Release history

- **0.9.1** End reports, retry, audio guidance, selected transport and offline diagnostic comparison.
- **0.8** Firefox demo cadence fix, opt-in sender enhancement, full live session stats and WebGPU diagnostics.
- **0.7** Ultra Saver and Text presets, Clean filtering, budget preview, local diagnostics and extended benchmarks.
- **0.6** Native sender size limits, stereo Opus at higher budgets, matching audio and video buffer targets, H.265 where advertised, Edge filter, experimental WebGPU Fast.
- **0.5** Detail filter.
- **0.4** Codec selection and codec readouts.
- **0.3.1** Network delay compensation for Sync.
- **0.3** Pair and Sync.
- **0.2** Initial JavaScript for direct viewers cut from 651,858 to 9,388 uncompressed bytes by loading Relay on demand. New Fast filter stays within the input range: levels 64 and 192 previously became 53 and 203. Median forced-1080p draws were 88.7 and 49.0 ms in v0.1 and 33.9 and 20.2 ms in v0.2, on software rendering. It can make diagonals look more stair-stepped. Auto stopped counting sparse desktop updates as drops, and leaving a room clears its old invite and statistics.
