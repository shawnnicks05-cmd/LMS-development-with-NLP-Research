"""Research priority calculation and configurable text cues."""
from functools import lru_cache
import json
import math
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
DEADLINE = re.compile(r"\b(?:due\s+(?:today|tonight|tomorrow|soon)|tomorrow|tonight|bukas|agad|asap|immediate(?:ly)?|urgently?|in (?:a few minutes|one hour|an hour)|apurahan)\b", re.I)
BLOCKER = re.compile(r"\b(?:can(?:not|'t)|unable to|denied|blocked|locked|won't|hindi|ayaw|error|emergency|naaksidente)\b", re.I)
ACADEMIC_IMPACT = re.compile(r"\b(?:defen[cs]e|final exam(?:ination)?|examination|required materials|research defense)\b", re.I)
NEGATION = re.compile(r"\b(?:not|never|no|hindi|di)\s+(?:\w+\s+)?$")


@lru_cache(maxsize=1)
def config():
    return json.loads((ROOT / "data" / "scoring.json").read_text(encoding="utf-8-sig"))


def normalize(text):
    return " ".join(text.lower().replace("’", "'").split())


@lru_cache(maxsize=1)
def sentiment_pattern():
    entries = config()["sentimentLexicon"]
    phrases = "|".join(map(re.escape, sorted(entries, key=len, reverse=True)))
    return re.compile(r"(?<!\w)(?:" + phrases + r")(?!\w)") if phrases else None


def sentiment(text):
    text = normalize(text)
    lexicon = config()["sentimentLexicon"]
    pattern = sentiment_pattern()
    values = []
    if pattern:
        for match in pattern.finditer(text):
            value = lexicon[match.group()]
            values.append(-value if NEGATION.search(text[:match.start()]) else value)
    return math.fsum(values) / len(values) if values else 0.0


def weighted_priority(factors):
    settings = config()
    score = math.fsum(factors[key] * weight for key, weight in settings["weights"].items())
    thresholds = settings["thresholds"]
    label = "High" if score >= thresholds["high"] else "Medium" if score >= thresholds["medium"] else "Low"
    return score, label


def assess(key, classification, text, urgency_similarity=0, distinct_reports=1):
    settings = config()
    profile = settings["profiles"].get(key)
    if profile is None and classification in ("Student concern", "Ordinary question"):
        profile = settings["profiles"]["generalConcern" if classification == "Student concern" else "schedule"]
    factors = dict.fromkeys(settings["weights"], 0.0)
    signed_sentiment = sentiment(text)
    if profile:
        factors.update(profile)
        plain = normalize(text)
        urgent = bool(DEADLINE.search(plain))
        blocked = bool(BLOCKER.search(plain))
        if urgent:
            factors["urgency"] = 1.0
        elif urgency_similarity >= 0.72:
            factors["urgency"] = max(factors["urgency"], min(urgency_similarity, 1.0))
        if blocked and (key == "access" or urgent):
            factors["severity"] = max(factors["severity"], 0.9)
        if ACADEMIC_IMPACT.search(plain):
            factors["academicImportance"] = 1.0
        factors["negativeSentiment"] = max(0.0, -signed_sentiment)
        factors["frequency"] = min(distinct_reports / settings["frequencyCap"], 1.0)
    score, label = weighted_priority(factors)
    if not profile:
        reason = "The message does not describe an actionable academic concern."
    else:
        cues = []
        if factors["urgency"] >= 0.72:
            cues.append("time pressure")
        if factors["severity"] >= 0.8:
            cues.append("a significant blocker")
        if factors["academicImportance"] >= 0.9:
            cues.append("an important academic requirement")
        if distinct_reports > 1:
            cues.append("similar reports from multiple students")
        if factors["negativeSentiment"] > 0.2:
            cues.append("negative wording")
        reason = "The message indicates " + ", ".join(cues) + "." if cues else "The category indicates routine academic impact and no strong urgency cue."
    return {
        "priority": label,
        "priorityScore": round(score, 4),
        "priorityFactors": {key: round(value, 4) for key, value in factors.items()},
        "sentimentScore": round(signed_sentiment, 4),
        "reason": reason,
    }
