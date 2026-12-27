# Software Requirements Specification (SRS)

## Krikbuzz Live — Real-Time Cricket Match Centre with AI

**Document Version:** 1.0  
**Date:** 2026-12-22  
**Status:** Draft for Review  
**Source Specification:** [problem-statement.md](./problem-statement.md)

> **Notation on Requirements vs. Assumptions:**  
> Requirements derived directly from `docs/problem-statement.md` are marked as **Original Requirement**. Any supplementary product, UX, schema, or operational decisions introduced to make the specification actionable for engineering are explicitly marked as **Proposed Assumption**.

---

## 1. Project Introduction

**Krikbuzz Live** is a full-stack, real-time, mobile-first cricket match centre enhanced with AI capabilities. It enables cricket fans to follow live ball-by-ball match action, participate in over-by-over run predictions with a live leaderboard, engage in moderated real-time fan chat, read AI-generated ball commentary, and ask natural-language questions grounded strictly in persisted match data.

### 1.1 Technology Stack

| Layer / Component                    | Selected Technology             |
| :----------------------------------- | :------------------------------ |
| Frontend Framework                   | React + Vite                    |
| Styling                              | Tailwind CSS                    |
| Programming Language                 | JavaScript (Frontend & Backend) |
| Backend Runtime & Framework          | Node.js + Express               |
| Database                             | PostgreSQL                      |
| ORM                                  | Prisma                          |
| Real-Time Transport                  | Native WebSockets (`ws`)        |
| Authentication & Password Hashing    | JWT (`jsonwebtoken`) + `bcrypt` |
| Request Validation                   | Zod                             |
| AI Provider                          | Gemini API                      |
| Future Scaling / Pub-Sub             | Redis (Redis Pub/Sub)           |
| Automated Unit & Integration Testing | Vitest + Supertest              |
| End-to-End Browser Testing           | Playwright                      |
| CI/CD                                | GitHub Actions                  |

---

## 2. Problem Statement

Cricket fans in India and globally predominantly follow live matches on mobile devices, with millions of concurrent users viewing the same match screen simultaneously. Traditional polling-based or unbuffered live score applications suffer from stale updates, lost deliveries during transient mobile network drops, and passive viewing experiences.

Krikbuzz Live addresses these challenges by providing:

1. Sub-second real-time score and delivery fan-out over WebSockets.
2. Deterministic, ordered replay of missed deliveries upon client reconnection using persistent sequence numbers.
3. Interactive fan engagement through locked over-by-over predictions, live leaderboards, and rate-limited, AI-moderated fan chat.
4. Non-blocking AI ball commentary and strictly database-grounded match Q&A ("Ask the match") that avoids hallucinating statistics.
5. An always-live, self-sustaining `demo` match simulator so the platform can be experienced and tested continuously.

---

## 3. Project Objectives

- **OBJ-1 (Sub-Second Real-Time Delivery):** Broadcast every cricket delivery to all connected match clients (validated at 50+ concurrent clients) within 1 second of persistence.
- **OBJ-2 (Zero-Loss Reconnection):** Guarantee ordered replay of missed balls when a client reconnects with its last received sequence number (`since=<seq>`).
- **OBJ-3 (Data-Accurate Scoreboard):** Maintain ball-accurate match totals (runs, wickets, legal-ball overs, and run rate) backed by PostgreSQL + Prisma.
- **OBJ-4 (Fair Interactive Engagement):** Enforce server-side prediction locking, single-prediction-per-over constraints, accurate scoring (10 / 3 / 0 points), and chat rate limiting (5 messages per 10 seconds per user).
- **OBJ-5 (Safe & Grounded AI):** Deliver non-blocking AI commentary per ball, block abusive chat messages (HTTP 422), and answer user match queries strictly from stored database records.
- **OBJ-6 (Mobile-First Accessibility & Quality):** Provide a responsive, accessible UI with proper loading, empty, and error states, verified by automated unit, contract, and E2E tests in CI.

---

## 4. Project Scope

### 4.1 In Scope (Mandatory & Optional)

- **Mandatory Core (M1–M7):** Authentication and role-based access control (`fan`, `admin`), live sequenced ball feed and scorecard, WebSocket fan-out and ordered reconnect replay, over predictions and leaderboard, rate-limited and AI-moderated fan chat, non-blocking AI commentary, database-grounded "Ask the match", always-live `demo` match simulator, and responsive/accessible mobile-first UI.
- **Good-to-Have (G1–G2):** Multi-instance WebSocket scaling via Redis Pub/Sub (`G1`) and AI-generated innings summary with 3 highlights (`G2`).
- **Bonus Features:** Push notifications for wickets, offline-capable scorecard PWA, and voice input for "Ask the match".

