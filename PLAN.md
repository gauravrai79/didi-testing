# Skill Ninja — Build Plan

Status as of testing kickoff with 5-6 internal Skill Ninja employees.

---

## Phase 0 — Project Skeleton ✅ DONE

- `package.json`: Fastify, TypeScript, `openai`, `mongoose`, `node-cron`, `axios`, `zod`, `dotenv`, `tsx`
- No `ioredis` (state lives in MongoDB), no separate Anthropic/Google SDKs (single `openai` client)
- `tsconfig.json` — CommonJS module output, ES2022 target
- Fastify entry at [src/index.ts](src/index.ts) — registers debug routes, webhook, all 4 cron jobs
- Service clients: MongoDB ([src/services/db.ts](src/services/db.ts)), LLM wrapper ([src/services/llm.ts](src/services/llm.ts)), Meta WhatsApp ([src/services/whatsapp.ts](src/services/whatsapp.ts))
- Mongoose models in [src/models/](src/models/)

---

## Phase 1 — Webhook + State Machine ✅ DONE

- **Meta Cloud API webhook** ([src/webhook.ts](src/webhook.ts)) — not AiSensy. Verify-token GET handshake + inbound POST handler, parses Meta payload via Zod
- Meta send service ([src/services/whatsapp.ts](src/services/whatsapp.ts)) — text messages via `graph.facebook.com/v20.0/{PHONE_NUMBER_ID}/messages`
- State machine router ([src/state-machine/index.ts](src/state-machine/index.ts)) — reads `UserState` from MongoDB, dispatches to module handler
- States: `onboarding | idle | lesson | comprehension | roleplay | srs | writing`
- Fallback handler — unrecognised messages in idle return a friendly default
- Tester control commands wired into the dispatcher: `continue/next/agla/aage/start/shuru` triggers next lesson, `stop/pause/ruko/ruk` resets to idle and sets `paused: true` flag

---

## Phase 2 — Onboarding + CEFR Baseline ✅ DONE

- 3-question onboarding (name → motivation → self-level) hardcoded in [src/modules/onboarding.ts](src/modules/onboarding.ts)
- 8-question multiple-choice CEFR quiz, also hardcoded (no LLM call — deterministic scoring)
- CEFR level assigned by `assignCefr(correctCount)`: 0–2=A1, 3–5=A2, 6–7=B1, 8=B2
- Lesson hour preference captured (1=7am, 2=8am, 3=9am, 4=10am IST)
- Sets `onboardedAt` on User and transitions state to `idle`
- Onboarding completion message tells user to wait for cron — testers should type `continue` to skip the wait

---

## Phase 3 — Daily Lesson Engine ✅ DONE — but with major architectural pivot

**Original plan:** dynamic YouTube discovery + transcript fetching + LLM scoring per lesson.
**Reality:** dynamic transcript fetching is unreliable (OAuth requirements, datacenter rate limits, fragile scraping). Pivoted to **curated seed JSON** approach.

What was built:
- [scripts/seed-data.json](scripts/seed-data.json) — 20 hand-curated videos (5 per CEFR level A1–B2) with `{videoId, title, cefrLevel, transcript}`
- [scripts/seed-videos.ts](scripts/seed-videos.ts) — populates `ScoredVideo` collection: scores each transcript with GPT (`prompts/content-score.xml`), extracts vocab. Already-seeded videos are skipped.
- [src/modules/lesson.ts](src/modules/lesson.ts) — `findOrFetchVideo` queries `ScoredVideo` for videos above the user's adaptive threshold AND not in `user.seenVideoIds`, picks one at random. Falls back to discovery only if cache is empty for the level.
- `User.seenVideoIds` tracks delivered videos so the same video isn't shown twice unless inventory is exhausted.
- Lesson flow: send video link + 3 vocab words → user types `Done` → 2 GPT-generated MCQ comprehension questions (`prompts/comprehension.xml`) → transitions to roleplay
- Morning nudge cron ([src/jobs/morning-nudge.ts](src/jobs/morning-nudge.ts)) — runs hourly IST, delivers lesson to idle users at their `lessonHour`. Skips users with `paused: true`.
- [src/services/youtube.ts](src/services/youtube.ts) — vestigial; `searchVideos` returns from `CURATED_VIDEOS` constant (random shuffle), `getTranscript` is page-scrape fallback that rarely succeeds.

---

## Phase 4 — Roleplay (Didi) ✅ DONE

