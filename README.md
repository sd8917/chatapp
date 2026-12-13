# Chat + Video Calling App

Real-time 1-to-1 chat where people sign in with their **email or phone number** (one-time code), send **text and images** (stored in **Amazon S3**, or on local disk while developing), and start **video calls** from any chat.

```
client/              React + TypeScript (Vite) – login, chat list, chat window, image upload, video call
server/              Node + TypeScript (Express 5, Socket.IO, MongoDB) – OTP auth, chats, S3 uploads, signaling
Dockerfile           one production image (React app + API + sockets on port 5000)
docker-compose.yml   app + MongoDB + Caddy (automatic HTTPS) for your server
.github/workflows/   ci.yml (checks every push/PR) and deploy.yml (publish image + deploy on push to main)
```

Everything is **TypeScript** with `strict` mode. Server types for API responses live in `server/src/services/serialize.ts` and are mirrored for the browser in `client/src/types.ts`.

| | Server (`cd server`) | Client (`cd client`) |
| --- | --- | --- |
| Dev with reload | `npm run dev` (tsx watch) | `npm run dev` (Vite) |
| Type check | `npm run typecheck` | `npm run typecheck` |
| Lint | – | `npm run lint` |
| Unit tests | – | `npm test` (Vitest) |
| Production build | `npm run build` → `dist/` | `npm run build` → `dist/` |
| Run the build | `npm start` | served by the server |

## Client state management (Redux Toolkit)

All app state lives in one Redux store (`client/src/store/`); components read it with typed hooks and never pass data down through props.

```
store/
  index.ts             configureStore, RootState / AppDispatch types, reset-on-logout
  withTypes.ts         useAppDispatch, useAppSelector, createAppAsyncThunk
  authSlice.ts         signed-in user, session restore, logout
  conversationsSlice.ts chat list (normalized with createEntityAdapter, sorted by activity), active chat, typing, presence
  messagesSlice.ts     messages per chat, pagination, optimistic send/replace
  uiSlice.ts           dialogs, connection status, calls, image viewer
  chatThunks.ts        async flows: open chat, send text/image, retry, mark read, receive message, start call
  socketMiddleware.ts  owns the Socket.IO connection and turns server events into actions
  selectors.ts         memoized selectors (filtered list, total unread, …)
  store.test.ts        reducer/selector tests (Vitest)
```

Data flow: **component → dispatch(thunk) → API / socket → reducers → selectors → component**. To add a feature, add a slice (or extend one), export its actions/selectors, and use `useAppSelector` / `useAppDispatch` in components. Install the *Redux DevTools* browser extension to inspect every action and state change.

## Features

- **Sign in with email or phone** – 6-digit code (OTP), hashed, expires in 5 min, max 5 tries, rate limited. Phone numbers are normalized (`98765 43210` → `+919876543210`).
- **Profiles** – name, about, profile photo.
- **Chats** – start a chat with someone's email/phone, real-time messages, typing indicator, online/last seen, unread badges, ✓ / ✓✓ seen ticks, infinite scroll for older messages, desktop notifications, retry failed sends.
- **Images** – 📎 button, paste (Ctrl+V) or drag & drop; optional caption; big photos are resized in the browser before upload; full-screen viewer.
- **Storage** – S3 (private bucket + presigned upload/view links) or any S3-compatible service (Cloudflare R2, MinIO, DigitalOcean Spaces). Falls back to `server/uploads/` if S3 isn't configured.
- **Reactions** – double-tap a message to send ❤️ (with a heart animation), or tap it and pick ❤️ 😂 😮 😢 🙏 👍. One reaction per person; tap it again to remove.
- **Watch together** – 🎬 in a chat: paste a YouTube video / Shorts link (or a direct .mp4/.webm link) and both people watch in sync – play, pause and skip happen for both, no screen sharing. The video sits beside the chat (on top on phones). Sessions live in server memory (`server/src/watch.ts`). Instagram reels aren't supported because Instagram doesn't allow its player to be controlled.
- **Special moments** – ✨ next to the message box: rose, love letter, love ride, proposal (with Yes / No) and celebrate animations, optionally with a photo. They play full-screen for the other person as soon as they arrive.
- **Christmas & New Year** – 🎄 Merry Christmas and 🎆 Happy New Year moments for everyone, plus an automatic festive season: snowfall and a greeting in December, the Christmas scene once on Christmas Eve/Day, a live 10-second countdown to each person's local midnight on New Year's Eve followed by fireworks, and the New Year scene once on 1–2 January. Profile → Appearance → *Festive effects* turns it off. Preview any time with `?festive=christmas`, `?festive=newyear` or `?festive=countdown` on the app URL.
- **AI custom moments (Gemini)** – for emails listed in `AI_MOMENT_EMAILS` only: describe any scene and Gemini writes a one-off animation (HTML + CSS). The server enforces the allowlist, cleans the HTML, and the app plays it in a sandboxed frame with scripts and network disabled. Set `GEMINI_API_KEY` in `server/.env`.
- **Video call** – 📹 in the chat header rings the other person; mute, camera off, screen share (your original WebRTC code, now tied to the chat).
- Works on mobile screens and has a dark mode.

