# OpenStream 0.9.1 · Local test build · December 23, 2026

On Linux, Chromium passed synthetic Pair runs across all seven presets, manual file exchange, Sync, resize and codec checks. With 180 ms simulated one-way delay, the local Sync test measured 4 ms median skew over five observations. The 68-second Direct VP8 test recorded 67 samples per side and finished with 854 × 480 video, zero reported drops and zero freezes. Firefox preview reached 24.12, 30.10 and 12.04 fps at the respective 24, 30 and 12 targets.

The recovery suite simulated no permitted ICE route, cancelled capture, an invalid file, missing audio, interrupted and failed connections, a browser stop, manual exit and a fresh second connection. It also checked local comparison and report export. Selected relay classification used mock statistics only.

Still to verify on physical devices are tab audio, Windows launch, actual cross-network performance and sustained hardware load. No TURN service was deployed or tested. Use Pair and Movie for the first one-minute trial and save both session reports.

# OpenStream 0.8 · December 23, 2026

## Firefox test pattern

Local Linux Firefox 162.0.1. One five-second foreground sender preview per preset, measured with video presentation callbacks. The comparison used the original 0.7 client bundle and the new 0.8 client. This measures the generated pattern before transmission.

| Target fps | 0.7 preview fps | 0.8 preview fps |
|---:|---:|---:|
| 24 | 13.22 | 24.12 |
| 30 | 17.76 | 29.50 |
| 12 | 7.18 | 12.00 |

The previous canvas timer and the capture rate limit interacted in Firefox. In a separate five-second comparison, the capped 24 fps canvas drew 121 frames and presented 64. Capturing on change drew 121 and presented 120. The new test pattern retains the draw timer and the RTP frame rate limit. Browser screen capture is unchanged. A hidden page can still be throttled.

## Live checks

A 68-second Chromium VP8 Direct test recorded 67 samples per side, including capture and encode on the sender and decode and presentation on the viewer. The viewer reported 854 × 480 and 23–25 fps with zero cumulative dropped frames in the last sample. WebGPU video import failed on the software adapter. The WebGL fallback stayed visible and the saved log recorded the import failure. Physical GPU timing, wattage, hardware acceleration and Windows launcher behavior were not measured.

Simulated capture, resize, all seven Pair presets and local Sync playback passed in Chromium. Firefox could not establish local ICE connectivity on this loopback-only test machine. No claim of Firefox end-to-end speed, hidden-tab speed or cross-home performance is made.

# OpenStream 0.7 · December 23, 2026

## Low upload trials

Local Chromium, simulated capture and generated content. Each rate is inbound media payload over 4.5 seconds. Network overhead is extra. No physical Windows hardware, real film, WAN or power measurements were available.

| Pair preset | Codec | Received size | Last fps | Video kbps | Audio kbps |
|---|---|---:|---:|---:|---:|
| Ultra Saver | AV1 | 640 × 480 | 20 | 317 | 48 |
| Text | VP8 | 1280 × 720 | 19 | 416 | 49 |

A repeat measured 305 + 48 kbps for Ultra Saver and 410 + 48 kbps for Text. See pair-v07.txt. The two trials used simulated camera input. In separate Direct trials with a moving test card and no audio, Ultra Saver delivered 854 × 480 at 24 fps and 189 kbps, Movie delivered 854 × 480 at 23.9 fps and 594 kbps, and Text delivered 1280 × 720 at 24 fps and 574 kbps. Zero additional dropped frames in those samples. See codec-v07.jsonl. Different codecs and targets prevent attributing the whole difference to AV1. These trials did not establish equal visual quality.

## Compressed color and noise

RGB PSNR in dB against a 720p reference after decoding 480p and rendering at 720p. Six frames per three-second synthetic clip. Higher is closer. See filter-v07.txt for all modes. The noise source is a moving gradient with synthetic noise and text.

