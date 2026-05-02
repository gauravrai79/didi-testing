# Skill Ninja — PRD v1

**Version:** 1.0  
**Date:** April 2026  
**Status:** Build-Ready  
**Scope:** Hindi-English MVP on WhatsApp  
**Underlying Vision:** World's first WhatsApp-native language acquisition engine for the 3 billion people Duolingo was never built for

---

## The One-Line Brief

A WhatsApp-native AI language learning platform that teaches English (and eventually any language) through a student's mother tongue — delivered via a culturally resonant AI persona, zero app download required.

---

## The Problem

Three billion people globally want to learn a new language but are locked out of every existing solution:

- Duolingo requires a smartphone, teaches through English, and is built for the already-educated
- Physical coaching is expensive and inaccessible for women with mobility restrictions
- English phobia — years of rote memorisation and public humiliation — creates a psychological block that kills learning before it starts
- Most women in target markets share a phone, cannot install new apps, and live inside WhatsApp

**No one has built for this person. That is Skill Ninja's entire opportunity.**

---

## Vision

Build the world's most accessible language learning platform — delivered through WhatsApp, grounded in proven Second Language Acquisition science, and culturally native to every learner's mother tongue.

> Any language. Any country. Any woman. Just WhatsApp.

---

## Phase 1 Scope (This PRD)

**Who:** Women in India, primarily homemakers and job aspirants  
**What:** English learning through Hindi  
**Where:** WhatsApp, delivered via AiSensy  
**AI Persona:** Didi — warm, patient, Hindi-switching elder sister  
**Target:** 2,000 paying active students, product-market fit proven

Everything in this document is scoped to Phase 1. The architecture must be built to support global expansion without refactoring.

---

## Target User

**Primary Persona — Meera**

- 28, homemaker, Jaipur
- Shares an Android phone with her husband
- Never installs new apps without permission
- Wants English to help her children, find remote work, feel confident
- Last English experience: failed rote-memorisation in school
- Lives inside WhatsApp. Uses voice messages daily.

**Her core barrier is not intelligence. It is embarrassment.**

The entire product is designed around one principle: make Meera feel safe enough to try.

---

## Why WhatsApp Wins

| Factor | WhatsApp-first | App-first |
|---|---|---|
| Install friction | Zero | High — family gatekeeping |
| Device requirement | Any Android, shared | Personal smartphone preferred |
| Daily habit | Already there | New habit to build |
| Voice messages | Native, familiar | Foreign interaction |
| India penetration | 500M+ active users | Fraction of that |
| Cost to acquire | Send a link | App store + download |

**The product must pass the WhatsApp test at every decision point:** can Meera access this feature right now, on a shared phone, without downloading anything?

---

## Pedagogical Foundation

Every feature must be traceable to one of these five principles. This is a product constraint, not a design nicety.

| Principle | What It Means | How It Shows Up |
|---|---|---|
| **Comprehensible Input (Krashen)** | Content must be 95–98% understandable. The unknown 2–5% is where acquisition happens naturally. | AI scores every YouTube video before serving. Blocks anything below threshold. Unknown words highlighted, tap-to-define. |
| **Output Hypothesis (Swain)** | Learners must produce language — not just consume it. Speaking and writing reveal gaps that listening never does. | Every lesson ends with a roleplay or writing task. AI waits for Meera to respond. Never completes her sentences. |
| **Affective Filter (Krashen)** | Anxiety blocks learning. A low-stress environment is not a nice-to-have — it is the mechanism. | Didi never expresses impatience. Infinite retries. Errors corrected after the turn, never mid-sentence. All leaderboards opt-in. |
| **TPRS (Ray & Seely)** | Stories are the most powerful vehicle for language acquisition. Show meaning → co-create a story → read to reinforce. | Didi uses Hindi + emoji to anchor new words. Co-creates mini stories with Meera. Sends short reading passages built from known vocabulary. |
| **Spaced Repetition (Ebbinghaus)** | Memory follows a forgetting curve. Reviewing at algorithmically optimal intervals is the only way to make vocabulary stick long-term. | Every new word enters Meera's personal SRS deck automatically. SM-2 algorithm schedules reviews. Target: 85% retention at 30 days. |

---

## The Product — How It Works

### Onboarding (Day 1, ~7 minutes)

Meera sends **"Hi"** to the Skill Ninja WhatsApp number.