## 1. Run it locally

You need **Node 18+** and **MongoDB** (either [install it locally](https://www.mongodb.com/try/download/community) or create a free cluster on [MongoDB Atlas](https://www.mongodb.com/atlas) and copy its connection string).

```bash
# terminal 1 – server
cd server
copy .env.example .env      # (Windows)  – or: cp .env.example .env
#   edit .env: set MONGO_URI and JWT_SECRET
npm install
npm run dev                 # http://localhost:5000

# terminal 2 – client
cd client
npm install
npm run dev                 # open http://localhost:5173
```

**Testing with two users:** open http://localhost:5173 in a normal window and in an Incognito window, and sign in with two different emails/phones. Without an email/SMS provider configured, the login code is printed in the **server terminal** and also shown on the login screen (development only).

## 2. Image storage on Amazon S3

1. **Create a bucket** (e.g. `my-chat-images`, region `ap-south-1`). Keep **Block all public access ON** – the app uses signed links.
2. **Bucket CORS** (Bucket → Permissions → CORS), so the browser can upload directly:

   ```json
   [
     {
       "AllowedOrigins": ["http://localhost:5173", "https://your-domain.com"],
       "AllowedMethods": ["POST", "GET"],
       "AllowedHeaders": ["*"],
       "ExposeHeaders": ["ETag"],
       "MaxAgeSeconds": 3000
     }
   ]
   ```

3. **IAM user** with programmatic access and this policy (replace the bucket name):

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": ["s3:PutObject", "s3:GetObject"],
         "Resource": "arn:aws:s3:::my-chat-images/*"
       }
     ]
   }
   ```

4. In `server/.env`:

   ```
   S3_BUCKET=my-chat-images
   S3_REGION=ap-south-1
   AWS_ACCESS_KEY_ID=...
   AWS_SECRET_ACCESS_KEY=...
   ```

Restart the server – the console shows `image storage: s3`.

**How the upload works:** the browser asks `POST /api/uploads/presign`, the server returns a short-lived signed S3 form (limited to that file type and max size), and the browser uploads **straight to S3** – the image never passes through your server. When messages are loaded, the server attaches 1-hour signed view links.

Other providers: set `S3_ENDPOINT` (e.g. `https://<account>.r2.cloudflarestorage.com`) and, for MinIO, `S3_FORCE_PATH_STYLE=true`. With a CDN (CloudFront) in front of the bucket, set `S3_PUBLIC_BASE_URL`.

## 3. Sending real OTP codes (free)

### Email – Brevo (free forever: 300 emails/day, no credit card, no domain needed)

