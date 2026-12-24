# OpenStream 0.9.1 · Watch together

Share a screen or a movie with a friend, directly between two PCs. No hosted OpenStream service is needed.

> **OpenStream Chat** in [`chat/`](chat/README.md) is a separate app with servers, channels, calls and screen sharing for a group of friends. This page covers the original OpenStream, which still works on its own.

## Which mode?

| You want to | Use | Video | With 48 kbps audio |
|---|---|---:|---:|
| Watch a file you both have | **Sync** | none sent | control messages only |
| Watch a show or movie | **Movie** (default) | 480p24, 600 kbps | 648 kbps |
| Save upload on movies | **Ultra Saver** | 480p24, 350 kbps | 398 kbps |
| Share moving text | **Text** | 720p24, 600 kbps | 648 kbps |
| Read text or moving subtitles | **HD** | 720p24, 1 Mbps | 1.048 Mbps |
| Present documents | **Slides** | 720p12, 650 kbps | 698 kbps |
| Watch fast action | **Motion** | 480p30, 1.2 Mbps | 1.248 Mbps |
| Cope with a slow link | **Saver** | 360p24, 350 kbps | 398 kbps |

If you both have the file, use Sync. Each PC plays its own copy at full quality, so there is no compression and almost no upload.

The rates are per viewer. They exclude headers, retransmissions and bursts, so leave spare upload.

## Start

Close the previous server before you start. Extract the complete archive into a new folder. Check for **OpenStream 0.9.1** in the header. Both people should use 0.9.1.

**Linux x86-64** — Open a terminal in the extracted OpenStream folder and run `bash Start.sh`. For a GitHub checkout or source ZIP, install Node.js 24 first. The standalone Linux archive includes Node.js 24.24.0 and its license in runtime/. Keep the terminal open. Press Ctrl+C after use.

**Windows x64** — Double-click **Start.cmd** and keep the server console open. It uses Node on PATH (24 recommended) or downloads a pinned, hash-checked portable runtime the first time.

For Firefox, open http://127.0.0.1:4780/ in Firefox after launching the server. If another browser opened automatically, close its tab. Keep sender and viewer visible in separate windows. Background tabs may slow the test pattern.

Use **Leave room** to end a session, then close the server console.

## Connect with a friend

You swap two small files over a private channel, such as a Discord DM. Keep the app open throughout.

1. **Host:** choose **Sync local movies**. To share a screen instead, pick a preset, choose **Pair · two PCs**, then **Share screen**. Share only the intended tab or window, and tick tab audio in the browser's picker for sound.
2. **Host:** click **Save invite** and send OpenStream-invite.json.
3. **Friend:** click **Open friend's invite**, select the file, click **Save reply** and send back OpenStream-reply.json.
4. **Host:** click **Open reply** and select it.
5. **Sync:** both click **Choose my movie** and pick the same browser-playable video. The host controls play, pause and seek.
   **Screen share:** the viewer clicks **Enable sound** if an audio track arrived.

Use a separate voice channel and headphones. System sound may include notifications or your voice call.

**Privacy.** The two files hold connection data, including possible IP addresses, never the movie. Send them only to someone you trust and make fresh ones each session. Pair and Sync contact Google's public STUN server. Do not forward the local server port to the internet or post room links publicly.

## If something is wrong

| Problem | Try |
|---|---|
| It never connects | Some networks block direct connections, and pairing has no TURN fallback. Try another network. For screen sharing, use a hosted room with TURN (see DEVELOPMENT.md). |
| Black picture | Protected players may block capture. Sync plays local files, not streaming subscriptions. |
| No sound | Share again and tick audio in the picker. Some browsers and surfaces give mono, a system mix or nothing. |
| Movie will not start | Press Play once on the receiving PC; the browser blocked autoplay. |
| Playback breaks up | Set Buffer to **Adaptive**, then try a smaller preset. |
| Stream freezes | Keep the sending window visible. |
| Text is blurry | Use **HD**. A 480p stream limits text sharpness however high the bitrate. |
| Sync drifts or shows different scenes | Check that both files are the same edit. Equal length is not proof. |
| Laptop runs hot | Use **Native** playback and **Auto · low power**. |

## Settings

Start with **Auto · low power**, **Native** playback and **Adaptive** buffering.

### Testing the new presets

Ultra Saver prefers AV1 in Direct and Pair. Check the codec line on the viewer because browsers can fall back. If the sender runs hot, switch the codec back to Auto before sharing or use Saver. Relay manages its own codec. The budget shown before sharing assumes the requested audio is captured.

Text keeps 720p at up to 24 fps for scrolling windows. Compare with Slides for static content. Preset selection is manual.

### Smoothness
**Allow lower resolution for motion** is off by default, which favors a sharp picture. Turn it on to let Movie and Motion protect frame rate and Saver balance the two. Slides, Text and HD always favor resolution. These are requests to the browser, not guarantees.