Didi responds in Hindi. Asks three questions, one at a time:
1. *"Aapka naam kya hai?"*
2. *"Aap English kyun seekhna chahti hain?"* — job / children / confidence / other
3. *"Aapki English abhi kaisi hai?"* — none / a little / some

Then a 8-question baseline quiz to assign CEFR level (A1/A2/B1). Multiple choice, answered by typing 1–4. Takes 4 minutes.

Meera is assigned her level. Her first lesson is scheduled. Done.

**No email. No password. No form. Just a conversation.**

---

### The Daily Loop

Every morning at a time Meera chose during onboarding, one message arrives:

```
Good morning Meera! ☀️

Aaj ka video: "How to talk to a doctor" (3 min)
👉 [YouTube link]

Aaj yeh 3 words dekhna:
1. Appointment — मुलाक़ात
2. Symptoms — लक्षण  
3. Prescription — पर्चा

Video dekhne ke baad "Done" likhna 😊
```

Meera watches. Types **"Done"**. The 24-hour free messaging window opens.

Didi sends 2 comprehension questions. Meera answers. Then without warning, Didi steps into a roleplay:

*"Ab ek chhoti practice. Main doctor hoon, aap patient. Ready?"*
*"Good morning. How can I help you today?"*

Meera responds nervously. Didi plays the doctor, weaving corrections invisibly into her replies. 6–8 exchanges. Then Didi steps out:

```
Waah Meera! 🎉
✅ "Stomach ache" — bilkul sahi!
📝 Kal try karein: "I have been feeling unwell since morning"
⭐ 20 XP earned! Total: 20 XP
```

**Total time: 15–20 minutes.**

That evening, a 5-minute SRS quiz arrives automatically — 3 words from today's lesson, spaced review of older words.

---

### The Weekly Rhythm

| Day | Activity | Time |
|---|---|---|
| Mon | Video lesson + roleplay (new scenario) | 18 min |
| Tue | SRS quiz + writing prompt | 10 min |
| Wed | Video lesson + comprehension questions | 15 min |
| Thu | SRS quiz + roleplay continuation | 12 min |
| Fri | TPRS story (Didi sends, Meera reads + answers) | 10 min |
| Sat | **Story Boss** — retell the week's story in English | 15 min |
| Sun | Weekly Progress Card sent by Didi | — |

**Story Boss (Saturday)** is the week's gamified peak. Didi sends a short story using the week's vocabulary. Meera retells it in her own words. Didi scores it and sends a shareable card — designed to be shown to family.

**Weekly Progress Card (Sunday)**
```
🗓️ Meera — Week 1
📚 Videos: 3  💬 Roleplays: 2
🧠 New words: 14  ✍️ Writing: 12/20
🔥 Streak: 6 days  ⭐ XP: 140

Next week: focus on 'th' sound pronunciation
Aap bahut achha kar rahi hain 💪
```

---

### The Monthly Arc

**Month 1** — Everything in Hindi with English introduced gradually. Familiar scenarios only: doctor, school, directions. Meera builds confidence more than vocabulary. Goal: first real-world English moment.

**Month 2** — Hindi fades. More English in Didi's messages. Harder scenarios: pharmacy, bank, online complaint. First badges unlocked. Certificate prep begins.

**Month 3** — A1 Certificate assessment. 1 writing task + 1 voice roleplay (recorded via WhatsApp audio). Claude evaluates. Certificate issued as WhatsApp image + downloadable PDF with QR verification.

---

## Core Modules

### Module 1 — Media Engine (Input)

AI curates YouTube videos and short articles calibrated to Meera's exact comprehension level.

- YouTube Data API pulls videos tagged to user's interest graph (health, parenting, career, governance)
- Every transcript scored for readability before serving — videos below 93% comprehensibility for Meera's CEFR level are blocked
- Unknown words highlighted in transcript. Tap-to-define: L2 definition first, Hindi fallback
- Daily recommendation: 2 videos + 1 short article
- L1 captions available at A1–A2, fade at B1, gone at B2

**Theory:** Krashen Comprehensible Input

---

### Module 2 — Conversational Roleplay (Output — Speaking)

Text-based in Phase 1. Voice added in Phase 2.

**Phase 1 scenario library (20 scenarios):**

- Healthcare: doctor visit, pharmacy, asking for test results
- Education: parent-teacher meeting, school enrollment
- Governance: Gram Sabha, ration card, NREGA complaint
- Employment: job interview, client introduction, salary question
- Daily life: online shopping complaint, bank visit, railway booking, emergency call