### 4.2 Out of Scope

Features explicitly excluded from this release are documented in **Section 19 (Out-of-Scope Features)**.

---

## 5. Intended Users

1. **Cricket Fans (Mobile & Desktop):** Primary consumers who watch live ball-by-ball updates, place over predictions, compete on the leaderboard, chat with other fans, and query match stats via "Ask the match".
2. **Match / Platform Administrators:** Privileged users responsible for triggering or managing match simulations (`POST /api/matches/:id/simulate`) and overseeing match operations.
3. **Automated Evaluators / QA Engineers:** Test suites (Vitest, Supertest, Playwright) verifying API contracts, WebSocket latency, reconnect replay, and UI behavior.

---

## 6. User Roles and Permissions

| Role                                              | Description                                          | Permitted Actions                                                                                                                                                                                                                                                                                     | Restricted Actions                                                                                                   |
| :------------------------------------------------ | :--------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------- |
| **`fan`** _(Default)_                             | Authenticated standard user (`Original Requirement`) | - Sign up and log in<br>- View matches, live scoreboard, ball feed, and leaderboard<br>- Connect to `/ws` for live updates and replay<br>- Submit predictions (`0-5`, `6-10`, `11+`) before an over starts<br>- Post chat messages (subject to rate limit & AI moderation)<br>- Query "Ask the match" | - Cannot invoke `POST /api/matches/:id/simulate` (receives HTTP 403 Forbidden)                                       |
| **`admin`**                                       | Privileged operator (`Original Requirement`)         | - All `fan` permissions<br>- Invoke `POST /api/matches/:id/simulate` to trigger/control match delivery simulation                                                                                                                                                                                     | - Cannot bypass core data integrity rules (e.g., sequence monotonicity)                                              |
| **Unauthenticated Guest** _(Proposed Assumption)_ | Visitor without a valid JWT                          | - `GET /api/health`<br>- `POST /api/auth/signup`, `POST /api/auth/login`<br>- Read-only public match viewing (`GET /api/matches`, `GET /api/matches/:id/balls`, `GET /api/matches/:id/leaderboard`, `/ws` read stream) _(Proposed Assumption — see Section 13)_                                       | - Cannot submit predictions, post chat messages, ask match questions, or trigger simulations (HTTP 401 Unauthorized) |

---

## 7. Functional Requirements

### 7.1 Authentication & Authorization (M1)

| ID         | Requirement                                                                                                                                                                                                                                                                 | Classification | Origin                                                             |
| :--------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------- | :----------------------------------------------------------------- |
| **FR-001** | The system shall provide `POST /api/auth/signup` accepting `{ email, password, name }`, validating inputs with Zod, hashing passwords with `bcrypt`, persisting the user with default role `fan`, and returning HTTP 201 (or 200) with `{ "token": "...", "user": {...} }`. | Mandatory (M1) | Original Requirement (HTTP 201 & Zod details: Proposed Assumption) |
| **FR-002** | The system shall provide `POST /api/auth/login` accepting `{ email, password }`, verifying credentials against the stored `bcrypt` hash, and returning `{ "token": "...", "user": {...} }` with a signed JWT.                                                               | Mandatory (M1) | Original Requirement                                               |
| **FR-003** | The backend shall authenticate protected endpoints using `Authorization: Bearer <token>` and enforce `fan` and `admin` roles on the server.                                                                                                                                 | Mandatory (M1) | Original Requirement                                               |
| **FR-004** | The system shall restrict `POST /api/matches/:id/simulate` exclusively to users with the `admin` role, returning HTTP 403 Forbidden for `fan` users and HTTP 401 Unauthorized for unauthenticated requests.                                                                 | Mandatory (M1) | Original Requirement (401/403 codes: Proposed Assumption)          |
| **FR-005** | The system shall reject duplicate email registrations during signup with HTTP 409 Conflict and invalid credentials during login with HTTP 401 Unauthorized.                                                                                                                 | Mandatory (M1) | Proposed Assumption                                                |

### 7.2 Live Match Feed, Simulator & Scoreboard (M2)