### Sound
48 kbps saves data. For music try 64 or 96 kbps, which adds 16 or 48 kbps to the table above. Direct and Pair request stereo at those higher rates when the browser supports it.

### Buffer
40 ms and 100 ms request shorter or steadier delay where supported. The actual delay can differ. Adaptive leaves it to the browser.

### Codec
Auto asks both browsers which codecs they can handle smoothly and efficiently, then picks the first match in the receiver's order. If nothing matches, the browser decides as usual. **Browser default** skips the check. **Prefer** H.264, H.265, VP8, VP9 or AV1 tries that one first and keeps the others available. H.265 appears only when the sending browser supports it. Restart the share after changing this.

If upload is your limit, try **Prefer AV1** and compare smoothness on both PCs. It can cost more power.

### Viewer enhancement
These options affect only the viewing PC, and only live video.

- **Native** runs no filter and avoids custom shader work. Keep it unless you see a clear gain.
- **Clean** gently smooths low contrast variations and sharpens stronger edges. Select Clean, then choose 1080p for a fixed output or Auto to allow fallback.
- **Fast** is light, sharper scaling.
- **Edge** targets subtitles and outlines.
- **Detail** sharpens the most and costs the most.
- **WebGPU Fast** is experimental and falls back to WebGL.

All of them can sharpen compression noise too. Clean scored slightly above linear on four synthetic compressed samples. Real movie results may differ. Use **Compare halves** on your own video; plain scaling is on the left.

**Auto** skips filtering below about 5% enlargement and steps down if your PC misses frames. Fixed 720p and 1080p do not step down. No setting can restore detail the stream has already lost.

## Ending a session in 0.9.1

After **Leave room**, a stopped screen share or a failed attempt, look for the session report. **Save session stats** works even when no video arrived. **Start again** clears the report and returns to setup with the host's stream settings. **Discard report** returns to setup without restoring them. Pair and Sync need new files each time. A brief interruption allows up to 15 seconds for WebRTC to recover unless it signals failure sooner.

If a tab has no audio track, share it again with audio enabled. If a track arrived but playback is muted, choose **Enable sound**. An audio track can still carry silence.

Where the browser exposes the selected connection, **Media path** shows direct or relayed transport. LiveKit is labeled separately. TURN for Pair is still unavailable.

### Test pattern and preview

The test pattern now captures changes on each redraw, eliminating a second frame-rate limiter. This affects the demo only. Sender filters stay hidden until you check **Allow sender preview filters**. Leave this off to conserve power. The receiving PC controls its own enhancement.

## Reading the stats

Save on both machines while live or from the end screen. Reports stay in page memory until you start again, discard, reload or close the tab. Long sessions use more memory. Sync only reports connection information at the end.

Open **Compare saved stats** and select one or two reports from the same run. Versions 0.7, 0.8 and 0.9.1 are supported up to 32 MB each. Comparison runs locally. Frame rates exclude known hidden samples. Video dimensions describe transmitted or received frames. Dashes mean unavailable. Multiple outgoing streams share a combined rate and omit per-stream comparisons.

- Draw measures demo updates. Capture uses browser media-source statistics where available. Preview and Present measure video presentation callbacks while visible. These measure the video element, not physical display refresh.
- Encode and Decode use frame counter differences. The live line shows the first stream. The JSON includes all reported streams. Missing browser counters appear as a dash or are omitted.
- GPU timing samples WebGL draw work asynchronously about every twelfth draw when supported. This excludes video upload, browser composition and display. Native and WebGPU do not report a draw time. A WebGPU failure records the failing stage and falls back to WebGL where possible.
- A slow test pattern triggers a warning after three consecutive low samples. Static screen shares are excluded.


- **Codec line:** the codec in use, sent or received size, and average encode or decode time. A dash means no recent sample.
- **RTC FPS:** the highest reported stream frame rate.
- **Drops:** a running total for the session.
- **RTT:** network round trip, not screen-to-screen delay.
- **Audio repairs:** recent moments of missing sound that were covered up.

The preview may show the original capture size. Check the received size on the viewing PC.

### Comparing your two PCs

Run the same scene for a minute on each preset. Click **Save session stats** on each PC. The local JSON includes separate video and audio payload rates, reported video dimensions, frame timing and the display setting. Times are relative to page load. Sender rates sum across viewers. Files contain no invites, IP addresses or screen recordings. The app does not upload these logs. They cannot measure wall power or end-to-end latency.

## Try it on one PC

Choose **Direct · room link**, then **Run test stream**, and open the link in another window on the same PC. A 127.0.0.1 link does not work from another computer.

## More

- DEVELOPMENT.md: building, testing, hosting and roadmap
- RESULTS.md: measurements and their limits
