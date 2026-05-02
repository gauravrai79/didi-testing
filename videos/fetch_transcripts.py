"""
fetch_transcripts.py
====================
Scans a pool of candidate YouTube videos, finds which ones actually have
English captions, picks the best 5 per CEFR level, fetches their full
transcripts, and saves the final JSON.

SETUP (one-time):
    pip install youtube-transcript-api

RUN:
    python fetch_transcripts.py

OUTPUT:
    english_learning_videos_final.json  (same folder as this script)
"""

from youtube_transcript_api import YouTubeTranscriptApi
import json, time, sys, os

# ─────────────────────────────────────────────────────────────────────────────
# CANDIDATE POOL
# More candidates than needed per level — the script picks the ones that
# actually have English captions. Add more here anytime; the script adapts.
# ─────────────────────────────────────────────────────────────────────────────

CANDIDATES = {

    "A1": [
        # Very basic, slow speech, everyday topics
        # These channels speak primarily in English → YouTube auto-captions in English
        ("egbrk1PPGmU", "A1 English Listening Practice – Cooking (Learn 50 Easy Words)"),
        ("uVGV8LG3HHM", "A1 English Listening Practice – Cooking Slow & Clear"),
        ("WMMKvgDxdTE", "Food & Cooking: Easy English Conversation – Beginner Listening"),
        ("hGoCfa5wzYY", "Greetings & Introductions – Daily English Podcast A1–A2"),
        ("hhGkrCK6hyE", "A1 English Vocabulary – Food"),
        ("kTmPQc1u4AU", "Food and Meals – A1 English Vocabulary"),
        ("2TxVyxrOp0s", "Greetings and Introductions A1"),
        ("cIgYoYdb2MA", "English Beginner A1 – Greetings and Introductions"),
        ("7aWhs5G6I-I", "English Conversation – Greeting and Introduction for Beginners"),
        ("EMLndzr_2ms", "Oxford English Listening A1 – In the Kitchen"),
        ("c9NLSQc5vD8", "School Daily Conversation in English – Learn English Together"),
        ("T5c-n80NDSQ", "Food and Drinks Vocabulary – English for Beginners A1–A2"),
        ("fasGl2wTqT0", "Learn Food Prep Vocabulary – Cooking in English ESL Lesson"),
        ("iRUWzeEGI44", "Learn 100+ Common Foods & Dishes in English – Food Vocabulary"),
    ],

    "A2": [
        # Elementary — short conversations, daily life, basic workplace
        ("X9XiPOmvpOA", "SLOW Beginner English: Food and Drink – Learn English with Camille"),
        ("_WPdR2KoAyQ", "Cooking & Food – Beginner English Listening Practice A1/A2"),
        ("SlTrn13aez4", "Talk About Food and Cooking in English – Spoken English Lesson"),
        ("ZcmTcBlDt9k", "Giving Cooking Instructions in English – Free Spoken English Lesson"),
        ("B5kijLQKWf8", "Kitchen and Cooking Vocabulary – English Lesson"),
        ("VCKaV2p9t5Y", "Speaking Skills Practice – An Interview (Upper Intermediate)"),
        ("cNVewJk9Dfc", "Practice Natural English at Home – Real-Life Vlog with Subtitles"),
        ("9ifQ3xRz4hM", "Learning Multiple Languages – 6 Minute English BBC"),
        ("Y3vHuw97AiA", "The Future of Food – 6 Minute English BBC"),
        ("bKfFvme1b8I", "6 Minute English – Food Mega-class BBC"),
        ("whb80ZkoxRY", "6 Minute English – Fashion and Shopping BBC"),
    ],

    "B1": [
        # Intermediate — longer sentences, real-life topics, opinions
        ("RoUdy0-Qo3E", "Can He Become a Chef? English Story B1/B2 – Oxford Online English"),
        ("u3zEwCMhipQ", "The Future of Work – British English Listening B1/B2"),
        ("cNVewJk9Dfc", "Practice Natural English at Home – Real-Life Vlog with Subtitles"),
        ("SlTrn13aez4", "Talk About Food and Cooking in English – Spoken English Lesson"),
        ("VCKaV2p9t5Y", "Speaking Skills Practice – An Interview B2"),
        ("9ifQ3xRz4hM", "Learning Multiple Languages – 6 Minute English BBC"),
        ("Y3vHuw97AiA", "The Future of Food – 6 Minute English BBC"),
        ("AGYPb0eeIs8", "Let's Agree to Disagree – Let's Learn English Lesson 37"),
        ("FpCQfJLD4K8", "It's Unbelievable! – Let's Learn English Lesson 39"),
        ("hWgXavrZAXU", "Dream a Little Dream – Let's Learn English Level 2 Lesson 30"),
        ("yjFq34vMMJQ", "I Feel Super! – Let's Learn English Level 2 Lesson 24"),
        ("O08F0xp1UGk", "Visit to Peru – Let's Learn English Level 2 Lesson 10"),
        ("WoJVDTaQQ5A", "Let's Learn English Level 2 Lesson 8"),
    ],

    "B2": [
        # Upper-intermediate — fast natural speech, complex topics
        # BBC 6 Minute English always has captions → these should all pass
        ("vdS3QBy9WeU", "6 Minute English: Bitter food, better health?"),
        ("AlrXqakHPuk", "6 Minute English: What decides our taste?"),
        ("RS4MrptnnP8", "6 Minute English: Tech that refuses to die"),
        ("7L2oJIob6X0", "6 Minute English: Did Taylor Swift fans cause an earthquake?"),
        ("4KcXgXgSxDI", "6 Minute English: Becoming a musician"),
        ("9ifQ3xRz4hM", "6 Minute English: Learning multiple languages"),
        ("Y3vHuw97AiA", "6 Minute English: The future of food"),
        ("u3zEwCMhipQ", "British English Listening – The Future of Work B1/B2"),
        ("VCKaV2p9t5Y", "Speaking Skills Practice: An Interview – Upper Intermediate B2"),
    ],
}

