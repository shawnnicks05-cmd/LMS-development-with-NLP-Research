"""Generate short titles using text evidence and category-specific patterns."""
from functools import lru_cache
import json
import re

from nlp.scoring import ROOT, normalize

EXTENSION = re.compile(r"\b(?:extension|extend|dagdag na oras|more time|extra time|palugit|submit (?:it )?(?:next|later))\b", re.I)
ABSENCE = re.compile(r"\b(?:absen\w*|missed class|cannot attend|can't attend|hindi (?:po )?ako (?:nakapasok|makakapasok))\b", re.I)
BLOCKER = re.compile(r"\b(?:denied|cannot|can't|unable|won't|blocked|locked|ayaw|hindi)\b", re.I)
SUBJECTS = re.compile(
    r"\b(?:chapter\s+\d{1,3}|module\s+\d{1,3}|assignment\s+\d{1,3}|"
    r"defen[cs]e guide|research materials|submission portal|exam link|text normalization|"
    r"assigned chapter|final project|final exam|course file|course module|portal|assignment|module|chapter|"
    r"activity|exam|class|file|link)\b", re.I,
)
@lru_cache(maxsize=1)
def patterns():
    return json.loads((ROOT / "data" / "title_patterns.json").read_text(encoding="utf-8-sig"))


def message_title(text, fallback):
    words = re.findall(r"[a-z0-9]+(?:'[a-z0-9]+)*", text)
    return " ".join(word.capitalize() for word in words[:4]) if words else fallback


def generate_title(message, analysis):
    text = normalize(message)
    key = analysis.get("categoryId", "other")
    if key == "excuse":
        key = "extension" if EXTENSION.search(text) else "absence" if ABSENCE.search(text) else "late_submission"
    if key in ("coursework", "generalConcern") and re.search(
        r"\b(?:explain|confused|clarify|don't understand|cannot understand|hindi ko maintindihan)\b", text
    ):
        key = "clarification"
    pattern = patterns().get(key, patterns()["other"])
    sentences = re.split(r"(?<=[.!?])\s+", text)
    if key in ("access", "extension", "absence"):
        cue = {"access": BLOCKER, "extension": EXTENSION, "absence": ABSENCE}[key]
        sentences = [sentence for sentence in sentences if cue.search(sentence)]
    subject = next((match.group() for sentence in sentences if (match := SUBJECTS.search(sentence))), None)
    if not subject and key == "extension":
        subjects = set(SUBJECTS.findall(text))
        if len(subjects) == 1:
            subject = subjects.pop()
    if subject == "class" and key == "schedule":
        title = pattern["fallback"]
    elif subject and "pattern" in pattern:
        title = pattern["pattern"].format(subject=subject.capitalize() if subject.startswith("chapter ") else subject)
    else:
        title = pattern["fallback"]
    return message_title(text, title)