- 5 scenarios in [src/modules/roleplay.ts](src/modules/roleplay.ts): `doctor_visit`, `parent_teacher`, `bank_visit`, `job_interview`, `daily_shopping`
- Prompts: `prompts/roleplay-init.xml`, `prompts/roleplay-turn.xml`, `prompts/debrief.xml` — all use `MODELS.sonnet` (= gpt-4o-mini)
- One scenario picked at random per session; 8 turns max; auto-debrief at turn 8
- Special commands: `hindi`/`english`/`bilingual` switch language mode; `repeat` resends Didi's last message
- Each turn captures vocab via `<vocab_word>` tag → fire-and-forget `captureVocab()` call (XP awarded, vocab enters SRS deck)
- Debrief transitions back to `idle`. On Mon/Wed/Fri only, follows debrief with `startWriting()`.
- End-of-cycle prompt: `sendNextLessonPrompt()` from [src/utils/prompts.ts](src/utils/prompts.ts) is appended after debrief (non-Mon/Wed/Fri) and after writing — tells user to type `continue` or `stop`

---

## Phase 5 — SRS + Gamification ✅ DONE

- SM-2 algorithm in [src/utils/sm2.ts](src/utils/sm2.ts) — binary input (correct=4, wrong=1)
- Vocab auto-capture in [src/utils/vocab.ts](src/utils/vocab.ts) — deduplicates per user, enriches via `prompts/srs-generate.xml`, stores `exampleSentence` and `pronunciation` on each Vocabulary doc
- Evening SRS quiz cron ([src/jobs/evening-srs.ts](src/jobs/evening-srs.ts)) — 7 PM IST, sends due cards to users with `module=idle` and `srsDueAt <= now`
- SRS handler ([src/modules/srs.ts](src/modules/srs.ts)) — evaluates response, updates SM-2 state, advances to next card
- XP awarded per activity, stored on `User.xpTotal`
- Streak tracking in [src/modules/badges.ts](src/modules/badges.ts) — `updateStreak()` increments on consecutive-day activity, resets on miss
- 8 badges auto-awarded by `checkAndAwardBadges()` (first-lesson, 7-day streak, 100 XP, etc.)

---

## Phase 6 — Writing + Weekly Rhythm ✅ DONE

- AWE writing in [src/modules/writing.ts](src/modules/writing.ts) — 4 prompt types per CEFR level (`functional`, `formal`, `narrative`, `reflective`)
- `prompts/awe-evaluate.xml` — gpt-4o-mini scores 4 dimensions (task/grammar/vocabulary/coherence, 0–5 each, 20 total) → XP scaled by total
- `AweSubmission` model stores submission, scores, feedback
- TPRS Story Boss ([src/modules/writing.ts](src/modules/writing.ts) `startStoryBoss`) — Saturday 9 AM cron generates a story from user's vocab, sends 3 MCQ comprehension questions, then asks for a retell scored via AWE
- Weekly progress card cron ([src/jobs/sunday-card.ts](src/jobs/sunday-card.ts)) — Sunday 8 AM, runs adaptive difficulty check (`prompts/adaptive.xml` adjusts `lessonScoreThreshold`) + sends weekly stats summary

---

## Phase 7 — Logging, Debug Tools, Tester Mode ✅ DONE

- `LlmLog` model — every `callLLM()` invocation logs `{userId, promptName, model, input, output, latencyMs}`. 30-day TTL index.
- [scripts/replay-prompt.ts](scripts/replay-prompt.ts) — replays saved LLM inputs through current prompt files for prompt iteration
- Debug routes ([src/routes/debug.ts](src/routes/debug.ts)):
  - `GET /debug/state/:phone` — inspect user + state
  - `POST /debug/reset-state/:phone` — unstick a user
  - `POST /debug/trigger-lesson/:phone` — manually deliver lesson (synchronous, returns errors)
  - `POST /debug/trigger-srs/:phone` — manually start SRS
  - `GET /debug/logs/:promptName` — recent LLM logs
- [scripts/reset-db.ts](scripts/reset-db.ts) — wipes all per-user collections (keeps ScoredVideo) with confirmation prompt
- **Tester mode** (universal — no flag-gating, applies to every user):
  - `continue/next/agla/aage/start/shuru` from idle → triggers next lesson immediately
  - `stop/pause/ruko/ruk` from any state → resets to idle, sets `paused: true`, cron skips paused users
  - End-of-cycle prompt appended after every cycle completion

---

## Phase 8 — Meta WhatsApp Production Wiring 🟡 IN PROGRESS (testing-only setup)

Currently using Meta Cloud API direct with a test number. **Not production-ready.**