| ID         | Requirement                                                                                                                                                                                                           | Classification | Origin               |
| :--------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------- | :------------------- |
| **FR-006** | The system shall provide `GET /api/health` returning `{ "status": "ok" }` with HTTP 200.                                                                                                                              | Mandatory (M2) | Original Requirement |
| **FR-007** | The system shall provide `GET /api/matches` returning the list of available matches, including the always-live `demo` match.                                                                                          | Mandatory (M2) | Original Requirement |
| **FR-008** | Every delivery (ball) shall be persisted in PostgreSQL via Prisma with a strictly increasing integer sequence number (`seq`) scoped per match.                                                                        | Mandatory (M2) | Original Requirement |
| **FR-009** | The system shall compute and expose a ball-accurate scoreboard containing total runs, wickets lost, overs bowled (counting legal deliveries only—excluding wides and no-balls from ball count), and current run rate. | Mandatory (M2) | Original Requirement |
| **FR-010** | The system shall provide `GET /api/matches/:id/balls?since=<seq>` returning `{ "balls": [...] }` containing every persisted ball for match `:id` with `seq > since` in ascending `seq` order.                         | Mandatory (M2) | Original Requirement |
| **FR-011** | A built-in ball simulator shall drive an always-live match with ID `demo`, generating and persisting at least one delivery every 3 seconds and looping continuously forever.                                          | Mandatory (M2) | Original Requirement |
| **FR-012** | An `admin` user shall be able to trigger or advance match simulation via `POST /api/matches/:id/simulate`.                                                                                                            | Mandatory (M2) | Original Requirement |

### 7.3 Real-Time WebSocket Hub & Reconnect Replay (M3)

| ID         | Requirement                                                                                                                                                                                                                                  | Classification | Origin                                                                   |
| :--------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------- | :----------------------------------------------------------------------- |
| **FR-013** | The backend shall expose a native WebSocket (`ws`) endpoint at `/ws?matchId=<id>&since=<seq>`.                                                                                                                                               | Mandatory (M3) | Original Requirement                                                     |
| **FR-014** | Every live ball broadcast over WebSocket shall be a JSON message containing `"type": "ball"` and an increasing integer `"seq"`, along with delivery details and updated scoreboard state.                                                    | Mandatory (M3) | Original Requirement (scoreboard payload inclusion: Proposed Assumption) |
| **FR-015** | When a client connects or reconnects to `/ws?matchId=<id>&since=<seq>`, the server shall replay every missed ball (`ball.seq > since`) in ascending `seq` order before delivering any newly arriving live balls, without duplicates or gaps. | Mandatory (M3) | Original Requirement                                                     |
| **FR-016** | The WebSocket hub shall fan out every new ball to all connected subscribers of that `matchId` within 1 second of delivery creation.                                                                                                          | Mandatory (M3) | Original Requirement                                                     |

### 7.4 Over Predictions & Leaderboard (M4)

| ID         | Requirement                                                                                                                                                                                                                                              | Classification | Origin                                               |
| :--------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------- | :--------------------------------------------------- |
| **FR-017** | The system shall provide `POST /api/matches/:id/predictions` accepting `{ innings, over, bucket }` where `bucket` is one of `"0-5"`, `"6-10"`, or `"11+"` (validated via Zod).                                                                           | Mandatory (M4) | Original Requirement                                 |
| **FR-018** | A fan may submit at most one prediction per match, innings, and over; duplicate submissions for the same `(userId, matchId, innings, over)` shall be rejected (e.g., HTTP 409 Conflict).                                                                 | Mandatory (M4) | Original Requirement (HTTP 409: Proposed Assumption) |
| **FR-019** | Predictions for an over shall be locked as soon as that over starts (i.e., when the first ball of that over is bowled/persisted); any prediction submitted for a started or completed over shall be rejected (e.g., HTTP 400 or 409).                    | Mandatory (M4) | Original Requirement                                 |
| **FR-020** | Upon completion of an over, the system shall calculate actual runs scored in that over and score all predictions for that over: **10 points** for an exact bucket match, **3 points** for an adjacent ("next") bucket match, and **0 points** otherwise. | Mandatory (M4) | Original Requirement                                 |
| **FR-021** | The system shall provide `GET /api/matches/:id/leaderboard` returning ranked fan scores for the match, updating live after each over is scored.                                                                                                          | Mandatory (M4) | Original Requirement                                 |

### 7.5 Fan Chat, Rate Limiting & AI Moderation (M5)

| ID         | Requirement                                                                                                                                                                                                        | Classification | Origin                                               |
| :--------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------- | :--------------------------------------------------- |
| **FR-022** | The system shall provide `POST /api/matches/:id/chat` accepting `{ text }` (validated via Zod) to post a chat message to a match room and broadcast approved messages in real time to connected WebSocket clients. | Mandatory (M5) | Original Requirement                                 |
| **FR-023** | The system shall enforce a rate limit of **5 chat messages per 10 seconds per user**, rejecting excess requests with HTTP 429 Too Many Requests.                                                                   | Mandatory (M5) | Original Requirement (HTTP 429: Proposed Assumption) |
| **FR-024** | Every chat message shall pass through AI moderation (Gemini API) before persistence/broadcast; abusive, hateful, or harassing messages shall be blocked and return **HTTP 422 Unprocessable Entity**.              | Mandatory (M5) | Original Requirement                                 |

