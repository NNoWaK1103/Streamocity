# OpenStream Chat
A self-hosted chat and streaming app inspired by Discord. One Node.js process and one SQLite file, with no outside services.

## Try it in five minutes
1. Install Node.js 24, then run `Start-Chat.cmd` on Windows or `Start-Chat.sh` on Linux. Your browser opens.
2. Create the first account. It needs no invite.
3. Choose **Add a server**, then the link icon next to its name to invite people. The link icon next to a channel makes a link that opens that channel first.
4. Click **Lounge** to join voice, then **Share screen**.

This works on one computer only, because browsers allow microphones and screen sharing only on HTTPS or the same computer. To see both sides, open a private window and join with an invite. To bring in friends, see [Host it online](#host-it-online).

### Which way to watch together?
| You want to | Use | Upload for the person sharing |
|---|---|---|
| Watch a film you both have as a file | **Watch a file together** in a call | Almost none. Everyone plays their own copy at full quality |
| Show a game, a browser tab or a film only you have | **Share screen** | One stream per viewer, from 350 kbps |
| Do that for several people on a slow connection | **Share screen** with **Save my upload** | One stream, if a viewer has **Help pass streams on** turned on |

## Run
```
npm ci
npm run chat
```
It listens on `http://127.0.0.1:4790`. The first account can be created freely on this computer. With `ORIGIN` set, it needs the setup code that the server prints when it starts. Everyone after that needs an invite from a server member.

Without installing dependencies, run `Start-Chat.cmd` on Windows or `Start-Chat.sh` on Linux.

| Variable | Purpose |
|---|---|
| `PORT`, `HOST` | Listening address. Default `127.0.0.1:4790` |
| `ORIGIN` | Exact public address, such as `https://chat.example.com`. Required when `HOST` is not loopback |
| `DATA` | Folder for the database and uploaded files. Back up the whole folder. Default `chat-data` |
| `OPEN_REGISTRATION=1` | Let anyone who can reach the server create an account |
| `TRUST_PROXY=1` | Read client addresses from the last `X-Forwarded-For` entry. Set only behind your own reverse proxy |
| `VOICE_LIMIT` | Most people in one voice channel. Default 10 |
| `STUN_PORT` | UDP port for the built-in address lookup. Default 3478 when `ORIGIN` is set, `0` turns it off |
| `TURN_URLS`, `TURN_SECRET` | Optional relay for networks that block direct connections, using coturn's `use-auth-secret` |
| `MAX_UPLOAD_MB`, `USER_QUOTA_MB` | Largest single file, and total space for each person. Defaults 25 and 2048 |
| `BACKUP_DIR`, `BACKUP_KEEP` | Folder for a daily backup, and how many to keep. Off by default, keeps 7 |
| `PUSH=1` | Offer notifications while the app is closed. Uses the browser makers' push services |
| `ICE_SERVERS` | Extra WebRTC servers as JSON |

For access from other devices, put it behind a reverse proxy with HTTPS and set `ORIGIN`. Browsers only allow microphones and screen capture on HTTPS or localhost.

## Host it online
`deploy/` runs the server behind automatic HTTPS. You need a Linux computer with Docker, and a domain name that points to it.

1. Open TCP ports 80 and 443 and UDP port 3478. On a home network, forward them to the server.
2. In `chat/deploy`, create a file named `.env` containing `DOMAIN=chat.example.com`.
3. Run `docker compose up -d --build`.
4. Run `docker compose logs chat` and copy the setup code. Open the address and create the first account with it. Nobody can register without the code, and it stops working once that account exists. A restart prints a new one.

If `docker compose ps` shows `https` as unhealthy, another program is probably using port 443.

Daily backups go to the `backups` volume. To reset a password, run `docker compose exec chat node host.cjs reset-password NAME`.

Some mobile and office networks block direct calls. The optional relay carries those calls through your server, which then uses about as much upload and download as the calls do:

1. Add `TURN_SECRET=` with a long random value to `.env`, for example from `openssl rand -hex 32`. Also add `TURN_URLS=turn:chat.example.com:3479,turn:chat.example.com:3479?transport=tcp`.
2. Open port 3479 for TCP and UDP, and UDP ports 49160 to 49200.
3. Run `docker compose --profile relay up -d --build`. If the server only has a private address, also set `RELAY_IP` to its public one.

## Apps
Every app shows the web client served by your server, so they all update together.

- **Windows and Linux** (`desktop/`): Electron app with a screen and window picker. On Windows it can share computer sound. `npm ci`, then `npm start` or `npm run dist`.
- **Android** (`android/`): messages, voice, camera, files and watching streams. Calls keep running in the background. Build with `./gradlew assembleDebug`. It cannot share the phone's screen.
- **Phones without the app**: open the server address in a browser and add it to the home screen.

Apps ask for a server address or invite link, and require HTTPS except on the same computer. Builds are not signed with a release key, so Windows and Android warn before installing. With **Phone notifications** on, the Android app shows messages at once while it is running. When it is closed, Android checks your server about every 15 minutes, or less often to save battery. No outside push service is involved, so calls do not ring while the app is closed.

## Threads, emoji and status
A thread starts from one message and always has its channel's permissions. Server managers can add custom emoji, used as `:name:` in that server's messages. **Invisible** shows you as offline to everyone else, although sending, typing or joining a call still reveals that you are here. **Do not disturb** silences notifications and incoming call alerts.

## Notifications
Each server, channel and conversation can notify you about every message, only mentions, or nothing, for a set time or until you change it. These choices follow your account. Sounds and desktop notifications are chosen on each device. A muted channel still shows a badge when someone mentions you.

Set `PUSH=1` to offer notifications while the app is closed, in browsers and in the app installed from a browser. Each person turns this on for each device. It needs HTTPS, and on iPhone the app must be on the home screen first. These notifications travel through the browser maker's push service, such as Google, Mozilla, Apple or Microsoft. The text is encrypted for the receiving browser, but the service can see when a device is notified. Without `PUSH=1` nothing is sent to them. The Android app cannot receive these.

## Nicknames
Click a name in the member list to open a profile. On your own you can set a nickname that is used only in that server. People who can remove members can also name anyone below them. The profile always shows the username, so a nickname cannot hide who someone is.

## Getting around
Press **Ctrl+K** to jump to any channel or conversation. Type `#` to link a channel. **Copy link** on a message gives an address that opens it, but only for people who can already see that channel. The **@** button lists everything that mentioned you.

On a message, the bookmark saves it to a private list behind the bookmark button on the left. **Mark as unread from here** keeps a channel unread, on all your devices, until you open it again.

While watching a stream, **Pop out** opens it in a small window that stays on top while you read other channels. Firefox has its own button for this instead.

## Polls and voice messages
The **⋯** button next to the message box creates a poll or records a voice message of up to 5 minutes. Votes are shown to other people only as totals, but whoever runs the server can read them in its database. A poll cannot be edited.

## Private conversations
Direct messages and group chats are end-to-end encrypted, with the files, edits, replies, voice messages and poll texts in them. Your devices lock and unlock them. The server, its backups and its search index hold only scrambled text. Server channels are not encrypted this way.

- **Recovery key:** save it when the app offers it, or under **Settings > Encryption**. A new device needs it to open your messages. Your password cannot do that, and nobody can recover the key for you. Without it you can start over with a new key, but old messages stay closed.
- **Safety code:** the lock at the top of a conversation shows 60 digits. If both of you see the same digits, nobody is in between. Compare them once, on a call or in person. Until you do, you trust the server to have given you the right key the first time.
- **Warnings:** if someone's key changes or someone joins a group, sending stops until you agree. Forged, moved, repeated and altered messages are hidden and marked.
- **First use:** everyone has to open the updated app once before they can be written to. Nothing is ever sent without encryption instead.
- **Older messages:** direct messages from before this update stay readable on the server and are marked **Not encrypted**. Delete them if that matters. Backups keep their copies.

What it does not do:
- The server still sees who writes to whom and when, roughly how much, reactions, pins, who voted for which option number, and group names. It can hold messages back or delete them.
- The app itself comes from the server. Someone who controls the server could send people an altered app that leaks messages. This protects against a curious host, a stolen database and leaked backups, not against a host who sets out to change the app.
- There is one long-term key per account. Someone who steals it, or the recovery key, can read old messages they also have scrambled copies of. Signal, which changes keys all the time, is stronger here.
- The key is stored in the browser's own storage. Someone with your unlocked computer can use it.
- Calls and streams are encrypted on the way, but the safety code does not cover them.

## Events and forwarding
**Events** at the top of a server's channel list plans something for a date, optionally in a voice channel. People who say they are going get a reminder when it starts. Events in a channel someone cannot see are hidden from them. **Forward** copies a message's text to another chat with the writer's name. It does not notify anyone it mentions, and leaves attachments behind. Copies into a private conversation do not name the writer, and nothing can be forwarded out of one into a server channel.

## Settings
- **Voice:** microphone volume, input sensitivity, a microphone test and the volume of voices. With microphone volume at 100% and sensitivity at 0, your microphone is sent untouched. In a call, Ctrl+Shift+M mutes and Ctrl+Shift+D deafens.
- **Appearance:** theme, text size, compact messages, 12 or 24-hour clock and reduced motion.
- **Privacy:** choose whether people from your servers can start a conversation with you, and whether anyone can send you friend requests. Conversations you already have stay open. Block someone to stop those.
- **Notifications:** a sound when someone joins or leaves your call can be turned off.

Privacy follows your account. The other settings belong to each device.

## Account security
**Settings > Security** lists every signed-in device and can sign them out. **Two-step sign-in** asks for a code from an authenticator app as well as the password, and gives eight one-time recovery codes. If someone loses both, whoever runs the server can use `node chat/host.cjs reset-password NAME`, which also turns it off. App keys are stored in the server's database, so keep that file and its backups private.

## Soundboard
Server managers add short sounds under **Server settings > Sounds**. Anyone in one of the server's voice channels can play them, once a second. Each app plays its own copy, so sounds are not streamed. Everyone can set how loud they are, or turn them off.

## Webhooks
**Channel settings > Webhooks** creates a private address that other programs can post to:

```bash
curl -H 'Content-Type: application/json' -d '{"content":"Backup finished"}' https://chat.example.com/api/hooks/ID/KEY
```

For GitHub, add `/github` to the address, choose the `application/json` content type, and pick the events. Pushes, pull requests, issues, releases and failed workflows are shown. Webhooks cannot mention `@everyone`.

## Moderation
The owner can hand a server to another member under **Server settings > Overview**, which needs their password. People who can remove members can also time someone out for 5 minutes to 4 weeks. During a timeout they can read, but not write, react or join voice, and leaving and rejoining does not end it. Administrators cannot be timed out. **Slow mode** makes people wait between messages in a channel and its threads.

## Files
Large PNG, JPEG and WebP pictures are resized to 2048 pixels before upload. JPEG photos are always redrawn, which removes location and camera details. Other files are sent unchanged and keep any details stored inside them. The server decides a file's type from its contents, or the app does for encrypted files, and unknown types always download instead of opening. Attachments follow the permissions of their channel.

## Poor connections
Messages written while offline are kept until the page is closed, and go out once, in order, when the connection returns. After ten minutes the app asks before sending. Uploads continue from where they stopped, for up to an hour. If the server goes silent for about a minute, the app opens a new connection by itself.

## Watch together
In a call, choose **Watch a file together** and pick a video. Everyone else picks their own copy. Play, pause and seek are shared, small drift is corrected by a slight speed change, and no video is sent. Files must be in a format the browser can play. The file name, length and size are shared with the call. The file itself stays on each computer.

If only one person has the film, others can press **Get it from** them. The person who has it must agree first. The original file then goes straight from their computer, never through the server, so its quality does not change. The film opens by itself as soon as it arrives faster than it plays, or when enough of it has been collected. If someone skips ahead to a part that has not arrived, the picture waits for it. A lost connection continues where it stopped, for as long as the film session is open. The copy belongs to the account that asked for it. It is removed after 3 days, when that account signs out, or at once with **Remove it now**. If the app is closed when the 3 days end, the copy goes the next time it opens. Every piece is checked against the original before it is saved, so the sender's computer first reads the whole file once, which took about 8 seconds for 2.5 GB on a laptop. Send only films you are allowed to share.

The transfer slows down when it starts to hold up the call. `npm run film:chat 3000` measured this on a simulated upload (one run each):

| Upload | Film speed | Voice round trip, call alone | With the film | Without the speed control |
|---|---|---|---|---|
| 1 Mbps | 0.6 Mbps | 33 ms | 53 ms | 1024 ms |
| 3 Mbps | 2.4 Mbps | 32 ms | 43 ms | 266 ms |
| 10 Mbps | 7.8 Mbps | 31 ms | 52 ms | 73 ms |

At 2.4 Mbps, a two-hour film of up to about 1.7 GB can be watched almost at once. Larger films need a head start, so ask for them before film night. Early watching needs a browser with service workers; elsewhere the film opens when all of it is there.

## Looking after a server
- **Back up:** run `node chat/host.cjs backup FOLDER`, with the same `DATA` setting. It is safe while the server runs. Set `BACKUP_DIR` to do this every day. Keep a copy on another computer or drive too, because a backup on the same disk is lost with it.
- **Restore:** stop the server, rename the old `DATA` folder, copy the chosen backup in its place, and start the server.
- **Backups are private:** they contain every message and file. Direct messages in them are encrypted, except those from before that was added.
- **Forgotten password:** on the server computer run `node chat/host.cjs reset-password NAME`, with the same `DATA` setting.
- **Size:** `npm run load:chat 500` simulates a busy server. Text comfortably serves hundreds of people. Voice rooms are limited separately.

## Voice and streaming
Voice, cameras and screens go directly between people, so the server carries only setup messages.

- Voice targets 32 kbps of audio for each listener. `npm run bench:chat` measured about 45 kbps each on the wire with a constant tone, and about 5 kbps while muted.
- The same test sent about 500 kbps for each viewer of the Movie preset, and nothing extra with no viewers. It uses a synthetic picture on one PC.
- A screen is sent only to people who press **Watch**. Upload grows with each viewer.
- **Best picture** (the default codec choice) sends AV1 if both computers say they handle it smoothly. When a very fast scene makes frames go missing, that viewer's stream changes to VP9 without interruption, and only then gets smaller. It returns to AV1 when things calm down. **Low power** prefers what the graphics hardware handles, which usually needs more upload for the same picture.
- `npm run quality:chat` scores every received frame against the original (SSIM, 1 is identical). It takes about two minutes. One run in Chromium 161, encoding on the processor, with made-up scenes rather than real films:

  | Film-like scene | VP8 | VP9 | AV1 |
  |---|---|---|---|
  | 480p at 350 kbps | 0.581 | 0.702 | 0.731 |
  | 480p at 600 kbps (**Movie**) | 0.715 | 0.773 | 0.800 |
  | 720p at 600 kbps (**Movie HD**) | 0.792 | 0.873 | 0.886 |

  AV1 took 6 to 10 ms of processor time per frame for each viewer in that scene, VP8 4 to 9 ms. In the fastest scene AV1 fell to 10 frames a second at 480p and 600 kbps, while VP9 kept all 24. That is why the app changes codec. **Movie HD** suits calm films. For fast action choose **Movie** or **Motion**.
- **60 fps:** **Smooth** (720p, 1.5 Mbps), **Game** (720p, 3 Mbps) and **Game HD** (1080p, 4.5 Mbps). Scores at 60 fps in the fast made-up game scene, one run on one PC, encoding on the processor:

  | Fast game scene, 60 fps | VP8 | VP9 | AV1 |
  |---|---|---|---|
  | 720p at 1.5 Mbps (**Smooth**) | not run | 0.812 | 0.810 |
  | 720p at 2 Mbps | 0.774 | 0.877 | 0.877 |
  | 720p at 3 Mbps (**Game**) | 0.862 | 0.928 | 0.942 |
  | 1080p at 4.5 Mbps (**Game HD**) | 0.807 | 0.837 | 0.854 |
  | 1080p at 6 Mbps | 0.832 | 0.856 | 0.850 |

  All of these kept 56 to 60 frames a second. 480p at 60 fps scored lower than 720p at the same bitrate, so there is no such option. 60 fps takes over twice the encoding work of 24 fps for every viewer. AV1 took about 10 ms of processor time per frame at 1080p. Real games were not tested, and neither were graphics card encoders.
- Quality presets and sender limits are shared with OpenStream. **Full HD** has not been measured for quality at its own 30 fps.
- When a viewer's connection or computer cannot keep up, only that viewer's picture gets smaller, and it grows back when things improve. `npm run adapt:chat 350` measured this once with a demanding moving scene over a 350 kbps link shared with voice: a fixed 480p picture managed 0.6 frames per second, and adapting gave 427×240 at 17. The browser's own scaling gave 318×180 at 17. At 200 kbps none of them were watchable.
- Viewers can choose **Picture options** on a stream. **Sharper** enlarges the picture smoothly and then sharpens it, on the viewer's own graphics card and only while the picture is enlarged. It adds no upload. It is a filter, not AI, and cannot restore detail that was never sent. Scores for a 480p AV1 stream at 600 kbps enlarged 1.5 times, the same step as 720p on a Full HD screen (one run, made-up scenes, `LOOKS=Detail,Crisp npm run quality:chat -- AV1 480 600000`):

  | Scene | Original | Earlier filter | **Sharper** |
  |---|---|---|---|
  | Film-like | 0.841 | 0.850 | 0.872 |
  | Fast game | 0.581 | 0.584 | 0.604 |
  | Text | 0.932 | 0.945 | 0.956 |

  It took 1.7 ms per frame at 1920 × 1080 on a laptop's built-in Radeon 840M. **Original** leaves the picture to the browser, which RTX video enhancement needs. The two have not been compared.
- **Save my upload** in the sharing window lets viewers who turned on **Help pass streams on** (in Picture options) forward the stream to up to two others each. Forwarded streams are compressed a second time, so they can look slightly worse and arrive a little later. If a helper leaves, their viewers go back to the source. A helper could technically alter what they forward, so the stream always says who is passing it on. With three viewers on the Movie preset, one local run measured 610 kbps of upload for the sharer instead of 1,806. The two passed-on viewers saw 33 ms more delay and 1.5 dB lower PSNR (`npm run pass:chat`). Both settings are off by default.
- Open UDP port 3478 for calls between networks. Networks that block direct connections also need a TURN server.
- People in a call can learn each other's IP addresses, as with any direct connection.

## Layout
- `server/db.js`: schema, migrations, transactions and time-ordered IDs
- `server/perms.js`: role and channel permissions, with one place that decides who sees what
- `server/api.js`: HTTP routes
- `server/gateway.js`: live events over WebSocket
- `server/voice.js`, `server/stun.js`: voice rooms, connection setup and address lookup
- `server/keys.js`: public keys and locked private keys, and the rule that private messages must be encrypted
- `client/secret.js`: all encryption, and every check on what the server says. `client/private.jsx` is its interface
- `client/voice.js`: microphone, calls and streaming
- `client/`: Preact interface. Run `npm run build:chat` after changing it and commit `public/`
- `test/`: run with `npm run test:chat`

## Security model
Passwords use scrypt. Session tokens are stored only as hashes and sent in an HttpOnly, SameSite=Strict cookie. Requests that change data must come from the app's own origin. Hidden channels answer the same way as missing ones. Messages in server channels are not end-to-end encrypted: whoever runs the server can read them. Direct messages and groups are, using OpenPGP (RFC 9580) with X25519, Ed25519 and AES-256-GCM through OpenPGP.js. Each message is signed together with its writer, conversation, reply target and attachments. `test/private.test.js` plays a dishonest server that changes its own database. This design has not been reviewed by an outside expert.