1. Create a free account at [brevo.com](https://www.brevo.com). New accounts can take a short while to be approved for sending.
2. **Add a sender:** *Settings → Senders, Domains & Dedicated IPs → Senders → Add a sender* — use your own email (Gmail is fine) and click the confirmation link Brevo emails you.
3. **Create an API key:** *Settings → SMTP & API → API Keys → Generate a new API key*.
4. In `server/.env`:

   ```
   BREVO_API_KEY=xkeysib-...
   BREVO_SENDER_EMAIL=the-sender-you-verified@gmail.com
   BREVO_SENDER_NAME=Chat App
   ```

5. Restart the server. It prints `OTP delivery – email: brevo`. Sign in with an email address and the code arrives in that inbox.

Free-plan emails carry a small "Sent with Brevo" footer. Codes may land in spam until you verify your own domain in Brevo (optional; add its SPF/DKIM records).

**Alternative (also free): Gmail SMTP.** Turn on 2-Step Verification, create an [App Password](https://myaccount.google.com/apppasswords), then set `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_USER=you@gmail.com`, `SMTP_PASS=<app password>`, `SMTP_FROM="Chat App <you@gmail.com>"`. Gmail allows roughly 500 emails/day. Brevo is used first if both are set.

### Phone numbers – SMS

There is no free SMS service for real phone numbers: Twilio's trial credit only texts numbers you have verified in your Twilio account, and Firebase phone sign-in is billed per SMS. For a free setup, sign in with **email**. When you are ready to pay a little for SMS, fill `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_FROM`. Until then, phone-number codes are printed in the server console.

If sending fails (wrong key, daily limit reached), the user sees "We couldn't send the code right now" and the error details are logged on the server.

## 4. One port / ngrok

```bash
cd client && npm run build                 # creates client/dist
cd ../server && npm run build && npm start # serves the app + API on http://localhost:5000
ngrok http 5000                            # share it; camera access needs https, which ngrok gives you
```

## 5. Deploy with GitHub Actions

Two workflows are included:

- **CI** (`.github/workflows/ci.yml`) – on every push and pull request: type-checks and builds the server, lints and builds the client, and checks the Docker image builds.
- **Deploy** (`.github/workflows/deploy.yml`) – on every push to `main` (or *Actions → Deploy → Run workflow*): builds the Docker image, pushes it to **GitHub Container Registry** as `ghcr.io/<you>/<repo>:latest` and `:<commit>`, then SSHes into your server and restarts the app with it.

### Push the project to GitHub

```bash
cd D:\project\Video-calling
git init
git add .
git commit -m "Chat app"
git branch -M main
git remote add origin https://github.com/<you>/<repo>.git
git push -u origin main
```

With nothing else configured, the Deploy workflow only publishes the image (the deploy step is skipped).

### One-time server setup (AWS EC2 / Lightsail / DigitalOcean / any Ubuntu VPS)

1. Create an Ubuntu server, open ports **22, 80, 443** in its firewall / security group.
2. Install Docker: `curl -fsSL https://get.docker.com | sudo sh && sudo usermod -aG docker $USER` (log out and back in).
3. (For HTTPS) point a domain's **A record** at the server's IP, e.g. `chat.example.com`.
4. Create a deploy key on your PC: `ssh-keygen -t ed25519 -f deploy_key -N ""`, and add `deploy_key.pub` to the server's `~/.ssh/authorized_keys`.

### GitHub settings (repo → Settings → Secrets and variables → Actions)

| Type | Name | Value |
| --- | --- | --- |
| Variable | `DEPLOY_HOST` | server IP or hostname |
| Variable | `DEPLOY_USER` | SSH user, e.g. `ubuntu` |
| Variable | `DOMAIN` | e.g. `chat.example.com` (Caddy gets a free HTTPS certificate). Leave unset for plain HTTP on port 80. |
| Secret | `DEPLOY_SSH_KEY` | contents of the private `deploy_key` file |
| Secret | `APP_ENV` | the full production `.env` (see below) |

Example `APP_ENV` (MongoDB runs in the same compose stack, so `MONGO_URI` can be left out – or point it at Atlas):

```
JWT_SECRET=<long random string, e.g. from: openssl rand -hex 48>
CLIENT_ORIGIN=https://chat.example.com
DEFAULT_COUNTRY=IN
S3_BUCKET=my-chat-images
S3_REGION=ap-south-1
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
BREVO_API_KEY=xkeysib-...
BREVO_SENDER_EMAIL=you@gmail.com
BREVO_SENDER_NAME=Chat App
```

Remember to add `https://chat.example.com` to the S3 bucket's CORS `AllowedOrigins`.

Push to `main` and watch the **Actions** tab. The first deploy copies `docker-compose.yml` to `~/chat-app` on the server and starts **app + MongoDB + Caddy**. Later pushes only swap the app image; MongoDB data, uploads and certificates are kept in Docker volumes.

**Other hosts:** the same Docker image runs on Render, Railway, Fly.io, AWS App Runner or ECS – point them at `ghcr.io/<you>/<repo>:latest`, set the same environment variables, and use MongoDB Atlas for the database.

You can also run the production stack locally: copy `server/.env` to `.env` in the project root and run `docker compose up --build`.

## Production notes

For production set `NODE_ENV=production`, a strong `JWT_SECRET`, real SMTP/Twilio credentials, and `CLIENT_ORIGIN` to your site's URL. For video calls across different networks you will also want a TURN server (e.g. coturn or a hosted TURN) added to `ICE_CONFIG` in `client/src/components/VideoRoom.jsx`.

## API overview

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/auth/request-otp` | `{ identifier }` → sends code |
| POST | `/api/auth/verify-otp` | `{ identifier, code }` → `{ token, user, isNew }` |
| GET | `/api/auth/me` | current user |
| PATCH | `/api/users/me` | `{ name, about, avatarKey }` |
| GET | `/api/users/lookup?identifier=` | find a user by email/phone |
| GET | `/api/conversations` | my chats (with unread counts) |
| POST | `/api/conversations` | `{ identifier }` → open/create chat |
| GET | `/api/conversations/:id/messages?before=` | message history (paged) |
| POST | `/api/conversations/:id/messages` | `{ text }` or `{ imageKey, width, height, text }` |
| POST | `/api/conversations/:id/read` | mark as read |
| POST | `/api/uploads/presign` | `{ contentType, size, purpose }` → signed upload form |

Socket.IO events (authenticated with the same token): `message:new`, `typing`, `presence`, `conversation:read`, `user:updated`, `call:invite`, `call:join`, `call:signal`, `call:peers`, `call:peer-joined`, `call:peer-left`, `call:leave`.