### 7.6 AI Commentary & "Ask the Match" (M6)

| ID         | Requirement                                                                                                                                                                                                                                                                           | Classification  | Origin               |
| :--------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :-------------- | :------------------- |
| **FR-025** | For every persisted ball, the system shall asynchronously generate one line of AI commentary using the Gemini API based **solely on that ball's data** (and immediate match context if provided), without ever blocking or delaying the live ball WebSocket broadcast.                | Mandatory (M6a) | Original Requirement |
| **FR-026** | Once generated, AI commentary shall be persisted and pushed to connected clients (or attached to the ball record) asynchronously.                                                                                                                                                     | Mandatory (M6a) | Proposed Assumption  |
| **FR-027** | The system shall provide `POST /api/matches/:id/ask` accepting `{ question }` and returning `{ "answer": "..." }`.                                                                                                                                                                    | Mandatory (M6b) | Original Requirement |
| **FR-028** | "Ask the match" shall retrieve relevant facts from the PostgreSQL database (via Prisma) and instruct the Gemini API to answer **strictly from the retrieved data**, never inventing statistics and explicitly refusing to answer questions that the stored match data cannot support. | Mandatory (M6b) | Original Requirement |

### 7.7 Frontend UX & Accessibility (M7)

| ID         | Requirement                                                                                                                                                                                                                                        | Classification | Origin               |
| :--------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------- | :------------------- |
| **FR-029** | The React + Vite + Tailwind CSS web client shall provide a mobile-first, responsive interface containing: live scoreboard, ball-by-ball feed with AI commentary, over prediction panel, live leaderboard, fan chat, and "Ask the match" Q&A panel. | Mandatory (M7) | Original Requirement |
| **FR-030** | All interactive views shall implement explicit loading, empty, and error states, along with keyboard navigation and screen-reader accessibility basics (semantic HTML, ARIA labels/live regions).                                                  | Mandatory (M7) | Original Requirement |

### 7.8 Good-to-Have & Bonus Functional Requirements (G1, G2, Bonus)

| ID         | Requirement                                                                                                                                                                                 | Classification    | Origin               |
| :--------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :---------------- | :------------------- |
| **FR-031** | The WebSocket hub shall support horizontal scaling across at least 2 Node.js instances using Redis Pub/Sub so balls, chat, and leaderboard updates reach clients connected to any instance. | Good-to-Have (G1) | Original Requirement |
| **FR-032** | When an innings ends, the system shall generate and display an AI innings summary containing 3 key highlights grounded in persisted innings data.                                           | Good-to-Have (G2) | Original Requirement |
| **FR-033** | The web client shall support browser Push Notifications triggered when a wicket falls.                                                                                                      | Bonus             | Original Requirement |
| **FR-034** | The web client shall function as a Progressive Web App (PWA) caching the latest scorecard for offline viewing.                                                                              | Bonus             | Original Requirement |
| **FR-035** | The "Ask the match" interface shall support voice input (e.g., Web Speech API) to dictate questions.                                                                                        | Bonus             | Original Requirement |

### 7.9 Summary of Required API & WebSocket Contracts

All endpoints below are **Original Requirements** from `docs/problem-statement.md`:

| Method / Protocol | Path                                 | Auth                          | Request Payload                                    | Response / Behavior                                                                  |
| :---------------- | :----------------------------------- | :---------------------------- | :------------------------------------------------- | :----------------------------------------------------------------------------------- |
| `GET`             | `/api/health`                        | Public                        | —                                                  | `{ "status": "ok" }`                                                                 |
| `POST`            | `/api/auth/signup`                   | Public                        | `{ email, password, name }`                        | `{ "token": "...", "user": {...} }`                                                  |
| `POST`            | `/api/auth/login`                    | Public                        | `{ email, password }`                              | `{ "token": "...", "user": {...} }`                                                  |
| `GET`             | `/api/matches`                       | Public / Bearer _(PA)_        | —                                                  | List of matches                                                                      |
| `GET`             | `/api/matches/:id/balls?since=<seq>` | Public / Bearer _(PA)_        | Query: `since` (int)                               | `{ "balls": [...] }` (balls with `seq > since`)                                      |
| `WS`              | `/ws?matchId=<id>&since=<seq>`       | Public / Token _(PA)_         | Query: `matchId`, `since`                          | Replay missed balls in order, then live JSON `{ "type": "ball", "seq": <int>, ... }` |
| `POST`            | `/api/matches/:id/predictions`       | Bearer (`fan`/`admin`)        | `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`) | Created prediction or error if locked/duplicate                                      |
| `GET`             | `/api/matches/:id/leaderboard`       | Public / Bearer _(PA)_        | —                                                  | Ranked leaderboard entries                                                           |
| `POST`            | `/api/matches/:id/chat`              | Bearer (`fan`/`admin`)        | `{ text }`                                         | Persisted/broadcast chat message; `422` if abusive; `429` if rate-limited            |
| `POST`            | `/api/matches/:id/ask`               | Bearer (`fan`/`admin`) _(PA)_ | `{ question }`                                     | `{ "answer": "..." }`                                                                |
| `POST`            | `/api/matches/:id/simulate`          | Bearer (**`admin` only**)     | Optional simulation params _(PA)_                  | Triggers/advances match simulation; `403` for `fan`                                  |

