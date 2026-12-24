# OpenStream Chat
A self-hosted chat and streaming app inspired by Discord. One Node.js process and one SQLite file, with no outside services.

## Run
```
npm ci
npm run chat
```
It listens on `http://127.0.0.1:4790`. The first account can be created freely. Everyone after that needs an invite from a server member.

| Variable | Purpose |
|---|---|
| `PORT`, `HOST` | Listening address. Default `127.0.0.1:4790` |
| `ORIGIN` | Exact public address, such as `https://chat.example.com`. Required when `HOST` is not loopback |
| `DATA` | Folder for the database. Default `chat-data` |
| `OPEN_REGISTRATION=1` | Let anyone who can reach the server create an account |
| `TRUST_PROXY=1` | Read client addresses from the last `X-Forwarded-For` entry. Set only behind your own reverse proxy |
| `VOICE_LIMIT` | Most people in one voice channel. Default 10 |
| `STUN_PORT` | UDP port for the built-in address lookup. Default 3478 when `ORIGIN` is set, `0` turns it off |
| `TURN_URLS`, `TURN_SECRET` | Optional relay for networks that block direct connections, using coturn's `use-auth-secret` |
| `ICE_SERVERS` | Extra WebRTC servers as JSON |

For access from other devices, put it behind a reverse proxy with HTTPS and set `ORIGIN`. Browsers only allow microphones and screen capture on HTTPS or localhost.

## Voice and streaming
Voice, cameras and screens go directly between people, so the server carries only setup messages.

- Voice targets 32 kbps of audio for each listener. `npm run bench:chat` measured about 45 kbps each on the wire with a constant tone, and about 5 kbps while muted.
- The same test sent about 500 kbps for each viewer of the Movie preset, and nothing extra with no viewers. It uses a synthetic picture on one PC.
- A screen is sent only to people who press **Watch**. Upload grows with each viewer.
- Quality presets, sender limits and codec selection are shared with OpenStream. **Game** and **Full HD** are new and have not been measured for quality.
- Open UDP port 3478 for calls between networks. Networks that block direct connections also need a TURN server.
- People in a call can learn each other's IP addresses, as with any direct connection.

## Layout
- `server/db.js`: schema, migrations, transactions and time-ordered IDs
- `server/perms.js`: role and channel permissions, with one place that decides who sees what
- `server/api.js`: HTTP routes
- `server/gateway.js`: live events over WebSocket
- `server/voice.js`, `server/stun.js`: voice rooms, connection setup and address lookup
- `client/voice.js`: microphone, calls and streaming
- `client/`: Preact interface. Run `npm run build:chat` after changing it and commit `public/`
- `test/`: run with `npm run test:chat`

## Security model
Passwords use scrypt. Session tokens are stored only as hashes and sent in an HttpOnly, SameSite=Strict cookie. Requests that change data must come from the app's own origin. Hidden channels answer the same way as missing ones. Messages are not end-to-end encrypted: whoever runs the server can read its database.