**How it works:**
- Didi plays the other person in the scenario
- Progressive bilingual mode: Hindi first → bilingual → full English (Meera controls pace)
- Errors flagged *after* each turn, never mid-sentence
- Infinite retries — "repeat karein" / "Hindi mein bolein" accepted at any point
- Post-scenario 3-line debrief: one strength, one to improve, one new phrase

**Theory:** Swain Output Hypothesis, Affective Filter

---

### Module 3 — Writing Evaluation / AWE (Output — Writing)

**Prompt types:**
- Functional: *"Write a WhatsApp message to your child's teacher about an absence"*
- Formal: *"Write a complaint about a broken hand pump to your local office"*
- Narrative: *"Describe your morning using 5 words from this week"*
- Reflective: *"Write 3 sentences about how today's lesson felt"*

**Claude evaluates on 4 dimensions (0–5 each, 20 total):**
- Task completion
- Grammar accuracy
- Vocabulary range
- Coherence

**Output:** Score + 1 specific praise + 1 specific improvement + 1 vocabulary upgrade suggestion. Before/after comparison shown monthly.

**Theory:** Swain Output Hypothesis, TPRS Read step

---

### Module 4 — SRS + Gamification (Retention)

Every word Meera encounters is automatically added to her personal SRS deck. SM-2 algorithm schedules reviews.

**Gamification:**
- XP for every completed activity
- Daily streak tracking
- Milestone badges: *"First 100 Words"*, *"Hospital Hero"*, *"Gram Sabha Speaker"*, *"Interview Ready"*
- Story Boss weekly score card — shareable image designed for family WhatsApp groups
- Community leaderboard — **opt-in only**, within local/SHG groups

**Target:** 85% vocabulary retention at 30-day review

**Theory:** Spaced Repetition (SM-2 / Ebbinghaus)

---

### Module 5 — Certificates & Real-World Bridge

**CEFR-aligned certificates:** A1 → A2 → B1 → B2

**A1 requirements:**
- AWE composite score ≥ 80% over last 5 submissions
- 5 roleplay scenarios completed
- SRS retention ≥ 85%
- 1 proctored voice assessment (WhatsApp audio, evaluated by Claude)

**Certificate format:**
- Shareable WhatsApp image card (designed to show family — this is social proof)
- Downloadable PDF with QR verification code
- Aligned to NITI Aayog Skill India framework (Phase 1 India only)

**SHG Group Mode (Phase 1.5):**
- One facilitator device runs a classroom for 10–20 women
- Individual progress tracked per phone number
- Facilitator receives daily prompt + word of the day
- NGO onboarding kit: printed guide + QR to activate

---

## Technical Stack

### Delivery & Messaging

| Component | Tool | Notes |
|---|---|---|
| WhatsApp Business API | **AiSensy** (already set up ✅) | Pro plan ~₹2,400/month |
| Conversation state | **Redis** | Stores current module, step, awaiting state per user |
| Database | **PostgreSQL** | Users, sessions, vocabulary, submissions, certificates |
| Backend API | **Node.js + Fastify** | Webhook handler, orchestration, routing |
| Hosting | **Railway** (MVP) | Simple deploys, India-friendly pricing |

### AI Layer — Tiered by Task Intelligence

This is the most important cost decision. Not every task needs the same model.

| Task | Model | Why |
|---|---|---|
| Roleplay conversation (Didi) | **Claude Sonnet 4.6** | Persona consistency, empathy, nuanced correction |
| Session debrief + reflection | **Claude Sonnet 4.6** | Motivational language matters here |
| Writing evaluation (AWE) | **Claude Haiku 4.5** | Structured rubric — Haiku handles this perfectly at 80% lower cost |
| TPRS story generation | **Claude Haiku 4.5** | Creative but templated — Haiku is sufficient |
| SRS flashcard generation | **Gemini 2.5 Flash** | Purely mechanical — cheapest capable model |
| Content comprehensibility scoring | **Gemini 2.5 Flash** | Scoring task, no nuance needed |
| Baseline quiz evaluation | **Gemini 2.5 Flash** | Multiple choice grading |
| Adaptive difficulty decisions | **Claude Haiku 4.5** | Logic-based, moderate complexity |

**Approximate LLM costs per 1M tokens (April 2026, converted at ₹84/$1):**