**Done:**
- App created on `ninjabuilds25` business portfolio (sole-admin → no multi-admin token approval friction)
- Permanent System User token generated with `whatsapp_business_messaging` + `whatsapp_business_management` scopes (`expires_at: 0`)
- WABA assigned to System User with Full Control
- Webhook configured with verify token `ninja-didi-webhook`
- WABA → app subscribed via `POST /v20.0/{WABA_ID}/subscribed_apps` (NOTE: this is a separate step from toggling `messages` field in webhook UI; took hours to discover)
- Up to 5 verified test recipient phones can receive messages

**Pending for production launch:**
- Either: submit Meta App Review for production access (1-2 weeks, free, removes 5-recipient limit)
- Or: switch to a BSP (Gupshup or WATI for India) — abstracts token management, gives stable production API
- Decision deferred until tester feedback validates product

See [reference_meta_whatsapp_setup memory](../memory/reference_meta_whatsapp_setup.md) for the full set of setup gotchas.

---

## File Structure (current)

```
ninja-didi/
├── src/
│   ├── index.ts                  # Fastify server + cron registration
│   ├── webhook.ts                # Meta Cloud API inbound handler
│   ├── state-machine/
│   │   └── index.ts              # Dispatch + tester control commands
│   ├── modules/
│   │   ├── onboarding.ts
│   │   ├── lesson.ts
│   │   ├── roleplay.ts
│   │   ├── writing.ts
│   │   ├── srs.ts
│   │   └── badges.ts
│   ├── services/
│   │   ├── whatsapp.ts           # Meta send
│   │   ├── llm.ts                # OpenAI client + callLLM logging wrapper
│   │   ├── youtube.ts            # Vestigial — curated list lookup
│   │   ├── aisensy.ts            # Unused (kept for reference)
│   │   └── db.ts                 # Mongoose connection
│   ├── jobs/
│   │   ├── morning-nudge.ts
│   │   ├── evening-srs.ts
│   │   ├── saturday-story.ts
│   │   └── sunday-card.ts
│   ├── routes/
│   │   └── debug.ts
│   ├── utils/
│   │   ├── sm2.ts
│   │   ├── vocab.ts
│   │   └── prompts.ts            # sendNextLessonPrompt
│   └── models/                   # Mongoose schemas
├── prompts/                      # XML prompt files
├── scripts/
│   ├── seed-data.json            # 20 curated videos with transcripts
│   ├── seed-videos.ts            # Populates ScoredVideo from seed-data
│   ├── reset-db.ts               # Wipes per-user data, keeps ScoredVideo
│   └── replay-prompt.ts          # Prompt iteration harness
├── .env                          # Meta credentials, MongoDB URI, OpenAI key
├── package.json
├── tsconfig.json
├── PLAN.md
├── CLAUDE.md
└── PRD.md
```

---

## Phase 1.5 (Post-PMF, hold until 2,000 paying active students + NPS ≥ 60)

- Certificate generation (Puppeteer PDF + QR verification)
- A1 assessment flow (`assessment` state)
- Voice pipeline (Whisper STT + OpenAI TTS)
- SHG group mode (facilitator device + individual tracking)
- Tamil / Telugu language expansion (prompt localisation only, no code changes)

---

## Key Decisions Already Made (Don't Revisit)

- **Meta Cloud API direct, not AiSensy** — AiSensy charged $80/mo just for webhook access. Meta direct works for testing; production decision (App Review vs BSP) deferred to post-test.
- **MongoDB only, no Redis** — `UserState` reads/writes go straight to MongoDB. Atomicity via `session.withTransaction()` where needed.
- **OpenAI direct (gpt-4o-mini), not OpenRouter** — switched mid-project after OpenRouter credits burned through fast. Model aliases (`MODELS.sonnet|haiku|flash`) all map to gpt-4o-mini for now; one-line remap if a task needs a stronger model later.
- **Curated YouTube seed JSON, not dynamic discovery** — multiple dynamic-fetch approaches failed (OAuth, rate limits, ESM packages). New videos added by editing `scripts/seed-data.json` and re-running seed script.
- **No Redis caching for state** — MongoDB is fast enough for this scale; one fewer service to operate.
- **Sole-admin business portfolio for dev** (`ninjabuilds25`) — multi-admin portfolios trigger Meta's approval-required flow for token generation.
- **Universal tester commands** (no `isTester` flag) — `continue`/`stop` work for any user. Acceptable risk for a 5-6 person test; will gate or remove for actual production launch.
- **Language is always a variable** — never hardcode "hindi". Every prompt loader takes `l1_language` and `target_language`.
- **All prompts are XML files in `/prompts/`** — no inline prompt strings in code.
- **Structured outputs use XML tags, not JSON** — gpt-4o-mini handles XML tag extraction reliably with regex.
