# Chat App — System Design

This document explains how the chat and video-calling app is built: the parts it is made of, where data lives, and what happens, step by step, for every main feature. The diagrams are written in [Mermaid](https://mermaid.js.org/), so GitHub draws them automatically.

For setup and running instructions, see the [main README](../README.md).

## Contents

1. [Overview](#1-overview)
2. [Architecture](#2-architecture)
3. [Complete user flow](#3-complete-user-flow)
4. [Sign-in with a one-time code](#4-sign-in-with-a-one-time-code)
5. [Real-time connection](#5-real-time-connection)
6. [Sending a message](#6-sending-a-message)
7. [Sharing a photo](#7-sharing-a-photo)
8. [Replies and reactions](#8-replies-and-reactions)
9. [Typing, presence and read receipts](#9-typing-presence-and-read-receipts)
10. [Video calls](#10-video-calls)
11. [Watch together](#11-watch-together)
12. [Special moments and the AI moment](#12-special-moments-and-the-ai-moment)
13. [Christmas, Ludo, GIFs and message effects](#13-christmas-ludo-gifs-and-message-effects)
14. [Client state](#14-client-state)
15. [Data model](#15-data-model)
16. [API reference](#16-api-reference)
17. [Socket events](#17-socket-events)
18. [Security](#18-security)
19. [Build and deployment](#19-build-and-deployment)
20. [Scaling](#20-scaling)

---

## 1. Overview

People sign in with a phone number or an email address and a one-time code. They can then:

- chat one-to-one in real time, with typing indicators, online status and read receipts
- share photos, stored in Amazon S3 (or on the server's disk while developing)
- reply to a specific message and react with emoji, including double-tap ❤️
- make video calls in the browser
- watch YouTube videos, Shorts or video files together, with play, pause and seeking kept in sync
- send animated "special moments" (a rose, a love letter, a ride, a proposal, a celebration, Christmas, New Year), and, for allow-listed users, an AI-generated moment made with Gemini
- play Ludo with the other person, with the dice rolled on the server
- send GIFs and stickers (KLIPY), or make a GIF from the camera or photos
- see confetti, hearts or fireworks when a message says "happy birthday", "love you", "happy new year"…
- pick a light, dark or system theme with one of five accent colours

| Layer | Technology |
| --- | --- |
| Web client | React 19, TypeScript, Vite, Redux Toolkit, Socket.IO client, WebRTC |
| Server | Node.js, Express 5, TypeScript, Socket.IO, Mongoose |
| Database | MongoDB 7 |
| Photo storage | Amazon S3 (presigned upload and download links) or local disk |
| One-time codes | Brevo (email API) → SMTP → Twilio (SMS) → printed to the console in development |
| AI moments | Google Gemini (`gemini-2.5-flash` by default) |
| GIF search | KLIPY (free API; Tenor's API was shut down in June 2026) |
| GIF maker | `gifenc`, in the browser |
| Hosting | Docker image + MongoDB + Caddy (automatic HTTPS), deployed by GitHub Actions |

---

## 2. Architecture

The server is a single Node.js process. It serves the built React app, the REST API under `/api`, and the Socket.IO connection, all on one port. The browser talks to the server in two ways: **REST** for anything that must be stored (messages, reactions, profile), and **Socket.IO** for live updates and for signals that are never stored (typing, call setup, watch-together controls).

```mermaid
flowchart LR
  subgraph Browser["Browser (React app)"]
    UI["Components<br/>Landing, Login, Chat, Video call,<br/>Watch together, Moments"]
    Store["Redux store<br/>auth, conversations, messages,<br/>ui, settings, watch"]
    MW["socketMiddleware"]
    UI <--> Store
    Store <--> MW
  end

  subgraph Edge["Server host"]
    Caddy["Caddy<br/>HTTPS + reverse proxy"]
    subgraph Node["Node.js process :5000"]
      Static["Static files<br/>built React app"]
      REST["Express REST API<br/>/api/auth, /api/users,<br/>/api/conversations,<br/>/api/uploads, /api/ai"]
      IO["Socket.IO<br/>chat events, presence,<br/>call signaling, watch sync"]
      Mem["In-memory state<br/>online users, watch sessions"]
    end
  end

  Mongo[("MongoDB<br/>users, OTPs,<br/>conversations, messages")]
  S3[("Amazon S3<br/>photos")]

  subgraph Providers["External services (called by the server)"]
    Mail["Brevo / SMTP<br/>email codes"]
    Twilio["Twilio<br/>SMS codes"]
    Gemini["Google Gemini<br/>AI moments"]
  end

  subgraph Direct["Browser-to-internet (no server in the path)"]
    YT["YouTube / video file host<br/>watch together"]
    STUN["STUN server<br/>finds the public address"]
    Peer["Other person's browser<br/>WebRTC audio + video"]
  end

  Store -- "HTTPS (fetch + JWT)" --> Caddy
  MW <-- "WebSocket (JWT)" --> Caddy
  Caddy --> Static
  Caddy --> REST
  Caddy <--> IO
  REST --> Mongo
  IO --> Mongo
  IO <--> Mem
  REST -. "emits live events" .-> IO
  REST -- "presign" --> S3
  UI -- "upload / view photo" --> S3
  REST --> Providers
  UI --> Direct
```

**Key design choices**

- **Photos never pass through the server.** The server signs a short-lived upload link; the browser sends the file straight to S3. Photos are shown with short-lived signed links, so the bucket stays private.
- **Calls are peer to peer.** The server only passes the WebRTC setup messages between the two browsers. Audio and video go directly between them.
- **Watch together sends no video.** Each person streams the video from YouTube (or the file's own address) in their own browser. The server only relays "play at 1:23" and "pause at 1:30".
- **REST writes, sockets notify.** A message is saved through a REST call; the same handler then pushes it to every participant's socket room, `user:<id>`. A user with several tabs or devices gets the event in all of them.

### Code layout

```
server/src/
  server.ts          Express app, routes, static files, start-up
  socket.ts          Socket.IO auth, presence, typing, call signaling
  watch.ts           Watch-together sessions (in memory)
  presence.ts        Count of open connections per user
  config.ts          Settings read from environment variables
  logger.ts          Structured logs with secret redaction
  middleware/        requireAuth (JWT), requestLogger
  models/            User, Otp, Conversation, Message (Mongoose)
  routes/            auth, users, conversations, uploads (+ /media), ai, gifs, games
  services/          otp, identifier, storage, serialize, aiMoments, messaging,
                     ludo (rules), gifs (KLIPY)

client/src/
  main.tsx, App.tsx  Start-up, chooses landing / login / profile / chat
  api.ts             fetch wrapper that adds the JWT
  store/             Redux slices, thunks, selectors, socketMiddleware
  components/        ChatApp, Sidebar, ChatWindow, SwipeToReply, VideoRoom,
                     landing/, watch/, moments/, festive/,
                     games/ (Ludo), gifs/ (picker + maker), effects/ (word effects)
  festive/           Season dates and greetings
  themes.css         Colours for every theme and accent
```

---

## 3. Complete user flow

Everything a person can do, from opening the site to each feature.

```mermaid
flowchart TD
  Start(["Open the website"]) --> HasToken{"Saved login<br/>token?"}
  HasToken -- No --> Landing["Landing page"]
  Landing --> Login["Enter phone or email"]
  HasToken -- Yes --> Me["GET /api/auth/me"]
  Me -- "invalid / expired" --> Landing
  Me -- valid --> HasName{"Profile<br/>has a name?"}

  Login --> Request["POST /api/auth/request-otp"]
  Request --> Code["Enter the 6-digit code"]
  Code --> Verify["POST /api/auth/verify-otp"]
  Verify -- "wrong code<br/>(max 5 tries)" --> Code
  Verify -- correct --> SaveToken["Save JWT"] --> HasName

  HasName -- No --> Profile["Set name, about, photo"] --> Chat
  HasName -- Yes --> Chat["Chat screen<br/>(socket connects)"]

  Chat --> List["Chat list<br/>newest first, unread counts"]
  Chat --> NewChat["New chat:<br/>look up a phone or email"]
  NewChat --> OpenChat
  List --> OpenChat["Open a chat<br/>load the latest 40 messages"]

  OpenChat --> Send["Type and send text"]
  OpenChat --> Photo["Attach, paste or drop a photo"]
  OpenChat --> Reply["Reply: swipe, hover button,<br/>tap menu or Ctrl+↑"]
  OpenChat --> React["React: tap menu or double-tap ❤️"]
  OpenChat --> Scroll["Scroll up: load older messages"]
  OpenChat --> Quote["Tap a quote: jump to the original"]
  OpenChat --> Call["📹 Start a video call"]
  OpenChat --> Watch["🎬 Watch a video together"]
  OpenChat --> Moment["✨ Send a special moment"]
  OpenChat --> Ludo["🎲 Invite to Ludo"]
  OpenChat --> Gif["GIF: search KLIPY<br/>or make one (camera / photos)"]
  Send --> Effects{"words like<br/>'happy birthday'?"}
  Effects -- yes --> Boom["Confetti, hearts, fireworks…<br/>on both screens"]
  Ludo --> Accept{"Other person<br/>taps Play?"}
  Accept -- yes --> Board["Board opens for both:<br/>roll, move, capture, win"]
  Accept -- "Not now" --> Declined["Card: said not now"]

  Moment --> Kind{"Which moment?"}
  Kind --> Preset["Rose, letter, ride, proposal,<br/>celebrate, Christmas, New Year<br/>(+ optional photo)"]
  Kind --> AI["AI moment<br/>(allow-listed users only)"]
  AI --> Gen["Describe it → Gemini creates the scene"] --> PreviewAI["Preview"] --> SendMoment
  Preset --> SendMoment["Send"] --> Play["Both people can play it full-screen"]

  Chat --> Settings["Profile & appearance:<br/>theme, accent, festive effects"]
  Chat --> Festive["December: snow + greeting<br/>Christmas: scene plays<br/>New Year's Eve: midnight countdown"]
  Chat --> Logout["Log out"] --> Landing
```

---

## 4. Sign-in with a one-time code

There are no passwords. The person proves they own the phone number or email address by typing a 6-digit code sent to it.

```mermaid
sequenceDiagram
  autonumber
  actor U as Person
  participant C as Browser
  participant S as Server
  participant DB as MongoDB
  participant P as Brevo / SMTP / Twilio

  U->>C: Enters phone or email
  C->>S: POST /api/auth/request-otp {identifier}
  S->>S: Normalise identifier (lower-case email / E.164 phone)
  S->>DB: Find OTP for identifier
  alt asked again within 30 s
    S-->>C: 429 "Please wait a few seconds"
  else
    S->>S: Generate random 6-digit code
    S->>DB: Upsert {identifier, HMAC(code), attempts: 0, expiresAt: now + 5 min}
    S->>P: Send code (email: Brevo → SMTP, phone: Twilio)
    Note over S,P: With nothing configured (development),<br/>the code is printed to the server console
    S-->>C: 200 {channel}
  end

  U->>C: Types the code
  C->>S: POST /api/auth/verify-otp {identifier, code}
  S->>DB: Load OTP, compare HMACs (constant time)
  alt wrong code
    S->>DB: attempts + 1 (deleted after 5)
    S-->>C: 400 "Incorrect code"
  else expired or missing
    S-->>C: 400 "Code expired"
  else correct
    S->>DB: Delete OTP
    S->>DB: Find or create User by email / phone
    S-->>C: 200 {token: JWT (7 days), user}
    C->>C: Save token in localStorage
  end
```

- Codes are stored only as an HMAC (keyed with `JWT_SECRET`), never in plain text.
- A MongoDB TTL index deletes expired codes automatically.
- Rate limits: 10 code requests and 30 verify attempts per IP every 15 minutes.

---

## 5. Real-time connection

After sign-in the client opens one Socket.IO connection. The `socketMiddleware` in the Redux store owns it: it connects when the user logs in, disconnects on logout, and turns every incoming event into a Redux action.

```mermaid
sequenceDiagram
  autonumber
  participant C as Browser (socketMiddleware)
  participant IO as Socket.IO server
  participant DB as MongoDB
  participant O as Other people's sockets

  C->>IO: Connect with auth {token}
  IO->>IO: Verify JWT, load user
  alt invalid token
    IO-->>C: connect_error "unauthorized"
  else valid
    IO->>IO: socket.join("user:<id>")
    IO->>IO: presence: open connections + 1
    opt first connection for this user
      IO->>DB: Find everyone they chat with
      IO-->>O: presence {userId, online: true}
    end
    C->>C: connectionChanged(true), reload chat list
  end
  Note over C,IO: On disconnect: connections − 1.<br/>At 0 the server saves lastSeenAt<br/>and sends presence {online: false}.
```

---

## 6. Sending a message

Messages appear instantly (optimistic update) and are confirmed when the server replies. A `clientId` made by the browser ties the temporary message to the saved one, so it is never shown twice.

```mermaid
sequenceDiagram
  autonumber
  actor A as Sender
  participant CA as Sender's browser
  participant S as Server (REST)
  participant DB as MongoDB
  participant IO as Socket.IO
  participant CB as Receiver's browser

  A->>CA: Types and presses Enter
  CA->>CA: Add message {clientId, status: "sending"}<br/>and clear the reply draft
  CA->>S: POST /api/conversations/:id/messages<br/>{text, clientId, replyToId?}
  S->>DB: Check the sender is in the conversation
  S->>DB: Insert Message
  S->>DB: Update conversation lastMessage, lastMessageAt
  S-->>CA: 201 {message}
  CA->>CA: Replace the temporary message (match by clientId)
  S->>IO: emit "message:new" to user:<each participant>
  IO-->>CB: message:new {message, conversation}
  IO-->>CA: message:new (other tabs: already shown, ignored)
  CB->>CB: Add to thread, move chat to top, unread + 1
  opt receiver has this chat open
    CB->>S: POST /api/conversations/:id/read
    S->>IO: emit "conversation:read"
    IO-->>CA: Ticks turn blue ✓✓
  end

  alt request fails
    CA->>CA: status: "failed" → "Not sent · Retry"
  end
```

**Message history** is loaded in pages of 40 (up to 100 with `?limit=`), newest first, using `?before=<createdAt>`. It is served by the index `{conversation: 1, createdAt: -1}`. Scrolling near the top loads the next page and keeps the scroll position steady.

---

## 7. Sharing a photo

```mermaid
sequenceDiagram
  autonumber
  participant C as Browser
  participant S as Server
  participant S3 as Amazon S3
  participant DB as MongoDB
  participant R as Receiver

  C->>C: Pick, paste or drop an image (JPEG, PNG, WebP, GIF)
  C->>C: Show it at once from a local blob: URL
  C->>S: POST /api/uploads/presign {contentType, size}
  S->>S: Check type and size (≤ 10 MB), make key<br/>uploads/<userId>/<random>.<ext>
  S-->>C: {key, url, fields} (presigned POST, short-lived)
  C->>S3: POST file directly to the bucket
  S3-->>C: 204
  C->>S: POST /api/conversations/:id/messages<br/>{type: image, imageKey, width, height, caption}
  S->>S: Check the key belongs to this user
  S->>DB: Insert message with image.key
  S->>S3: Sign a short-lived GET link for the key
  S-->>C: 201 {message with image.url}
  S-->>R: message:new (with its own signed link)
```

With `STORAGE_DRIVER=local` the steps are the same, but the presigned upload goes to `POST /api/uploads/local` (with a 10-minute signed ticket) and photos are served from `/media/<key>?exp=…&sig=…`.

---

## 8. Replies and reactions

### Replying

```mermaid
flowchart LR
  subgraph Start["Start a reply"]
    S1["Swipe a message right (touch)"]
    S2["Hover → reply button (mouse)"]
    S3["Tap message → Reply"]
    S4["Ctrl/⌘ + ↑ ↓ in the message box"]
  end
  Start --> Draft["replyStarted → reply draft<br/>stored per conversation"]
  Draft --> Bar["Reply bar above the box<br/>name, text, photo thumbnail"]
  Draft --> Outline["Original message outlined"]
  Bar -- "✕ or Esc" --> Cancel["replyCancelled"]
  Bar -- Enter --> Send["sendText / sendImage<br/>takes the draft as replyToId"]
  Send --> Server["Server checks the quoted message<br/>is in the same conversation,<br/>saves replyTo"]
  Server --> Populate["Responses include replyTo:<br/>{id, sender, type, text,<br/>imageUrl?, momentKind?}"]
  Populate --> QuoteUI["Quote shown inside the bubble"]
  QuoteUI -- tap --> Find{"Original loaded?"}
  Find -- yes --> Jump["Scroll to it and highlight"]
  Find -- no --> Older["findMessage: load older pages<br/>until it is found"]
  Older -- found --> Jump
  Older -- "history ends" --> Gone["Notice: original no longer available"]
```

### Reactions

`PUT /api/conversations/:id/messages/:messageId/reaction {emoji}` toggles one of ❤️ 😂 😮 😢 🙏 👍. Each person has at most one reaction per message; choosing a new emoji replaces the old one. The browser updates first (optimistic), and the server then sends `message:reaction` with the full reaction list to both people. Double-tapping a bubble adds ❤️ with a heart-burst animation.

---

## 9. Typing, presence and read receipts

These are live signals, so they go over the socket and, except for `lastSeenAt` and read times, are never stored.

```mermaid
sequenceDiagram
  participant A as Person A
  participant IO as Socket.IO
  participant B as Person B

  A->>IO: typing {conversationId, isTyping: true}  (at most every 2.5 s)
  IO->>IO: Check A is in the conversation
  IO-->>B: typing {conversationId, userId, isTyping}
  Note over B: "typing…" shown. Hidden after 3 s of silence<br/>or when isTyping is false
  A->>IO: typing {isTyping: false}  (after sending or 3 s idle)
  IO-->>B: typing {isTyping: false}

  Note over A,B: Presence
  A--xIO: last tab closed
  IO->>IO: Save A.lastSeenAt
  IO-->>B: presence {userId: A, online: false, lastSeenAt}
  Note over B: Header shows "last seen today at 23:10"
```

**Read receipts:** opening a chat, or getting a message while it is open, calls `POST /:id/read`. The server stores the time in `conversation.lastReadAt[userId]` and sends `conversation:read` to the other person. Their ticks turn blue for every message sent before that time.

---

## 10. Video calls

WebRTC carries the audio and video directly between the browsers. The server only relays the setup messages, inside a call room named `call:<conversationId>` that only the chat's participants can join. A public STUN server (`stun.l.google.com:19302`) helps each browser find its public address.

```mermaid
sequenceDiagram
  autonumber
  participant A as Caller
  participant IO as Socket.IO
  participant B as Callee

  A->>A: Ask for camera and microphone
  A->>IO: call:invite {conversationId}
  IO-->>B: call:invite {conversationId, from}
  A->>IO: call:join conversationId
  IO-->>A: call:peers []  (nobody there yet)
  B->>B: Accept → camera and microphone
  B->>IO: call:join conversationId
  IO-->>A: call:peer-joined {peerId: B}
  IO-->>B: call:peers [A]
  B->>B: Create RTCPeerConnection, add tracks, create offer
  B->>IO: call:signal {to: A, data: offer}
  IO-->>A: call:signal {from: B, data: offer}
  A->>IO: call:signal {to: B, data: answer}
  IO-->>B: call:signal {from: A, data: answer}
  loop ICE candidates
    A-)B: call:signal {candidate} (via server)
    B-)A: call:signal {candidate} (via server)
  end
  A<<->>B: Audio and video, peer to peer (encrypted by WebRTC)
  B->>IO: call:leave  (or closes the tab)
  IO-->>A: call:peer-left B
```

> For people behind strict firewalls or mobile networks, add a TURN server to `ICE_CONFIG` in `VideoRoom.tsx`. Without one, some calls cannot connect.

---

## 11. Watch together

Both people play the same video in their own browser. The server keeps one session per conversation in memory, `{source, playing, position, updatedAt, startedBy}`. When anyone plays, pauses or seeks, the new state goes to both people.

```mermaid
sequenceDiagram
  autonumber
  participant A as Person A
  participant IO as Server (watch.ts)
  participant B as Person B
  participant YT as YouTube

  A->>IO: watch:start {conversationId, url}
  IO->>IO: parseVideoUrl → YouTube id (watch, Shorts, youtu.be)<br/>or .mp4 / .webm file. Otherwise → watch:error
  IO-->>A: watch:state {state, started: true}
  IO-->>B: watch:state {state, started: true}
  Note over B: Banner: "A started a video" → Watch together
  A->>YT: Load player (IFrame API)
  B->>YT: Load player (IFrame API)

  A->>IO: watch:control {action: "play", position: 12.4}
  IO->>IO: Update session {playing, position, updatedAt}
  IO-->>A: watch:state {by: A}
  IO-->>B: watch:state {by: A}
  B->>B: Seek to position + (now − updatedAt), then play
  Note over A,B: Players ignore events they caused themselves for a short time (echo window)<br/>and resync when they drift more than about 1 s

  B->>IO: watch:get  (reopened the panel / reconnected)
  IO-->>B: watch:state (current)
  A->>IO: watch:end
  IO-->>A: watch:ended
  IO-->>B: watch:ended
```

Instagram Reels cannot be embedded or controlled, so those links get a clear error. Sessions end after 6 idle hours or when the server restarts.

---

## 12. Special moments and the AI moment

A moment is a normal message with `type: "moment"` and `moment: {kind, text, imageKey?, html?}`. The animation itself is drawn in the browser (canvas particles, fireworks and CSS scenes), so only these few fields are sent and stored.

```mermaid
flowchart TD
  Pick["✨ Moment picker"] --> K{"kind"}
  K --> P["rose · letter · ride · proposal ·<br/>celebrate · christmas · newyear"]
  K --> AIK["custom (AI)"]

  P --> OptPhoto["Optional photo<br/>(uploaded like a chat photo)"]
  OptPhoto --> Post["POST /messages<br/>{type: moment, moment: {kind, text, imageKey}}"]

  AIK --> Allowed{"GET /api/ai/status<br/>email in AI_MOMENT_EMAILS?"}
  Allowed -- no --> Hidden["AI option not shown"]
  Allowed -- yes --> Prompt["Describe the moment<br/>(+ optional photo)"]
  Prompt --> Gen["POST /api/ai/moment-scene<br/>rate limit: AI_MOMENTS_PER_HOUR"]
  Gen --> Gemini["Gemini generateContent<br/>→ one self-contained HTML scene"]
  Gemini --> Clean["sanitizeSceneHtml: remove scripts,<br/>event handlers, external URLs,<br/>forms, iframes; ≤ 60 KB"]
  Clean --> Preview["Preview in sandboxed iframe"]
  Preview --> PostAI["POST /messages {kind: custom, html}<br/>server checks allow-list again<br/>and sanitises again"]

  Post --> Card["Moment card in the chat"]
  PostAI --> Card
  Card -- "tap ▶" --> Player["MomentPlayer (full screen)"]
  Player --> Native["Built-in scenes:<br/>React + canvas animations"]
  Player --> Sandbox["AI scene: iframe sandbox=''<br/>+ CSP meta (no scripts, no network<br/>except the photo's address)"]
  Native --> Proposal{"proposal?"}
  Proposal -- "Yes ❤️" --> ReplyYes["Sends a reply quoting the proposal"]
```

The Gemini key (`GEMINI_API_KEY`) lives only in `server/.env` and is never sent to the browser.

---

## 13. Christmas, Ludo, GIFs and message effects

### Christmas and New Year

This feature is entirely in the browser and uses the person's own clock and time zone, so everyone celebrates at their own midnight. There is no server load.

```mermaid
flowchart TD
  Open["App opens"] --> FestiveOn{"Festive effects on?<br/>(Appearance setting)"}
  FestiveOn -- no --> Nothing["Nothing extra"]
  FestiveOn -- yes --> Season{"Today's date"}
  Season -- "1–31 Dec" --> Snow["Snow canvas + greeting card<br/>('11 days to Christmas')"]
  Season -- "24–25 Dec" --> Xmas{"Played this year?<br/>(localStorage)"}
  Xmas -- no --> PlayX["Play Christmas scene once"]
  Season -- "31 Dec" --> Count["Timer to local midnight"]
  Count --> Last10["Last 10 s: full-screen countdown"]
  Last10 --> PlayNY["Fireworks: Happy New Year <year>"]
  Season -- "1–2 Jan" --> NYcheck{"Played this year?"}
  NYcheck -- no --> PlayNY2["Play New Year scene once"]
  Snow --> Banner["Banner ▶ plays the scene,<br/>✕ hides it for the day"]
```

To preview while developing, add `?festive=christmas`, `?festive=newyear` or `?festive=countdown` to the address.

### Ludo

Two players, standard rules: a 6 to leave the yard, captures send a token back (except on the 8 starred safe squares), an exact roll to get home, another turn after a 6, a capture or a token reaching home, and three 6s in a row lose the turn. When only one move is possible the server makes it for you.

The rules live in `server/src/services/ludo.ts` as pure functions with unit tests. **The browser never decides anything:** the server rolls the dice with `crypto.randomInt`, checks every move and saves the result only if nobody else changed the game in between (`state.seq` must still match).

```mermaid
sequenceDiagram
  autonumber
  participant A as Inviter
  participant S as Server
  participant DB as MongoDB
  participant B as Invitee

  A->>S: POST /api/games {conversationId}
  S->>DB: Game {players: [A, B], status: invited}
  S-->>A: game card message (message:new)
  S-->>B: game card message (message:new)
  B->>S: POST /api/games/:id/accept
  S->>S: newGame(random first player)
  S->>DB: status: active, state
  S-->>A: game:state (opens the board)
  S-->>B: game:state
  loop each turn
    A->>S: POST /:id/roll
    S->>S: dice = randomInt(1, 6), apply rules
    S->>DB: save if state.seq unchanged
    S-->>A: game:state {events: roll, move…}
    S-->>B: game:state
    Note over A,B: Both boards animate the events:<br/>dice tumble, token steps square by square, captures pop
    opt several tokens can move
      A->>S: POST /:id/move {token}
    end
  end
  S->>DB: status: finished, winner
  S-->>A: game:state (🏆)
  S-->>B: game:state
```

### GIFs: search and make your own

- **Search:** the browser calls `GET /api/gifs?kind=gifs|stickers&q=`. The server adds the KLIPY key (from `KLIPY_API_KEY`), asks KLIPY, keeps only links to `static*.klipy.com`, and caches results for 30 minutes (a testing key allows 100 requests an hour). A sent GIF is a `type: "gif"` message that points at KLIPY's CDN; nothing is copied to S3. The server rejects any GIF link that isn't on KLIPY's CDN.
- **Make a GIF:** entirely in the browser. The camera records 2 seconds at 12.5 frames a second (optionally played back and forth as a boomerang), or 1–8 photos become a cross-fading slideshow. A caption is drawn on each frame and `gifenc` encodes a 320 × 320 GIF (about 0.3 MB). It is then sent like any photo: presigned upload to S3, then a normal `image` message.

### Message effects

`client/src/components/effects/wordEffects.ts` matches phrases such as "happy birthday", "congrats", "love you", "happy new year", "merry christmas", "good night" and "haha". The effect plays full-screen for the sender when they send, and for the receiver when the message arrives while they're looking at that chat. A ✨ next to the message plays it again. It is all in the browser (nothing is stored), and it can be switched off under Appearance → Message effects.

---

## 14. Client state

The Redux store is the single source of truth. Components read it through memoised selectors and change it only through actions and thunks.

```mermaid
flowchart LR
  subgraph Store["Redux store"]
    auth["auth<br/>token, me, status"]
    conv["conversations<br/>entity adapter, activeId,<br/>typing, online, unread"]
    msgs["messages<br/>threads by chat (items, hasMore),<br/>replyDrafts"]
    games["games<br/>by id, open game, busy"]
    ui["ui<br/>call, image viewer,<br/>playing moment"]
    settings["settings<br/>theme mode, accent, festive"]
    watch["watch<br/>sessions by chat, openFor"]
  end

  Thunks["chatThunks<br/>openConversation, loadOlder, findMessage,<br/>sendText, sendImage, sendMoment,<br/>toggleReaction, retryMessage, startCall …"]
  API["api.ts (fetch + JWT)"]
  SockMW["socketMiddleware"]
  Server(("Server"))

  Components["React components"] -- dispatch --> Thunks
  Components -- "useAppSelector" --> Store
  Thunks --> API --> Server
  Thunks -- actions --> Store
  Server -- events --> SockMW -- actions --> Store
  Thunks -- "emit (typing, call, watch)" --> SockMW --> Server
  settings -- "data-theme / data-accent" --> HTML["&lt;html&gt; CSS variables"]
```

The theme is saved to `localStorage` for an instant, flash-free start, and to the account (`PATCH /api/users/me`) so it follows the person to other devices.

---

## 15. Data model

```mermaid
erDiagram
  USER ||--o{ CONVERSATION : "participates in (2)"
  CONVERSATION ||--o{ MESSAGE : contains
  USER ||--o{ MESSAGE : sends
  CONVERSATION ||--o{ GAME : "has"
  GAME ||--|| MESSAGE : "shown as a card in" 
  MESSAGE |o--o{ MESSAGE : "replyTo"
  OTP }o..|| USER : "proves ownership of email/phone"

  USER {
    ObjectId _id
    string email "unique, sparse, lower-case"
    string phone "unique, sparse, E.164"
    string name "max 60"
    string about "max 140"
    string avatarKey "S3 key"
    date lastSeenAt
    object theme "mode, accent"
  }
  OTP {
    string identifier "unique"
    string codeHash "HMAC-SHA256"
    number attempts "max 5"
    date expiresAt "TTL index"
  }
  CONVERSATION {
    ObjectId _id
    ObjectId[] participants
    string participantKey "sorted ids, unique = one chat per pair"
    object lastMessage "type, text, sender, createdAt"
    date lastMessageAt "indexed"
    map lastReadAt "userId to date"
  }
  GAME {
    ObjectId _id
    ObjectId conversation
    string kind "ludo"
    ObjectId[] players "0 = inviter"
    string status "invited | active | finished | declined | cancelled"
    object state "tokens, turn, dice, movable, events, seq"
    ObjectId winner
    ObjectId message "the chat card"
  }
  MESSAGE {
    ObjectId _id
    ObjectId conversation
    ObjectId sender
    string type "text | image | moment | gif | game"
    string text "max 4000"
    object image "key, contentType, width, height"
    string clientId "dedupe optimistic sends"
    ObjectId replyTo
    array reactions "userId, emoji"
    object moment "kind, text, imageKey, html"
    date createdAt
  }
```

**Indexes**

| Collection | Index | Used for |
| --- | --- | --- |
| users | `email` unique sparse, `phone` unique sparse | sign-in and "new chat" lookup |
| otps | `identifier` unique, `expiresAt` TTL | one live code per identifier, auto-delete |
| conversations | `participantKey` unique | at most one chat per pair of people |
| conversations | `{participants: 1, lastMessageAt: -1}` | chat list, newest first |
| messages | `{conversation: 1, createdAt: -1}` | paged history |
| games | `{conversation: 1, status: 1}` | "is a game already going in this chat?" |

---

## 16. API reference

All routes are under `/api`. Every route except sign-in, health and local upload needs `Authorization: Bearer <JWT>`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Health check (also reports the storage driver) |
| POST | `/auth/request-otp` | Send a sign-in code to a phone or email |
| POST | `/auth/verify-otp` | Check the code; returns `{token, user}` |
| GET | `/auth/me` | Current user |
| PATCH | `/users/me` | Update name, about, avatar, theme; sends `user:updated` |
| GET | `/users/lookup?identifier=` | Find a person by phone or email to start a chat |
| GET | `/conversations` | Chat list with last message and unread count |
| POST | `/conversations` | Open (or create) the chat with a user |
| GET | `/conversations/:id/messages?before=` | Messages before a time (40 by default), plus `hasMore` |
| POST | `/conversations/:id/messages` | Send text, photo or moment; sends `message:new` |
| PUT | `/conversations/:id/messages/:messageId/reaction` | Toggle a reaction; sends `message:reaction` |
| POST | `/conversations/:id/read` | Mark as read; sends `conversation:read` |
| POST | `/uploads/presign` | Get a presigned upload for a photo |
| POST | `/uploads/local` | Upload target when storage is local |
| GET | `/ai/status` | Whether this user may create AI moments |
| POST | `/ai/moment-scene` | Generate a sanitised AI scene (allow-listed users) |
| GET | `/gifs/status` | Whether GIF search is set up |
| GET | `/gifs?kind=&q=&page=` | Trending or search results from KLIPY (cached) |
| POST | `/games` | Invite to Ludo; posts a game card into the chat |
| GET | `/games/:id` | A game's current state |
| POST | `/games/:id/accept` · `/decline` | Answer (or withdraw) an invite |
| POST | `/games/:id/roll` · `/move` · `/resign` | Play; sends `game:state` to both players |
| GET | `/media/*key?exp=&sig=` | Signed photo links when storage is local (not under `/api`) |

---

## 17. Socket events

Every socket joins the room `user:<userId>`. A call joins `call:<conversationId>` as well.

| Direction | Event | Payload | Meaning |
| --- | --- | --- | --- |
| server → client | `message:new` | `{message, conversation}` | A message was sent in one of your chats |
| server → client | `message:reaction` | `{conversationId, messageId, reactions}` | Reactions changed |
| server → client | `conversation:read` | `{conversationId, readAt}` | The other person read up to this time |
| server → client | `user:updated` | `User` | Someone you chat with changed their profile |
| both ways | `typing` | `{conversationId, isTyping}` | Typing indicator |
| server → client | `presence` | `{userId, online, lastSeenAt}` | Online / last seen |
| both ways | `call:invite` | `{conversationId, from}` | Incoming call |
| client → server | `call:join` / `call:leave` | `conversationId` | Enter or leave the call room |
| server → client | `call:peers` / `call:peer-joined` / `call:peer-left` | ids | Who is in the call |
| both ways | `call:signal` | `{to/from, data}` | WebRTC offer, answer, ICE candidate |
| server → client | `call:error` | message | Not allowed to join |
| client → server | `watch:start` / `watch:control` / `watch:get` / `watch:end` | `{conversationId, …}` | Watch-together controls |
| server → client | `watch:state` / `watch:ended` / `watch:error` | session state | Watch-together sync |
| server → client | `game:state` | `Game` | A game changed (invite answered, dice rolled, token moved, game over) |

Every event that names a conversation is checked on the server: the sender must be one of its participants.

---

## 18. Security

| Area | Measure |
| --- | --- |
| Sign-in | One-time codes, stored only as an HMAC, expire after 5 minutes, 5 attempts, 30 s resend cooldown, IP rate limits |
| Sessions | JWT signed with `JWT_SECRET` (7 days), required for REST and for the socket handshake |
| Access | Every conversation route and socket event checks that the user is a participant |
| Photos | Private bucket; short-lived presigned upload and view links; type and size checked (≤ 10 MB); keys are tied to the uploader |
| Input | JSON body ≤ 100 KB; text ≤ 4000 characters; enums for type, emoji and moment kind |
| Games | Dice rolled on the server; every move checked against the rules; saves are refused if the game changed in between |
| GIFs | KLIPY key only on the server; only `https://static*.klipy.com` links accepted in messages |
| AI moments | Allow-list in `.env`, hourly rate limit, HTML sanitised twice (on generate and on send), played in `<iframe sandbox="">` with a strict CSP |
| Secrets | Only in `server/.env` (git-ignored); the logger redacts tokens, secrets and keys |
| Transport | Caddy provides HTTPS automatically (browsers require it for the camera); WebRTC media is always encrypted |
| CORS | Only the origins in `CLIENT_ORIGIN` |

---

## 19. Build and deployment

```mermaid
flowchart LR
  Dev["git push"] --> CI["GitHub Actions: CI"]
  CI --> SJob["server: npm ci, typecheck, build"]
  CI --> CJob["client: npm ci, lint, test, build"]
  CI --> DJob["docker: build image"]

  Main["push to main / manual run"] --> Deploy["GitHub Actions: Deploy"]
  Deploy --> Img["Build image → push to ghcr.io"]
  Img --> Copy["scp docker-compose.yml to the server"]
  Copy --> SSH["ssh: docker compose pull app<br/>docker compose up -d"]

  subgraph Server["Production server (Docker Compose)"]
    Caddy2["caddy :80/:443<br/>HTTPS for DOMAIN"] --> App["app :5000<br/>Node + built client"]
    App --> Mongo2[("mongo:7<br/>volume mongo-data")]
    App --> Up[("volume uploads<br/>(local storage only)")]
  end
  SSH --> Server
  App --> S3b[("S3 bucket")]
```

The Dockerfile has several stages. It builds the client and the server, then copies only the compiled output and production dependencies into a small Node image, so one container serves the website, the API and the sockets.

**Main settings** (in `server/.env`; see `server/.env.example`):
`MONGO_URI`, `JWT_SECRET`, `CLIENT_ORIGIN`, `STORAGE_DRIVER` (`s3` or `local`), `S3_BUCKET`, `AWS_REGION`, the AWS keys, `MAX_IMAGE_MB`, the `BREVO_*` / `SMTP_*` / `TWILIO_*` settings, `GEMINI_API_KEY`, `GEMINI_MODEL`, `AI_MOMENT_EMAILS`, `AI_MOMENTS_PER_HOUR`, `KLIPY_API_KEY`, `KLIPY_CACHE_MINUTES`, and the logging level.

---

## 20. Scaling

The app runs as one server process today. This is what changes as it grows:

| When | Change |
| --- | --- |
| More than one server process | Add the [Socket.IO Redis adapter](https://socket.io/docs/v4/redis-adapter/) so `user:<id>` rooms work across processes; use sticky sessions at the load balancer |
| Same | Move in-memory state (`presence.ts` connection counts, `watch.ts` sessions) to Redis |
| Same | Replace the per-process rate limiter store with Redis |
| Many photos | Put CloudFront in front of the bucket and keep signed links |
| Calls failing on mobile networks | Add a TURN server (for example coturn) |
| Group calls of more than about 4 people | Move from peer-to-peer mesh to an SFU (for example LiveKit or mediasoup) |
| Large message history | Already paged and indexed; consider archiving very old messages |
| Offline notifications | Add Web Push for `message:new` when the user has no open socket |
| Database | MongoDB replica set (or Atlas) for failover and backups |
