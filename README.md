# LiveChat

LiveChat is a browser-based, real-time chat application. It combines a Next.js
client with an Express API and Socket.IO server. PostgreSQL stores application
data through Prisma; Supabase Storage handles chat attachments.

## Try it

The live app is available at [live-chat-neon.vercel.app](https://live-chat-neon.vercel.app).

## Screenshots

These screenshots were captured from the live app. The chat screenshot has
room names, IDs, and message contents hidden for privacy.

### Login

![LiveChat login screen](docs/screenshots/login.png)

### Register

![LiveChat registration screen](docs/screenshots/register.png)

### Chat

![LiveChat chat interface with private content redacted](docs/screenshots/chat-redacted.png)

## Features

- Account registration and login by email or username.
- Short-lived access tokens and optional, rotating refresh-token cookies for
  remembered sessions.
- Real-time private and group rooms, with pending private-chat requests.
- Message history, edits, read receipts, typing indicators, and member roles.
- File attachments uploaded directly to Supabase Storage using signed URLs
  (maximum 10 MB per file).
- Per-user AI assistant rooms with streamed Gemini responses and supported
  image, audio, video, text, and PDF attachments.
- WebRTC audio/video calls, group calls, camera and microphone controls, and
  screen sharing. Socket.IO carries call signaling; media is handled by WebRTC.
- Optional browser push notifications for new room messages.
- Responsive chat interface and reconnect-aware Socket.IO sessions.

## Architecture

```mermaid
flowchart LR
  Browser["Browser / Next.js UI<br/>localhost:5173"]
  API["Express + Socket.IO API<br/>localhost:3000"]
  DB[("PostgreSQL<br/>Prisma")]
  Storage["Supabase Storage"]
  Gemini["Google Gemini API"]
  Push["Browser Push Service"]
  Peer["Other browser peers<br/>WebRTC media"]

  Browser -->|"REST through Next.js rewrite"| API
  Browser <-->|"authenticated Socket.IO"| API
  API <-->|"Prisma"| DB
  Browser -->|"signed file upload"| Storage
  API -->|"signed URLs / verification"| Storage
  API <-->|"AI prompts / streamed response"| Gemini
  API -->|"Web Push"| Push
  Browser <-->|"WebRTC signaling via Socket.IO;<br/>media via WebRTC"| Peer
```

### Main pieces

| Directory | Responsibility |
| --- | --- |
| `ui/` | Next.js 16 / React 19 interface, auth forms, chat UI, state, HTTP client, Socket.IO client, WebRTC hooks |
| `api/` | Express API, authentication, user/storage endpoints, room and message services, Socket.IO handlers |
| `api/prisma/schema.prisma` | PostgreSQL data model |
| `api/prisma/migrations/` | Checked-in database migrations |

The UI runs on port `5173` in development. Its `/api/*` requests are rewritten
to the backend, while the Socket.IO client connects directly to the configured
backend URL.

## Requirements

- Node.js 20.9 or newer (required by the Next.js 16 client).
- npm.
- PostgreSQL.
- A Supabase project with Storage enabled.
- A Google Gemini API key to use AI rooms.
- VAPID keys for browser push notifications.

## Local setup

### 1. Configure the API

Create `api/.env`:

```dotenv
# PostgreSQL connection string used by Prisma and the pg adapter
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/livechat?schema=public"

# Use a long, random secret; do not commit this file
JWT_SECRET="replace-with-a-long-random-secret"

# The browser origin allowed by Express and Socket.IO
UI_ORIGIN="http://localhost:5173"

# Optional; defaults to 3000 (BACKEND_PORT is also accepted as a fallback)
PORT=3000

# Supabase project URL and server-only secret/service-role key
SUPABASE_URL="https://YOUR_PROJECT.supabase.co"
SUPABASE_SECRET_KEY="replace-with-your-supabase-secret-key"
# Optional; defaults to chat-attachments
SUPABASE_STORAGE_BUCKET="chat-attachments"

# Used by AI assistant rooms
GEMINI_API_KEY="replace-with-your-gemini-api-key"

# Used for browser push notifications
VAPID_PUBLIC_KEY="replace-with-vapid-public-key"
VAPID_PRIVATE_KEY="replace-with-vapid-private-key"
```

Create the `chat-attachments` bucket in Supabase Storage (or set
`SUPABASE_STORAGE_BUCKET` to an existing bucket). Keep the Supabase secret key,
JWT secret, and VAPID private key on the server only.

Install dependencies, generate the Prisma client, and apply migrations:

```bash
cd api
npm install
npm run db:generate
npm run db:migrate:deploy
```

If you need to generate VAPID keys, run this from `api/` after installing its
dependencies:

```bash
npx web-push generate-vapid-keys
```

`db:migrate:deploy` applies the migrations committed under `api/prisma/migrations`.
For a local schema-development workflow, use `npx prisma migrate dev` from `api/`
after updating the Prisma schema.

### 2. Configure and run the UI

Create `ui/.env.local`:

```dotenv
# Used for both Socket.IO and the Next.js /api rewrite destination
NEXT_PUBLIC_BACKEND_URL="http://localhost:3000"

# Public Web Push key (must match VAPID_PUBLIC_KEY in api/.env)
NEXT_PUBLIC_VAPID_PUBLIC_KEY="replace-with-vapid-public-key"
```

Then start the UI in a second terminal:

```bash
cd ui
npm install
npm run dev
```

Start the API in the first terminal:

```bash
cd api
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The root route redirects
to `/login` or `/chat` based on the login cookie. Check
[http://localhost:3000/health](http://localhost:3000/health) for API and
database health.

## Environment variables

| Variable | App | Required | Purpose |
| --- | --- | :---: | --- |
| `DATABASE_URL` | API | Yes | PostgreSQL connection used by Prisma |
| `JWT_SECRET` | API | Yes | Signs and verifies access tokens |
| `UI_ORIGIN` | API | Yes for deployed UI | Allowed CORS / Socket.IO browser origin; localhost `5173` is also allowed |
| `PORT` | API | No | API port; defaults to `3000` |
| `BACKEND_PORT` | API | No | Port fallback when `PORT` is unset |
| `SUPABASE_URL` | API | Yes | Supabase project URL |
| `SUPABASE_SECRET_KEY` | API | Yes | Server-side Supabase Storage access |
| `SUPABASE_STORAGE_BUCKET` | API | No | Storage bucket; defaults to `chat-attachments` |
| `GEMINI_API_KEY` | API | AI feature | Gemini API access for AI rooms |
| `VAPID_PUBLIC_KEY` | API | Push feature | Public Web Push key |
| `VAPID_PRIVATE_KEY` | API | Push feature | Private Web Push key |
| `NEXT_PUBLIC_BACKEND_URL` | UI | No locally | API origin for Socket.IO and `/api` rewrites; defaults to `http://localhost:3000` |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | UI | Push feature | Public Web Push key; must match `VAPID_PUBLIC_KEY` on the API |

Use HTTPS and set `UI_ORIGIN` and `NEXT_PUBLIC_BACKEND_URL` to the real
deployment origins in production. Refresh cookies are configured as `Secure`
and `SameSite=None` in production.

## Application/API reference

The UI calls the REST API through its `/api` rewrite. Protected endpoints
require an `Authorization: Bearer <access-token>` header; refresh-token state is
stored in an HTTP-only cookie.

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Checks API availability and database connectivity |
| `POST` | `/api/auth/register` | Public | Registers an account |
| `POST` | `/api/auth/login` | Public | Logs in using email or username |
| `POST` | `/api/auth/refresh` | Refresh cookie | Rotates the refresh token and returns a new access token |
| `POST` | `/api/auth/logout` | Refresh cookie | Revokes the refresh token and clears auth cookies |
| `GET` | `/api/user/me` | Authenticated | Returns the signed-in user's profile |
| `POST` | `/api/user/push/subscribe` | Authenticated | Saves a browser push subscription |
| `POST` | `/api/storage/rooms/:roomId/attachments/upload-urls` | Authenticated room member | Creates a signed upload URL for a room attachment |

Room operations and messaging use Socket.IO rather than REST endpoints.

### Socket.IO events

Socket connections authenticate with the access token in the Socket.IO
handshake `auth.token` field. The server joins the user's personal socket room
and their active chat rooms.

| Area | Client-to-server events |
| --- | --- |
| Rooms | `get_my_active_rooms`, `create_new_room`, `join_room`, `leave_room`, `start_private_chat`, `accept_request`, `kick_user`, `promote_user`, `demote_user` |
| Messages | `chat_message`, `edit_message`, `read_message`, `typing`, `fetch_history` |
| AI | `stop_ai_stream` |
| Calls | `call_offer`, `call_answer`, `ice_candidate`, `join_group_call`, `end_call`, `check_active_call`, `rejoin_call_offer` |

The server broadcasts corresponding room/member and message updates, including
`chat_message`, `message_edited`, `messages_read`, `typing`, `join_room`,
`update_room`, and private-chat request events. AI replies stream through
`ai_stream_start`, `ai_stream_chunk`, and `ai_stream_end` (or an error/abort
event). Call signaling and lifecycle events include `receive_call_offer`,
`receive_call_answer`, `receive_ice_candidate`, `group_call_started`,
`user_left_call`, and `call_ended`.

Socket event payloads are defined alongside their handlers in
`api/src/sockets/` and the UI hooks in `ui/src/hooks/`.

## Data model

The Prisma schema is the source of truth. This diagram shows the main stored
entities and relationships; `Message.senderId` is deliberately not a foreign
key so system and AI messages can be represented.

```mermaid
erDiagram
  User ||--o{ PushSubscription : owns
  User ||--o{ UserDevice : uses
  User ||--o{ RefreshToken : has
  User ||--o{ RoomMember : joins
  Room ||--o{ RoomMember : contains
  Room ||--o{ Message : contains
  Room ||--o{ Attachment : stores
  User ||--o{ Attachment : uploads
  Message o|--o{ Attachment : includes

  User {
    string id PK
    string email UK
    string username UK
    string password
    datetime dateOfBirth
    enum status
    datetime createdAt
    datetime updatedAt
  }
  PushSubscription {
    string id PK
    string endpoint UK
    string p256dh
    string auth
    string userId FK
    datetime createdAt
  }
  UserDevice {
    string id PK
    string userId FK
    string deviceId
    string deviceName
    string os
    datetime lastActiveAt
    datetime createdAt
  }
  RefreshToken {
    string id PK
    string token UK
    string userId FK
    string deviceId
    datetime expiresAt
    datetime createdAt
    datetime updatedAt
  }
  Room {
    string id PK
    string name
    enum type
    enum status
    datetime createdAt
    datetime updatedAt
  }
  RoomMember {
    string id PK
    string userId FK
    string roomId FK
    enum role
    boolean isTyping
    datetime createdAt
  }
  Message {
    string id PK
    string roomId FK
    string senderId
    string username
    string message
    string_array userIdRead
    boolean isAi
    boolean isEdited
    datetime createdAt
    datetime updatedAt
  }
  Attachment {
    string id PK
    string blobName UK
    string fileName
    string mimeType
    int size
    enum status
    string messageId FK
    string roomId FK
    string uploaderId FK
    datetime createdAt
    datetime updatedAt
  }
```

Key enums:

- `RoomType`: `PRIVATE`, `GROUP`, `AI`
- `RoomStatus`: `PENDING`, `ACTIVE`, `DELETED`
- `Role`: `MEMBER`, `ADMIN`, `OWNER`
- `UserStatus`: `OFFLINE`, `ONLINE`
- `AttachmentStatus`: `PENDING`, `ATTACHED`, `DELETING`

Each user gets a personal room and an AI room when their Socket.IO session
initializes. `RoomMember` has a unique `(userId, roomId)` pair; a user's device
and refresh-token records are also unique per `(userId, deviceId)`.

## Scripts

### API (`api/`)

| Command | Description |
| --- | --- |
| `npm run dev` | Runs the API with `tsx watch` |
| `npm run build` | Generates Prisma Client and compiles TypeScript to `dist/` |
| `npm start` | Starts the compiled API |
| `npm run db:generate` | Generates Prisma Client |
| `npm run db:migrate:deploy` | Applies checked-in migrations |

### UI (`ui/`)

| Command | Description |
| --- | --- |
| `npm run dev` | Starts Next.js on port `5173` |
| `npm run build` | Creates a production Next.js build |
| `npm start` | Serves the production build |
| `npm run lint` | Runs ESLint |

## Production notes

1. Provision PostgreSQL, Supabase Storage, and the required API keys.
2. Set the environment variables for the API and UI in the hosting platforms;
   never expose server-only secrets in `NEXT_PUBLIC_*` variables.
3. Run `npm run db:migrate:deploy` from `api/` as part of deployment.
4. Build and start the API (`npm run build`, then `npm start`), and build/start
   the UI (`npm run build`, then `npm start`).
5. Configure CORS with the exact deployed UI origin. Use HTTPS for browser
   cookies, Web Push, camera/microphone permissions, and robust WebRTC use.
6. Configure appropriate ICE/STUN/TURN infrastructure if WebRTC calls must work
   across restrictive networks; the application implements signaling and
   browser peer connections, but does not configure a TURN service.

The API also applies Helmet headers, limits failed auth attempts, limits
attachment URL requests, validates request payloads, and requires authenticated
Socket.IO connections.

### Free-tier deployment heads-up

The app can be tried on free plans, but those plans are best treated as a demo
environment, not as dependable production hosting. Limits and pricing change;
check the provider pages before deploying:

- **Render (API):** a Free web service sleeps after 15 minutes without inbound
  traffic and can take about a minute to wake. This means the first visit or
  Socket.IO reconnect may appear stalled. Free services can restart and have
  ephemeral local filesystems, so do not store uploads or durable data on disk.
  Render's Free Postgres is limited to 1 GB, has no backups, and expires 30 days
  after creation; after a further 14-day upgrade grace period, it is deleted.
  Render also applies shared monthly free-instance-hour and bandwidth/build
  limits; check usage and billing settings to avoid interruption or unexpected
  charges. See [Render's free service limits](https://render.com/docs/free)
  and [pricing](https://render.com/pricing).
- **Vercel (UI):** the Hobby plan has monthly usage caps. Exceeding some caps
  can pause the affected feature or team until the limit resets; Pro has
  usage-based charges beyond included usage. This repo's Vercel deployment
  should host the Next.js UI. Although Vercel now supports WebSockets in
  Functions, moving this API there is not a drop-in deployment: this app uses
  an Express/Socket.IO server and in-memory state for calls and AI streams, so
  a serverless/multi-instance setup needs additional adaptation and shared
  state. See [Vercel Hobby limits](https://vercel.com/docs/plans/hobby),
  [fair-use guidance](https://vercel.com/docs/limits/fair-use-guidelines), and
  [WebSocket documentation](https://vercel.com/docs/functions/websockets).
- **Supabase (Storage and optionally Postgres):** the Free plan currently
  includes 1 GB of file storage, 5 GB of egress, and 500 MB of database
  capacity; Free projects pause after one week of inactivity. A paused or
  quota-limited project can interrupt file uploads, downloads, or database
  access. Free also does not include automatic database backups, so keep
  independent backups before relying on any stored conversations or accounts.
  See [Supabase pricing and quotas](https://supabase.com/pricing).

For a public or production instance, budget for always-on API compute, durable
PostgreSQL with backups, and enough object-storage/egress capacity. Do not treat
free-tier databases as backups or as the only copy of user data.

## Troubleshooting

- **Cannot connect to API:** confirm the API is listening on port `3000`, then
  check `NEXT_PUBLIC_BACKEND_URL` and `UI_ORIGIN`.
- **Database is unhealthy:** verify `DATABASE_URL`, network access, and that
  `npm run db:migrate:deploy` has completed.
- **Attachment upload fails:** check the Supabase URL/key, bucket name, bucket
  availability, and the 10 MB per-file limit.
- **AI room does not answer:** confirm `GEMINI_API_KEY` is configured and
  available to the API.
- **Push notifications do not arrive:** check browser notification permission,
  VAPID key configuration, and that the browser subscription was saved.
- **Calls cannot connect:** allow camera/microphone access and verify network
  connectivity; restrictive NAT/firewall environments may require TURN.