| Model | Input | Output |
|---|---|---|
| Claude Sonnet 4.6 | ₹252/M | ₹1,260/M |
| Claude Haiku 4.5 | ₹21/M | ₹105/M |
| Gemini 2.5 Flash | ₹25/M | ₹212/M |

### Voice Pipeline (Phase 2 only — skip for MVP)

| Component | Tool | Cost |
|---|---|---|
| Speech-to-text | Whisper Mini (GPT-4o Mini Transcribe) | ₹0.25/min |
| Text-to-speech | OpenAI TTS Standard | ₹0.19/response (~150 chars) |

**Recommendation:** Launch text-only. Add voice at 500+ paying students. Voice adds complexity (async pipeline, audio file handling, failure states) that will slow down the MVP by 3–4 weeks for a feature most students won't use in the first month anyway.

### Content

| Component | Tool | Cost |
|---|---|---|
| Video discovery | YouTube Data API v3 | Free (within quota) |
| Transcript extraction | YouTube Captions API + Whisper fallback | Free / minimal |
| Certificate generation | Puppeteer (PDF) | Free |

---

## AiSensy / WhatsApp Pricing Reality

Meta's pricing model works strongly in Skill Ninja's favour:

| Message Type | Cost | Skill Ninja Usage |
|---|---|---|
| Student messages to us | ₹0 FREE | Everything Meera sends |
| Our replies within 24hr window | ₹0 FREE | All lesson content, roleplay, quiz replies |
| Utility template (proactive nudge) | ₹0.145/msg | Morning lesson nudge if no message in 24hrs |
| Marketing template | ₹1.09/msg | Weekly progress card, badge notifications |

**Because Meera messages us daily, 90% of our outbound messages fall inside the free 24-hour window.**

Estimated WhatsApp cost per active student per month:
- ~9 utility nudges × ₹0.145 = ₹1.30
- ~4 marketing templates × ₹1.09 = ₹4.36
- **Total: ~₹6/student/month**

---

## Cost Model — 2,000 Active Students

### Text-Only MVP

| Line Item | Monthly Cost |
|---|---|
| AiSensy Pro plan | ₹2,400 |
| WhatsApp Meta charges (2,000 × ₹6) | ₹12,000 |
| Claude Sonnet (roleplay + debrief) | ₹7,560 |
| Claude Haiku (AWE + stories + adaptive) | ₹2,520 |
| Gemini Flash (SRS + scoring + quiz) | ₹800 |
| PostgreSQL + Redis (Railway) | ₹2,940 |
| API server hosting | ₹2,500 |
| Buffer (10% for overages/retries) | ₹3,000 |
| **Total** | **~₹33,700/month** |

**₹17 per active student per month.**

### With Voice (Phase 2)

Add ~₹10,500/month → **₹44,200/month total → ₹22/student**

### Revenue vs Cost

| Pricing | Monthly Revenue (2,000 students) | Cost | Gross Margin |
|---|---|---|---|
| ₹199/month | ₹3,98,000 | ₹33,700 | **91%** |
| ₹299/month | ₹5,98,000 | ₹33,700 | **94%** |
| ₹499/month (with voice) | ₹9,98,000 | ₹44,200 | **96%** |

---

## Conversation State Machine

The single most important architectural decision. Every incoming WhatsApp message must be evaluated against the user's current state before anything else happens.

```json
{
  "user_id": "meera_123",
  "language": "hindi",
  "cefr_level": "A1",
  "module": "roleplay",
  "scenario": "doctor_visit",
  "step": 3,
  "mode": "bilingual",
  "turns": [...],
  "awaiting": "user_response",
  "window_expires": "2026-04-21T09:00:00Z"
}
```

**State transitions:**

```
IDLE
  → user sends any message → check time of day → serve appropriate module
  
LESSON_DELIVERED
  → user sends "Done" / "done" / "हो गया" → serve comprehension questions
  → user sends nothing for 24hrs → send utility nudge next morning

COMPREHENSION_ACTIVE
  → user answers → evaluate → if correct: praise + move to roleplay
  → user answers → evaluate → if wrong: gentle explanation + retry

ROLEPLAY_ACTIVE
  → user sends text → Claude roleplay-turn prompt → AI response + XP
  → user sends "repeat" / "फिर बोलो" → resend last AI turn
  → user sends "Hindi" / "हिंदी" → switch mode, resend in bilingual
  → 8 turns completed → trigger debrief

SRS_ACTIVE
  → user answers quiz card → update SM-2 score → next card or complete

WRITING_ACTIVE
  → user sends text → AWE evaluation → score + feedback

ASSESSMENT_ACTIVE
  → special flow for certificate evaluation
```