VIDEOS_PER_LEVEL = 5          # how many to pick per level
PAUSE_SCAN      = 0.8         # seconds between scan checks (faster)
PAUSE_FETCH     = 1.5         # seconds between full transcript fetches
MAX_RETRIES     = 3


# ─────────────────────────────────────────────────────────────────────────────
# CORE FUNCTIONS
# ─────────────────────────────────────────────────────────────────────────────

def has_english_transcript(api, video_id: str) -> bool:
    """Quick check: does this video have any English transcript?"""
    try:
        tlist = api.list(video_id)
        for lang in ["en", "en-US", "en-GB", "en-IN", "en-AU"]:
            try:
                tlist.find_manually_created_transcript([lang])
                return True
            except Exception:
                pass
            try:
                tlist.find_generated_transcript([lang])
                return True
            except Exception:
                pass
        return False
    except Exception:
        return False


def fetch_transcript(api, video_id: str) -> str | None:
    """Fetch and clean a full English transcript. Returns None on failure."""
    for attempt in range(1, MAX_RETRIES + 1):
        try:
            tlist = api.list(video_id)
            for lang in ["en", "en-US", "en-GB", "en-IN", "en-AU"]:
                for finder in [
                    lambda l: tlist.find_manually_created_transcript([l]),
                    lambda l: tlist.find_generated_transcript([l]),
                ]:
                    try:
                        fetched = finder(lang).fetch()
                        return " ".join(
                            e.get("text", "").replace("\n", " ").strip()
                            for e in fetched
                            if e.get("text", "").strip()
                        )
                    except Exception:
                        pass
            return None
        except Exception as e:
            if attempt < MAX_RETRIES:
                print(f"      ↻ Retry {attempt}/{MAX_RETRIES}…")
                time.sleep(3 * attempt)
            else:
                return None


# ─────────────────────────────────────────────────────────────────────────────
# MAIN
# ─────────────────────────────────────────────────────────────────────────────

def main():
    api = YouTubeTranscriptApi()

    # ── PHASE 1: Scan candidates ──────────────────────────────────────────────
    print("\n" + "═"*62)
    print("  PHASE 1 — Scanning candidates for English captions…")
    print("═"*62)

    selected: dict[str, list[tuple[str, str]]] = {}

    for level, candidates in CANDIDATES.items():
        print(f"\n[{level}] Testing {len(candidates)} candidates…")
        found = []
        for video_id, title in candidates:
            if len(found) >= VIDEOS_PER_LEVEL:
                break
            sys.stdout.write(f"  {video_id}  {title[:45]:<45}  ")
            sys.stdout.flush()
            ok = has_english_transcript(api, video_id)
            print("✓ has captions" if ok else "✗ no English captions")
            if ok:
                found.append((video_id, title))
            time.sleep(PAUSE_SCAN)

        selected[level] = found
        short = len(found)
        print(f"  → {short}/{VIDEOS_PER_LEVEL} found for {level}", end="")
        if short < VIDEOS_PER_LEVEL:
            print(f"  ⚠ only {short} — add more candidates for this level")
        else:
            print()

    # ── PHASE 2: Fetch full transcripts ───────────────────────────────────────
    print("\n" + "═"*62)
    print("  PHASE 2 — Fetching full transcripts…")
    print("═"*62 + "\n")

    results = []
    total   = sum(len(v) for v in selected.values())
    idx     = 0

    for level, videos in selected.items():
        for video_id, title in videos:
            idx += 1
            print(f"[{idx:02d}/{total}] [{level}] {title[:58]}")
            print(f"          youtube.com/watch?v={video_id}")

            transcript = fetch_transcript(api, video_id)

            if transcript:
                wc = len(transcript.split())
                print(f"    ✓ {wc} words")
            else:
                print("    ✗ Could not fetch — using placeholder")
                transcript = (
                    "[TRANSCRIPT NOT AVAILABLE — open YouTube, "
                    "click ⋮ → Show transcript, copy text here]"
                )

            results.append({
                "videoId":    video_id,
                "title":      title,
                "cefrLevel":  level,
                "transcript": transcript,
            })

            if idx < total:
                time.sleep(PAUSE_FETCH)

    # ── Save ──────────────────────────────────────────────────────────────────
    out_path = os.path.join(
        os.path.dirname(os.path.abspath(__file__)),
        "english_learning_videos_final.json"
    )
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=2)

    # ── Summary ───────────────────────────────────────────────────────────────
    ok_count = sum(1 for r in results if "[TRANSCRIPT NOT AVAILABLE" not in r["transcript"])
    print(f"\n{'─'*62}")
    print(f"Done!  {ok_count}/{len(results)} transcripts fetched successfully.")
    print(f"\nSelected videos by level:")
    for level, videos in selected.items():
        print(f"  {level}: {len(videos)} video(s)")
        for vid_id, title in videos:
            print(f"       {vid_id}  {title[:50]}")
    print(f"\nSaved to:\n  {out_path}")
    print('─'*62)


if __name__ == "__main__":
    try:
        from youtube_transcript_api import YouTubeTranscriptApi
    except ImportError:
        print("\nRun first:  pip install youtube-transcript-api\n")
        sys.exit(1)
    main()