_(PA = Proposed Assumption where auth visibility on read endpoints was not explicitly constrained in the original prompt.)_

---

## 8. Non-Functional Requirements

| ID          | Category                      | Requirement                                                                                                                                                                                                    | Origin                                                          |
| :---------- | :---------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------- |
| **NFR-001** | Performance / Latency         | Live ball events shall be delivered over WebSockets to at least 50 concurrent connected clients within **1 second** of ball persistence.                                                                       | Original Requirement                                            |
| **NFR-002** | Performance / Non-Blocking AI | AI commentary generation (Gemini API) shall execute asynchronously and must never block the ball persistence pipeline or WebSocket fan-out.                                                                    | Original Requirement                                            |
| **NFR-003** | Reliability / Ordering        | Ball sequence numbers (`seq`) shall be strictly monotonic per match; reconnecting clients shall receive all missed balls in ascending `seq` order without gaps or out-of-order delivery.                       | Original Requirement                                            |
| **NFR-004** | Availability (Demo)           | The `demo` match simulator shall run continuously, producing at least one delivery every 3 seconds and looping indefinitely upon match completion.                                                             | Original Requirement                                            |
| **NFR-005** | Security                      | Passwords shall be hashed using `bcrypt` (proposed minimum cost factor 10). JWTs shall be signed with a strong secret and verified on every protected request.                                                 | Original Requirement (cost factor: Proposed Assumption)         |
| **NFR-006** | Security / Validation         | All REST request bodies and query parameters shall be validated using Zod schemas, rejecting malformed payloads with HTTP 400.                                                                                 | Original Requirement (HTTP 400: Proposed Assumption)            |
| **NFR-007** | Security / Rate Limiting      | Chat endpoints shall enforce a sliding/fixed window rate limit of 5 messages per 10 seconds per user.                                                                                                          | Original Requirement                                            |
| **NFR-008** | AI Safety & Grounding         | "Ask the match" shall never hallucinate or extrapolate statistics not present in PostgreSQL; unanswerable queries shall receive a polite refusal.                                                              | Original Requirement                                            |
| **NFR-009** | Usability & Accessibility     | The UI shall be mobile-first and responsive (supporting 360px+ viewports), with keyboard-accessible controls, visible focus states, semantic landmarks, and screen-reader-friendly live regions (`aria-live`). | Original Requirement (360px & `aria-live`: Proposed Assumption) |
| **NFR-010** | Maintainability & Testing     | Critical API contracts, scoring logic, and replay behavior shall be covered by Vitest + Supertest unit/integration tests and Playwright E2E tests, executed automatically via GitHub Actions CI.               | Original Requirement                                            |
| **NFR-011** | Scalability (Future / G1)     | Architecture shall support decoupling WebSocket fan-out via Redis Pub/Sub to scale horizontally across multiple Node.js server instances.                                                                      | Original Requirement (G1)                                       |

---

## 9. User Stories

- **US-01 (Signup & Login):** As a cricket fan, I want to sign up and log in securely with my email and password so that my predictions, leaderboard points, and chat messages are tied to my identity.
- **US-02 (Live Scoreboard):** As a mobile fan, I want to see the live score, wickets, legal-ball overs, and run rate update within a second of each delivery so I never feel behind the match.
- **US-03 (Reconnect Replay):** As a commuter experiencing mobile network drops, I want the app to automatically fetch and replay every ball I missed in exact order when I reconnect so I don't miss key moments.
- **US-04 (Over Predictions):** As an engaged fan, I want to predict whether the upcoming over will yield `0-5`, `6-10`, or `11+` runs before it begins and see my points update on the leaderboard when the over finishes.
- **US-05 (Moderated Fan Chat):** As a fan, I want to chat in real time with other fans watching the same match while being protected from spam and abusive language.
- **US-06 (AI Ball Commentary):** As a fan following the ball-by-ball feed, I want a crisp one-line AI commentary note for each delivery that enriches the feed without slowing down live scores.
- **US-07 (Ask the Match):** As a curious fan, I want to ask natural-language questions like "Who is the top scorer?" and get accurate answers grounded strictly in the match's recorded balls.
- **US-08 (Admin Simulation):** As an admin, I want to trigger or control match simulation via an admin-only endpoint so I can test or run live match scenarios securely.