| Clip | Target / container kbps | Linear | Edge | Clean |
|---|---:|---:|---:|---:|
| VP9 motion | 600 / 597 | 25.308 | 25.175 | 25.325 |
| AV1 motion | 350 / 347 | 25.334 | 25.203 | 25.351 |
| AV1 noise | 350 / 330 | 29.477 | 29.494 | 29.487 |
| VP9 noise | 350 / 321 | 29.925 | 29.928 | 29.926 |

Clean gained only 0.001 to 0.017 dB over Linear. Edge scored higher than Clean on both noise cases. These small differences may be imperceptible. Native remains the default. The linear test shader is a reference and may differ from browser scaling.

Reproduce with node color.test.js. Set KBPS=350 for low rate, CODEC=AV1 for AV1, SCENE=noise for the noisy gradient. Use CHOICES=preset PRESET=ultra node codec.test.js for Direct or NEW_ONLY=1 node watch.test.js for Pair.

## Historical measurements and supplied review

The following v0.6 review includes supplied offline experiments. The reviewed repeat is quality-review.csv, alongside quality-vbr.csv and quality-extended.csv. The original v0.6 quality.csv is retained. The revised experiment.py supports --out for separate runs. The offline minimum rate experiment does not change the live browser encoder. OpenStream requests a maximum bitrate and the browser controls actual delivery.

# OpenStream 0.6 · December 23, 2026

## Capture and media

These measurements used local Chromium sessions, generated input and software graphics. They do not measure Windows GPU wattage or real-world network latency.

- Native sender scaling of a deliberately oversized synthetic source delivered 853 × 480 from 1280 × 720 and 1920 × 1080, 270 × 480 from a portrait 720 × 1280 source, and 640 × 360 from a smaller source. These are settled measurements after resizing. Older proportional controls were tested with mocks. An instantaneous resize can still briefly exceed a preset.
- Initial motion-first trials produced 427 × 240 on the 854 × 480 Movie demo. Resolution protection remains on by default. The six final codec trials each delivered 854 × 480, with zero new drops during each 4.5-second sample. Raw measurements are in codec-v06.jsonl. The test host did not expose H.265.
- A paired H.264 trial requested 96 kbps stereo and verified stereo in the answer, incoming audio energy and 96 kbps measured audio payload. Both receivers accepted a 40 ms buffer target. The video buffer readout showed 22 ms in one sample. This does not establish stereo separation or overall delay.
- LiveKit automatic migration, hardware codec renegotiation and frame generation are outside this release. No internet service was deployed.

## Filter comparisons

| PSNR in dB | Linear | Fast | Detail | Edge |
|---|---:|---:|---:|---:|
| Moving type | 21.590 | 21.776 | 22.098 | 22.290 |
| Diagonal lines | 21.942 | 22.112 | 22.559 | 22.776 |
| Moving rings | 26.909 | 27.098 | 27.781 | 28.405 |
| Smooth gradient | 54.083 | 54.036 | 54.036 | 54.036 |
| VP9 color clip | 25.308 | 25.141 | 25.115 | 25.175 |

The last row uses six sampled frames of a three-second synthetic color test pattern with text. It was downscaled to 854 × 480 and encoded as VP9 4:2:0, with a 600 kbps target and 597 kbps measured container rate. The test draws each decoded frame through the actual shaders at 1280 × 720 and compares RGB error against the original. Linear is the test shader reference. Browser Native playback can use a different scaler. Higher PSNR indicates lower error. On this compressed clip, plain Linear scaling had the least error and every filter was slightly worse, unlike on the clean moving patterns. Viewers always see compressed video, so Native stays the default. A single clip cannot establish a winner for films.

WebGPU Fast is opt-in. The software adapter accepted initialization but failed external video texture import. The WebGL fallback, switching to Edge and returning to Native passed. No WebGPU throughput claim is made. For WebGL timing use TIMING=gpu FILTER=Edge node bench.js with a supported adapter. The asynchronous timer discards invalid measurements and excludes synchronized readbacks from the timed region. No timer extension was available here.

