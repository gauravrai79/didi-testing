# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

---

## Coding Guidelines

All work in this repo follows [Karpathy's LLM coding guidelines](https://x.com/karpathy/status/2015883857489522876):

1. **Think before coding** — state assumptions explicitly; surface tradeoffs; ask when unclear.
2. **Simplicity first** — minimum code that solves the problem; no speculative abstractions.
3. **Surgical changes** — touch only what the task requires; don't clean up adjacent code; remove only orphans your changes created.
4. **Goal-driven execution** — define verifiable success criteria before starting; for multi-step tasks, state a plan with a verify step for each.

---

## Project Overview

**Skill Ninja — "Didi"** is a WhatsApp-native English learning platform for Hindi-speaking women in India. Delivered entirely via WhatsApp through AiSensy. No app download. No login. Just a conversation.

This is a **pre-development project**. The only file currently in the repo is `PRD.md`. All architecture decisions below come from the PRD.

---

## Planned Tech Stack

| Layer | Tool |
|---|---|
| Backend | Node.js + Fastify (TypeScript) |
| Database | MongoDB (Mongoose) |
| LLM gateway | OpenRouter (`openai` package, `https://openrouter.ai/api/v1`) |
| Messaging | AiSensy (WhatsApp Business API, already set up) |
| Hosting | Railway |
| PDF generation | Puppeteer |
| Video discovery | YouTube Data API v3 |

## AI Model Allocation

This is a strict cost decision. Do not use a more expensive model than specified:

| Task | Model |
|---|---|
| Roleplay (Didi persona) + session debrief | `anthropic/claude-sonnet-4-6` |
| Writing evaluation (AWE) + TPRS stories + adaptive difficulty | `anthropic/claude-haiku-4-5-20251001` |
| SRS flashcard generation + content scoring + quiz evaluation | `google/gemini-2.5-flash` |

All calls go through OpenRouter using the `openai` npm package pointed at `https://openrouter.ai/api/v1`. Model constants live in `src/services/llm.ts`.

---

## Architecture

### The Conversation State Machine

Every inbound WhatsApp message must be routed through the state machine before anything else. State is stored in Redis (fast reads) and persisted to PostgreSQL. The state object shape:

```json
{
  "user_id": "...",
  "language": "hindi",
  "cefr_level": "A1",
  "module": "roleplay",
  "scenario": "doctor_visit",
  "step": 3,
  "mode": "bilingual",
  "turns": [],
  "awaiting": "user_response",
  "window_expires": "..."
}
```

States: `IDLE → LESSON_DELIVERED → COMPREHENSION_ACTIVE → ROLEPLAY_ACTIVE → SRS_ACTIVE / WRITING_ACTIVE / ASSESSMENT_ACTIVE`

Unrecognised messages in any state: respond with the current activity prompt, never an error.

### Prompt Files

All Claude and Gemini prompts live in `/prompts/` as self-contained XML files. Each prompt must include: user's CEFR level, L1 language, name, last 3 session summaries. All structured outputs use XML tags (`<score>`, `<feedback>`, `<response>`, `<correction>`). Every prompt requires negative examples.

| File | Model | Purpose |
|---|---|---|
| `prompts/didi-system.xml` | Sonnet | Didi's core persona |
| `prompts/roleplay-init.xml` | Sonnet | Scenario setup |
| `prompts/roleplay-turn.xml` | Sonnet | One roleplay exchange |
| `prompts/debrief.xml` | Sonnet | Post-session summary |
| `prompts/awe-evaluate.xml` | Haiku | Score writing on 4 dimensions |
| `prompts/tprs-story.xml` | Haiku | Story + comprehension questions |
| `prompts/content-score.xml` | Flash | YouTube transcript scoring |
| `prompts/srs-generate.xml` | Flash | SRS flashcard generation |
| `prompts/quiz-evaluate.xml` | Flash | Baseline quiz CEFR assignment |
| `prompts/adaptive.xml` | Haiku | Difficulty adjustment |

### Language as a Variable (Critical)

Phase 1 is Hindi-only, but **language must never be hardcoded**. Every prompt loader and message template takes `l1_language` and `target_language` as parameters. Adding a new language in future phases must require only prompt engineering and content localisation — no code changes.

```typescript
const prompt = loadPrompt('didi-system', {
  language: user.l1_language,   // 'hindi', 'tamil', 'yoruba', etc.
  cefr: user.cefr_level,
  name: user.name,
  target_language: user.target_language
});
```

### Collections (MongoDB / Mongoose)

```
users           { phoneNumber, name, l1Language, targetLanguage, cefrLevel, xpTotal, streakDays, onboardedAt, lastActiveAt }
userState       { userId, module, scenario, step, mode, turns[], awaiting, windowExpires, updatedAt }  ← also cached in Redis
sessions        { userId, moduleType, startedAt, completedAt, xpEarned, metadata{} }
vocabulary      { userId, word, l1Meaning, srsInterval, srsEaseFactor, srsDueAt, srsCorrectCount, graduated }
aweSubmissions  { userId, promptId, submissionText, scores: { task, grammar, vocab, coherence }, aiFeedback{}, createdAt }
roleplaySessions{ userId, scenarioId, languageMode, turns[], finalScore, completedAt }
certificates    { userId, cefrLevel, issuedAt, verificationCode, pdfUrl, imageUrl }
badges          { userId, badgeKey, earnedAt }
```

**Indexes required:** `vocabulary` on `{ userId, srsDueAt }` (SRS queries); `users` on `phoneNumber` (unique, webhook lookup); `userState` on `userId` (unique).

---

## Key Product Rules (Encoded in Prompts and Logic)

- **Didi never corrects mid-sentence** — feedback always comes after the user's full turn
- **Infinite retries** — "repeat karein" / "Hindi mein bolein" accepted at any point in roleplay
- **Roleplay prompts are Socratic** — never give the correct answer directly
- **AWE rubric** — 4 dimensions, 0–5 each, 20 total: task completion, grammar, vocabulary range, coherence
- **SRS** — SM-2 algorithm; every new word from every session auto-enters the user's deck
- **24-hour WhatsApp window** — lesson content, roleplay replies, and quiz responses are all free when Meera messages first; only proactive nudges outside that window cost money

## Build Order (from PRD)

1. Webhook handler + DB/Redis setup + onboarding + state machine skeleton
2. YouTube API + transcript scoring + daily lesson delivery
3. Didi roleplay (5 core scenarios: doctor, school, bank, job interview, daily life)
4. SM-2 SRS + XP + streak + badges
5. AWE writing evaluation + weekly progress card + Story Boss + TPRS
6. (Phase 1.5) Voice pipeline, certificates, SHG group mode