---

## 10. Use Cases

### UC-01: Reconnect and Replay Missed Deliveries

- **Actor:** Fan (Web Client)
- **Preconditions:** Client previously received balls up to `seq = 42`, then lost network connectivity while balls `43` through `47` were bowled.
- **Main Flow:**
  1. Client network restores and WebSocket reconnects to `/ws?matchId=demo&since=42`.
  2. Server queries PostgreSQL via Prisma for all balls in match `demo` where `seq > 42` ordered by `seq ASC`.
  3. Server sends balls `43, 44, 45, 46, 47` in order to the client, buffering/queuing any live ball `48` so it is delivered only after `47`.
  4. Client updates `lastSeq = 47` (then `48`) and renders the up-to-date scorecard and feed.

### UC-02: Submit and Score an Over Prediction

- **Actor:** Authenticated Fan
- **Preconditions:** Match `demo` is in Innings 1, Over 4 (Over 5 has not started).
- **Main Flow:**
  1. Fan selects Over 5 and bucket `6-10`, submitting `POST /api/matches/demo/predictions` with `{ innings: 1, over: 5, bucket: "6-10" }`.
  2. Server verifies JWT, checks that Over 5 has no balls persisted yet, and checks no existing prediction exists for `(userId, demo, 1, 5)`.
  3. Server saves the prediction.
  4. Once the 6th legal ball of Over 5 completes, the server sums runs in Over 5 (e.g., 8 runs → bucket `6-10`).
  5. Server awards 10 points to exact matches, 3 points to adjacent buckets (`0-5`, `11+`), and 0 points otherwise, updating the leaderboard.

### UC-03: Post a Moderated Chat Message

- **Actor:** Authenticated Fan
- **Main Flow:**
  1. Fan submits `POST /api/matches/demo/chat` with `{ text: "What a yorker!" }`.
  2. Server checks rate limit (≤ 5 messages in the last 10 seconds for this user).
  3. Server sends `{ text }` to Gemini API moderation check.
  4. If clean, server persists message and broadcasts it over WebSocket to match subscribers.
  5. If abusive, server rejects the request with **HTTP 422** and does not persist or broadcast.

### UC-04: Ask the Match

- **Actor:** Authenticated Fan
- **Main Flow:**
  1. Fan submits `POST /api/matches/demo/ask` with `{ question: "Who is the top scorer?" }`.
  2. Server queries PostgreSQL via Prisma for aggregated match statistics (batting runs, bowling wickets, extras, etc.).
  3. Server passes the question and serialized database facts to Gemini API with strict grounding instructions.
  4. Server returns `{ "answer": "..." }` based solely on the database facts, or a refusal if the data does not contain the answer.

---

## 11. Business Rules

1. **BR-01 (Role Enforcement):** Only `fan` and `admin` roles exist; role checks are enforced exclusively on the backend.
2. **BR-02 (Legal Overs Calculation):** Overs are incremented only on legal deliveries (excluding wides and no-balls from the 6-ball over count, while their runs still count toward team total).
3. **BR-03 (Sequence Integrity):** Every ball in a match has a unique, monotonically increasing integer `seq` assigned atomically on persistence.
4. **BR-04 (Prediction Locking):** Predictions for `(innings, over)` are locked the moment the first delivery of that over is recorded.
5. **BR-05 (One Prediction Per Over):** A user may hold at most one prediction per `(matchId, innings, over)`.
6. **BR-06 (Prediction Scoring Matrix):**
   - Exact bucket match = **10 points**.
   - Adjacent ("next") bucket match = **3 points** _(Proposed Assumption: `0-5` and `6-10` are adjacent; `6-10` and `11+` are adjacent; `0-5` and `11+` are non-adjacent = 0 points)_.
   - Non-adjacent mismatch = **0 points**.
7. **BR-07 (Chat Rate Limit):** Maximum 5 chat messages per 10 seconds per user.
8. **BR-08 (Zero-Tolerance Moderation):** Abusive chat messages are never persisted or broadcast and always return HTTP 422.
9. **BR-09 (Grounded AI Q&A):** AI answers must never fabricate numbers or events absent from the database.