## Rate-control experiment

The 0.6 script changed several encoder settings and reported only that VP9 landed closer to its target rate. Mean VP9 container shortfall fell from 12.84% to 0.43% on motion and from 18.01% to 13.13% on text. Two results were left out:

- **Quality fell.** SSIM was lower in 31 of 32 cases, by 0.005 on average. In 17 of those the file was the same size or larger.
- **VP8 text moved further from its target,** from 8.02% short to 12.92% short.

**Cause.** The forced minimum rate (`-minrate`) switches libvpx to constant bitrate. Removing only that flag reproduced the v0.3 scores to within 0.0013 on every row (quality-vbr.csv). Row threading, tiles and screen tuning are not responsible.

Constant bitrate halved the average largest frame, from 19.9 to 9.4 kB, which suits a live stream. Live browser rate control can differ from either offline run. Do not read v0.3 against 0.6 as a codec improvement.

## Preset check

`python experiment.py --scenes motion text grain --codecs libvpx libvpx-vp9 libx264 libaom-av1 --seconds 10 --out quality-extended.csv`

SSIM at constant bitrate. Higher is closer to the original. Compare within a scene, not between scenes.

| Scene | Codec | 480p24 at 600 | 720p24 at 600 | 720p12 at 600 | 480p24 at 1000 | 720p24 at 1000 |
|---|---|---:|---:|---:|---:|---:|
| Text | VP8 | 0.897 | 0.984 | 0.983 | 0.899 | 0.990 |
| Text | VP9 | 0.897 | 0.988 | 0.982 | 0.898 | 0.991 |
| Text | H.264 | 0.899 | 0.994 | 0.991 | 0.901 | 0.997 |
| Text | AV1 | 0.900 | 0.997 | 0.992 | 0.901 | 0.999 |
| Motion | VP8 | 0.958 | 0.968* | 0.953 | 0.963 | 0.980 |
| Motion | VP9 | 0.949 | 0.946 | 0.941 | 0.957 | 0.962 |
| Motion | H.264 | 0.959 | 0.955 | 0.955 | 0.964 | 0.978 |
| Motion | AV1 | 0.958 | 0.966 | 0.947 | 0.962 | 0.974 |
| Grain | VP8 | 0.691 | 0.757* | 0.700* | 0.716 | 0.759* |
| Grain | VP9 | 0.691 | 0.681 | 0.674 | 0.714 | 0.708 |
| Grain | H.264 | 0.696 | 0.590* | 0.622* | 0.720 | 0.638* |
| Grain | AV1 | 0.710 | 0.704 | 0.679 | 0.727 | 0.721 |

An asterisk marks a stream that overshot its target by more than 5%, so its score is flattered.

- **Text needs pixels, not bitrate.** Uncompressed 480p scores only 0.901 here, and 600 kbps already reaches about 0.90. Going to 1000 kbps gains almost nothing. 720p at the same 600 kbps scores 0.98 or more.
- **Movie should stay at 480p.** On detailed, grainy video at 600 kbps, 480p beat 720p on VP9, H.264 and AV1. Text favors 720p and the motion pattern is split, so the easy patterns alone cannot settle this.
- **VP8 can overshoot badly.** At 720p on the grain scene it used 2256 kbps against a 600 kbps target. A live sender would have to drop frames or resolution instead. Watch for this with HD.
- **Slides may not need 12 fps.** On text, 720p24 at 600 kbps matched or beat 720p12 with all four codecs. The clip has moving text and repeated frames count against 12 fps, so test real slides, and power use, before changing it.
- **AV1 is worth trying when upload is the limit.** On the grain scene AV1 at 480p and 350 kbps scored 0.695, against 0.691 for VP8 at 600 kbps.

Limits: these are synthetic clips encoded offline. The grain scene is a fractal with added noise, a stress case and not real film. libx264 stands in for browser H.264 encoders, which differ. No preset default was changed. VMAF was not available in either FFmpeg build.