**Rule:** Any unrecognised message in any state gets: *"Koi baat nahi! Yahan se shuru karein — [current activity prompt]"*

---

## Data Model

Minimal schema for Phase 1. Build clean, expand later.

```sql
-- Users
users (id, phone_number, name, l1_language, cefr_level, 
       xp_total, streak_days, onboarded_at, last_active_at)

-- Conversation state (also cached in Redis)
user_state (user_id, module, scenario, step, mode, 
            turns_json, awaiting, updated_at)

-- Sessions
sessions (id, user_id, module_type, started_at, 
          completed_at, xp_earned, metadata_json)

-- Vocabulary / SRS deck
vocabulary (id, user_id, word, l1_meaning, 
            srs_interval, srs_ease_factor, srs_due_at, 
            srs_correct_count, graduated)

-- Writing submissions
awe_submissions (id, user_id, prompt_id, submission_text,
                 score_task, score_grammar, score_vocab, 
                 score_coherence, ai_feedback_json, created_at)

-- Roleplay sessions  
roleplay_sessions (id, user_id, scenario_id, language_mode,
                   turns_json, final_score, completed_at)

-- Certificates
certificates (id, user_id, cefr_level, issued_at, 
              verification_code, pdf_url, image_url)

-- Badges
badges (id, user_id, badge_key, earned_at)
```

---

## Prompt Architecture

All Claude/Gemini prompts live in `/prompts/`. Each is a self-contained XML file with system instructions, context variables, output format, and negative examples.

| File | Model | Purpose |
|---|---|---|
| `prompts/didi-system.xml` | Sonnet | Didi's core persona — Hindi-switching, patient, Socratic, never gives direct answers |
| `prompts/roleplay-init.xml` | Sonnet | Set up scenario: context, Didi's role, Meera's goal, success criteria |
| `prompts/roleplay-turn.xml` | Sonnet | Process one roleplay exchange. Output: AI response + post-turn correction + XP |
| `prompts/debrief.xml` | Sonnet | Post-session summary: 1 strength, 1 improvement, 1 new phrase, XP earned |
| `prompts/awe-evaluate.xml` | Haiku | Score writing on 4 dimensions. Output: JSON scores + feedback |
| `prompts/tprs-story.xml` | Haiku | Generate story from vocabulary list + 3 comprehension questions |
| `prompts/content-score.xml` | Flash | Score YouTube transcript comprehensibility for a CEFR level |
| `prompts/srs-generate.xml` | Flash | Generate flashcard from a word. Output: sentence, Hindi meaning, pronunciation note |
| `prompts/quiz-evaluate.xml` | Flash | Evaluate baseline quiz answers. Output: CEFR level assignment |
| `prompts/adaptive.xml` | Haiku | Given session history signals, recommend difficulty adjustment |

**Prompt standards:**
- All structured outputs use XML tags: `<score>`, `<feedback>`, `<response>`, `<correction>`
- Every prompt includes: user's CEFR level, L1 language, name, last 3 session summaries
- Negative examples mandatory: *"Do NOT say X. Instead say Y."*
- Roleplay prompts: never instruct Claude to give the correct answer directly — always Socratic

---

## Language Architecture (Built for Global from Day 1)

Phase 1 ships Hindi only. But the codebase must treat language as a variable, not a hardcoded assumption.

```javascript
// Every prompt loader takes language as a parameter
const prompt = loadPrompt('didi-system', { 
  language: user.l1_language,    // 'hindi', 'tamil', 'yoruba', 'bahasa'
  cefr: user.cefr_level,
  name: user.name,
  target_language: user.target_language  // 'english', 'french', 'mandarin'
});
```

**Persona map (implement names, ship content progressively):**

| L1 Language | Persona Name | Region | Phase |
|---|---|---|---|
| Hindi | Didi | India — North/Central | **Phase 1** |
| Tamil | Akka | India — Tamil Nadu | Phase 2 |
| Telugu | Akka | India — Andhra/Telangana | Phase 2 |
| Marathi | Tai | India — Maharashtra | Phase 2 |
| Bengali | Didi | India — Bengal / Bangladesh | Phase 2 |
| Gujarati | Ben | India — Gujarat | Phase 3 |
| Kannada | Akka | India — Karnataka | Phase 3 |
| Malayalam | Chechi | India — Kerala | Phase 3 |
| Yoruba | Ìyá | Nigeria | Phase 4 |
| Bahasa | Ibu | Indonesia | Phase 5 |
| Arabic | Ukhti | MENA | Phase 5 |
| Portuguese | Mana | Brazil | Phase 5 |