---

## 12. System Constraints

- **SC-01 (Language & Stack):** Entire application must be written in **JavaScript** using React + Vite + Tailwind CSS (frontend) and Node.js + Express + Prisma + PostgreSQL + `ws` (backend).
- **SC-02 (Contract Compliance):** All REST endpoints and WebSocket message schemas defined in `docs/problem-statement.md` must be preserved exactly for automated contract testing.
- **SC-03 (AI Provider):** Gemini API must be used for commentary, moderation, and Q&A.
- **SC-04 (No Blocking on External AI):** Gemini API latency or temporary unavailability must not delay or block live ball delivery over WebSockets.

---

## 13. Assumptions and Dependencies

### 13.1 Proposed Assumptions

The following decisions are **Proposed Assumptions** (not explicitly specified in `docs/problem-statement.md`):

- **PA-01 (Public Read vs. Authenticated Read):** `GET /api/matches`, `GET /api/matches/:id/balls`, `GET /api/matches/:id/leaderboard`, and `/ws` may be accessed for read-only viewing without a JWT so first-time visitors can immediately see the live `demo` match, whereas `predictions`, `chat`, `ask`, and `simulate` require a valid Bearer JWT.
- **PA-02 (Prediction Adjacency):** "3 for the next one" is interpreted symmetrically as adjacent buckets: `0-5` ↔ `6-10` (distance 1 = 3 pts), `6-10` ↔ `11+` (distance 1 = 3 pts), and `0-5` ↔ `11+` (distance 2 = 0 pts).
- **PA-03 (In-Memory Rate Limiter vs. Redis):** Chat rate limiting (5 msgs / 10s) may use an in-memory sliding window per user on a single instance, migrating to Redis when scaling horizontally (G1).
- **PA-04 (Ball Commentary Fallback):** If the Gemini API fails or times out during ball commentary generation, a deterministic template fallback (e.g., `"4 runs! Driven through the covers."`) or omitted commentary is stored so the live feed remains uninterrupted.
- **PA-05 (Demo Match Loop):** When the `demo` match reaches the end of its simulated innings/match, the simulator resets or starts a fresh loop of the `demo` match (clearing or archiving transient cycle state while preserving monotonic `seq` or resetting client `since` cleanly).

### 13.2 External Dependencies

- **DEP-01:** PostgreSQL database instance reachable via `DATABASE_URL`.
- **DEP-02:** Google Gemini API key (`GEMINI_API_KEY`) and network access to Gemini endpoints.
- **DEP-03:** Redis instance (required only when enabling `G1` multi-instance WebSocket scaling).

---

## 14. Acceptance Criteria

- **AC-01:** `GET /api/health` returns HTTP 200 with `{ "status": "ok" }`.
- **AC-02:** Signup and login return `{ "token", "user" }`; `fan` users calling `POST /api/matches/:id/simulate` receive HTTP 403, while `admin` users succeed.
- **AC-03:** The `demo` match generates a delivery at least once every 3 seconds continuously.
- **AC-04:** Under a load of 50 concurrent WebSocket clients on `/ws?matchId=demo`, every client receives each new `{ "type": "ball", "seq": ... }` message within 1 second.
- **AC-05:** A client disconnecting at `seq = N` and reconnecting with `since=N` receives all balls `N+1..M` in ascending order before live ball `M+1`.
- **AC-06:** Submitting a second prediction for the same over or submitting after the over has started is rejected; completing an over awards 10 / 3 / 0 points and updates `/api/matches/:id/leaderboard`.
- **AC-07:** Sending a 6th chat message within 10 seconds is rejected (HTTP 429); sending an abusive message returns HTTP 422.
- **AC-08:** Ball commentary appears asynchronously without delaying ball broadcast; `POST /api/matches/:id/ask` answers DB-backed questions accurately and refuses unanswerable ones.
- **AC-09:** Vitest, Supertest, and Playwright test suites pass in GitHub Actions CI.

---

## 15. Mandatory Requirements (M1–M7)