# Watch tests · v0.3

## Two local browser sessions

The invitation and reply file contents passed between isolated Chromium pages. The test replaced Google STUN with loopback ICE. The values below are individual 4.5-second inbound RTP payload measurements from the final pairing run. FPS is the last reported sample. Only Movie included audio. It used a simulated camera and Web Audio tone. Other rows used the moving test pattern, so they do not measure the same material.

| Preset | Received | FPS | Video kbps | Audio kbps |
|---|---|---:|---:|---:|
| Saver | 640 × 360 | 24 | 309 | — |
| Movie | 640 × 480 | 20 | 411 | 48 |
| Slides | 1280 × 720 | 12 | 510 | — |
| HD | 1280 × 720 | 24 | 825 | — |
| Motion | 854 × 480 | 30 | 934 | — |

Native made zero WebGL2 drawArrays calls in the viewer across these trials. Decoding, scaling and display still use power. The audio test checked nonzero received audio energy and the unmute control. Local Sync followed play, pause and seek, paused after the host left, and had zero WebRTC media senders. The test did not measure lip sync or playback skew over the internet.

## Encoding matrix

The original matrix is preserved in quality-v03.csv. The current script writes a separate quality.csv at constant bitrate, so its scores are lower than the ones quoted below. See Rate-control experiment. Each scene is a four-second synthetic 1280 × 720 clip at 24 fps. For each codec, eight settings were compared with the reference using FFmpeg SSIM after bilinear resizing to 720p and frame repetition where needed. Higher SSIM indicates closer structural similarity. Container bitrate includes WebM overhead. Actual achieved rates vary. These are offline experiments, separate from browser codec negotiation.

At a 600 kbps target, the VP8 text scene scored 0.899 at 480p24 and 0.987 at 720p24. Even 720p12 scored 0.981. For motion the same three settings scored 0.960, 0.973 and 0.956. Use Slides for slow content and HD for moving subtitles if bandwidth permits. At 350 kbps the motion clip had almost identical VP8 scores at 360p and 480p. Saver prioritizes fewer pixels. Real movies may compress very differently. No codec was forced based on these short tests.

The GPU wattage, physical Windows capture, TURN, LiveKit, NAT traversal between homes, long sessions, packet loss and real movie quality still need field testing. No AI or synthetic frames are used.

## 0.3.1 · Local movie timing

Two isolated Chromium sessions played the same six-second fixture. The test delayed playback-channel sends equally in each direction. At 180 ms one way the median guest lag fell from 182 ms in 0.3 to 3 ms in 0.3.1. In separate 0.3.1 trials with 100 and 300 ms injected delay, the medians were 3 and 4 ms. All four new-version trials (including no injected delay) passed playback, pause, seek and zero-media-sender checks. The 180 ms delay test now runs in CI with an 80 ms tolerance. These are short local simulations. No cross-household or long-session measurement was made.

## 0.4 · WebRTC encoding and decoding

The same Movie preset and moving canvas pattern were sent between two local Chromium pages at a 600 kbps video limit. Sampling started after 1.7 seconds of warmup and lasted 4.5 seconds per choice. All six runs received 854 × 480 and reported zero additional dropped frames over their sample. The browser reported no jointly power-efficient family on this host. Auto retained VP8.

| Preference | Negotiated | Video kbps | Decoded fps | Encode ms/frame | Decode ms/frame |
|---|---|---:|---:|---:|---:|
| Browser | VP8 | 590 | 23.7 | 9.59 | 2.03 |
| H.264 | H.264 | 189 | 23.8 | 3.94 | 1.19 |
| VP9 | VP9 | 331 | 23.0 | 8.25 | 2.44 |
| AV1 | AV1 | 193 | 23.5 | 4.18 | 2.19 |
| VP8 | VP8 | 596 | 22.9 | 9.41 | 2.36 |
| Auto | VP8 | 551 | 23.7 | 8.88 | 2.12 |

