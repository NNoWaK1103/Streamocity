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

For access from other devices, put it behind a reverse proxy with HTTPS and set `ORIGIN`. Browsers only allow microphones and screen capture on HTTPS or localhost.

## Layout
- `server/db.js`: schema, migrations, transactions and time-ordered IDs
- `server/perms.js`: role and channel permissions, with one place that decides who sees what
- `server/api.js`: HTTP routes
- `server/gateway.js`: live events over WebSocket
- `client/`: Preact interface. Run `npm run build:chat` after changing it and commit `public/`
- `test/`: run with `npm run test:chat`

## Security model
Passwords use scrypt. Session tokens are stored only as hashes and sent in an HttpOnly, SameSite=Strict cookie. Requests that change data must come from the app's own origin. Hidden channels answer the same way as missing ones. Messages are not end-to-end encrypted: whoever runs the server can read its database.