**What changes per language:** persona prompt, scenario scripts, onboarding messages, SRS card translations, AiSensy approved templates.

**What never changes:** state machine, modules, SRS algorithm, AWE rubric, certificate system, all backend code.

Adding a new language = prompt engineering + content localisation. No new code.

---

## Success Metrics — Phase 1

### Engagement
| Metric | Target |
|---|---|
| Daily Active Users / Total Registered | ≥ 30% by Month 3 |
| Average session length | ≥ 14 minutes |
| 30-day retention | ≥ 45% |
| Roleplay completion rate | ≥ 65% of started scenarios |
| Morning nudge response rate | ≥ 70% reply within 24hrs |

### Learning
| Metric | Target |
|---|---|
| SRS retention at 30 days | ≥ 85% |
| AWE score improvement | ≥ 20% after 8 weeks |
| CEFR progression | ≥ 1 level within 6 months |
| A1 certificates issued | ≥ 10% of active students within 3 months |

### Empowerment
| Metric | Target |
|---|---|
| NPS | ≥ 60 |
| Real-world English use (self-reported) | ≥ 40% within 60 days |
| Certificate share rate (family WhatsApp) | ≥ 25% |
| Documented employment/income stories | ≥ 50 in Year 1 |

---

## Build Sequence

### Week 1–2: Foundation
- AiSensy webhook handler (receive + send messages)
- PostgreSQL schema + Redis state setup
- User onboarding flow — Hindi, 3 questions, baseline quiz
- CEFR assignment via Gemini Flash quiz evaluation
- State machine skeleton

### Week 3–4: Content Engine
- YouTube Data API integration
- Transcript extraction + comprehensibility scoring (Gemini Flash)
- Daily lesson delivery — video recommendation + vocabulary preview
- Comprehension question generation + evaluation

### Week 5–6: Roleplay
- Didi persona prompt (claude-didi-system.xml)
- 5 core scenarios scripted (doctor, school, bank, job interview, daily)
- Roleplay turn handler — Claude Sonnet
- Bilingual mode switching
- Post-scenario debrief

### Week 7: Retention
- SM-2 SRS algorithm
- Vocabulary auto-capture from sessions
- Daily SRS quiz flow via WhatsApp
- XP system + streak tracking + badges

### Week 8: Writing + Polish
- AWE writing prompt delivery + Claude Haiku evaluation
- Weekly progress card generation
- Story Boss Saturday flow
- TPRS story generation
- 10-user real-world test → iterate on prompts

### Phase 1.5 (post-PMF):
- Voice pipeline (Whisper + TTS)
- Certificate generation (PDF + QR)
- SHG group mode
- Tamil/Telugu language expansion

---

## What This Is Not (Phase 1)

- Not a web app (WhatsApp only)
- Not a voice app (text only until Phase 1.5)
- Not multi-language (Hindi only until Phase 2)
- Not an OpenMAIC multi-agent classroom (future consideration)
- Not a marketplace or social platform

**Every feature not on this list is a Phase 2 conversation.**

---

## The Bigger Picture

Phase 1 proves: *does Didi actually help Meera learn English?*

If yes, everything else follows:

- South Indian languages open 400M more users with 4-week sprints
- Each new language = prompt localisation, no new code
- Bangladesh, Sri Lanka, Nepal = near-zero incremental work
- Nigeria (Yoruba/Hausa/Igbo → English) = first international market
- Indonesia (Bahasa → English) = Southeast Asia entry
- Brazil (Portuguese → English) = Latin America
- Eventually: any L1 → any L2, any country, any culture

**Duolingo built for the 1 billion who are already educated and digitally comfortable.**

**Skill Ninja is building for the other 3 billion.**

The wedge is Meera in Jaipur. The vision is every woman in the world who has been told — by circumstance, by poverty, by geography, by the men around her — that language learning is not for her.

It is. And it fits in her WhatsApp.

---

*Skill Ninja PRD v1 — Hindi-first. Built for the world.*