See codec-results.jsonl for individual samples. Treat these as functional comparisons on synthetic content. They were not matched for visual quality or system load. In a separate 0.3.1 baseline, VP8 measured 3.56 ms encode and 2.06 ms decode, illustrating the variation. No percentage speedup or real film bandwidth savings can be inferred.

A separate automated run simulated both browsers reporting VP9 as the only power-efficient format and verified actual VP9 media negotiation. Unit cases cover incompatible power reports, unavailable estimates, timeout fallback and preservation of alternate formats. Browser-reported power efficiency was simulated only in the dedicated policy test. Physical GPU offload and energy use remain unmeasured.

## Buffered film encoding, not built

Encoding a film a few seconds ahead was tried in Chromium 161 as a way to look better at the same upload. It did not. Film-like scene, 720p24 with a 600 kbps target, one run each, scored with SSIM:

| Encoder | Actual kbps | Score |
|---|---:|---:|
| Live connection, AV1 | 598 | 0.886 |
| MediaRecorder, AV1 | 729 | 0.893 |
| WebCodecs, AV1, quality mode | 733 | 0.887 |
| WebCodecs, VP9, quality mode | 738 | 0.883 |

All three used more data than asked for. Slower presets outside the browser were not tried here. Watch Together sends the original file instead.

## Crisp filter

Crisp enlarges with a bicubic curve held within the four nearest pixels, then applies contrast-aware sharpening at the output size. node scale.test.js, peak signal-to-noise ratio in dB and the largest overshoot in brightness levels:

| Scene | Linear | Detail | Crisp | Crisp overshoot |
|---|---:|---:|---:|---:|
| Moving type | 21.590 | 22.098 | 22.878 | 5 |
| Diagonal lines | 21.942 | 22.559 | 23.193 | 5 |
| Moving rings | 26.909 | 27.781 | 28.934 | 5 |
| Smooth gradient | 54.083 | 54.036 | 51.384 | 1 |

Median GPU time for 1280 × 720 to 1920 × 1080 on a Radeon 840M: Fast 0.66 ms, Detail 0.85 ms, Crisp 1.72 ms (20 or 21 samples each). Scores on compressed streams are in chat/README.md. The default filter is unchanged. FSR 1 itself and real films have not been compared.

## 0.5 · Upscaling quality and cost

Run node scale.test.js after setup. Each scene has six grayscale reference frames at 720 × 405. Canvas downsampling reduces these to 320 × 180 for the same 2.25× vertical scale as 480p to 1080p. The test reads the WebGL result back and calculates peak signal-to-noise ratio in dB against the reference from the combined squared pixel errors across frames. Higher scores mean less error. No video compression was applied in this comparison.

| Scene | Linear | Fast (0.4) | Detail |
|---|---:|---:|---:|
| Moving type | 21.590 | 21.776 | 22.098 |
| Diagonal lines | 21.942 | 22.112 | 22.559 |
| Moving rings | 26.909 | 27.098 | 27.781 |
| Smooth gradient | 54.083 | 54.036 | 54.036 |

On a separate gray step test, input levels 64 and 192 remained within those limits with both filters. The automated tests include source resizing, a simulated run of missed presentations that switches to Fast, and restoration after 300 smooth frames. The streaming tests exercised both filters at fixed sizes, native playback, skipping the filter in a small window and returning to upscaling in a larger window.

For timing on Linux run TIMING=1 node bench.js and TIMING=1 FILTER=Detail node bench.js. One Chromium software-rendered comparison at 854 × 480 input and forced 1920 × 1080 output measured median draw plus synchronized readback of 17.2 ms Fast and 51.8 ms Detail. At 960 × 540 output the same tests measured 8.5 ms and 27.3 ms. The live renderer has no pixel readback. These are short synthetic tests, not GPU energy, sustained FPS or end-to-end latency measurements. Detail is optional because of this extra cost. The improvements are modest and real compressed scenes, fonts, drivers and screen sizes may give different results.