| Code   | Area            | Summary of Mandatory Scope                                                                                                                     | Linked FRs / NFRs               |
| :----- | :-------------- | :--------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------ |
| **M1** | Auth & Roles    | Secure signup/login (`bcrypt` + JWT), `fan` and `admin` roles enforced on server, admin-only simulate endpoint.                                | FR-001–FR-005, NFR-005          |
| **M2** | Live Feed       | Sequenced balls in PostgreSQL, accurate scoreboard (runs, wickets, legal-ball overs, run rate), `demo` simulator (≤ 3s/ball, looping).         | FR-006–FR-012, NFR-003, NFR-004 |
| **M3** | Realtime        | Native `ws` fan-out within 1s (tested at 50 clients), ordered reconnect replay via `since=<seq>`.                                              | FR-013–FR-016, NFR-001, NFR-003 |
| **M4** | Predictions     | Over bucket predictions (`0-5`, `6-10`, `11+`), lock at over start, 1 per fan per over, 10/3/0 scoring, live leaderboard.                      | FR-017–FR-021                   |
| **M5** | Fan Chat        | Real-time match chat, 5 messages / 10s rate limit, Gemini AI moderation returning HTTP 422 for abuse.                                          | FR-022–FR-024, NFR-007          |
| **M6** | AI Features     | (a) Non-blocking 1-line AI commentary per ball from ball data; (b) Grounded "Ask the match" from DB only, no invented stats, refuses unknowns. | FR-025–FR-028, NFR-002, NFR-008 |
| **M7** | Product Quality | Mobile-first responsive UI, loading/empty/error states, keyboard & screen-reader basics, automated tests & CI.                                 | FR-029–FR-030, NFR-009, NFR-010 |

---

## 16. Good-to-Have Requirements (G1–G2)

| Code   | Area               | Requirement Description                                                                                                                            | Linked FRs / NFRs |
| :----- | :----------------- | :------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------- |
| **G1** | Horizontal Scaling | Scale the WebSocket hub across 2+ Node.js server instances using **Redis Pub/Sub** so live balls and chat events synchronize across all instances. | FR-031, NFR-011   |
| **G2** | AI Innings Summary | Automatically generate an AI innings summary with **3 highlights** grounded in persisted innings data when an innings concludes.                   | FR-032            |

---

## 17. Bonus Features

Optional enhancements beyond mandatory and good-to-have scope:

- **B1 — Push Notifications for Wickets:** Browser Push API notifications alerting subscribed fans when a wicket falls (`FR-033`).
- **B2 — Offline Scorecard PWA:** Progressive Web App manifest and service worker caching the scorecard for offline viewing (`FR-034`).
- **B3 — Voice "Ask the Match":** Microphone/speech-to-text input in the Q&A panel allowing fans to speak match questions (`FR-035`).

---

## 18. Requirement Traceability Matrix

| Req ID            | Category                  | Priority / Milestone | Origin          | Verification Method                         |
| :---------------- | :------------------------ | :------------------- | :-------------- | :------------------------------------------ |
| FR-001 – FR-005   | Auth & Roles              | Mandatory (M1)       | Original (+ PA) | Supertest API contract tests                |
| FR-006 – FR-012   | Live Feed & Simulator     | Mandatory (M2)       | Original        | Vitest unit tests + Supertest               |
| FR-013 – FR-016   | WebSocket & Replay        | Mandatory (M3)       | Original (+ PA) | WebSocket load/replay test (50 clients)     |
| FR-017 – FR-021   | Predictions & Leaderboard | Mandatory (M4)       | Original (+ PA) | Vitest scoring tests + Supertest            |
| FR-022 – FR-024   | Fan Chat & Moderation     | Mandatory (M5)       | Original (+ PA) | Supertest (422 & 429 assertions)            |
| FR-025 – FR-028   | AI Commentary & Q&A       | Mandatory (M6)       | Original (+ PA) | Vitest (mocked Gemini) + Supertest          |
| FR-029 – FR-030   | UI & Accessibility        | Mandatory (M7)       | Original        | Playwright E2E + accessibility checks       |
| FR-031            | Redis WS Scaling          | Good-to-Have (G1)    | Original        | Multi-instance integration test             |
| FR-032            | AI Innings Summary        | Good-to-Have (G2)    | Original        | Vitest + Supertest                          |
| FR-033 – FR-035   | Bonus Features            | Bonus                | Original        | Playwright / Manual browser verification    |
| NFR-001 – NFR-011 | Quality & Constraints     | Mandatory / G1       | Original (+ PA) | CI pipeline (Vitest, Supertest, Playwright) |

---

## 19. Out-of-Scope Features

The following features are explicitly out of scope for Krikbuzz Live v1.0:

- Real-money wagering, fantasy sports payouts, or payment gateway integrations.
- Live video or audio streaming of cricket matches (text, scorecard, and data-driven commentary only).
- Integration with paid third-party live cricket data feeds (data is driven by the built-in `demo` simulator and admin simulation API).
- Native iOS/Android mobile applications (delivery is via responsive web / optional PWA).
- Direct private messaging (1-on-1 DMs) between fans outside of match chat rooms.
- Multi-language UI localization (English only for v1.0) _(Proposed Assumption)_.
