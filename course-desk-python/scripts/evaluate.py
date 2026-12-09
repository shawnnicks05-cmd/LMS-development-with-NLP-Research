"""Evaluate CourseDesk against labeled messages kept out of category examples."""
import argparse
import json
from pathlib import Path

from nlp.analyzer import analyze
from nlp.datasets import GROUPS, load_categories
from nlp.scoring import normalize, ROOT
from nlp.titles import generate_title
from python_web.tickets import fallback


def accuracy_and_f1(expected, predicted):
    labels = set(expected) | set(predicted)
    scores = [
        2 * sum(want == label == got for want, got in zip(expected, predicted)) /
        (expected.count(label) + predicted.count(label))
        for label in labels
    ]
    return sum(want == got for want, got in zip(expected, predicted)) / len(expected), sum(scores) / len(scores)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", type=Path, default=ROOT / "data" / "evaluation.json")
    parser.add_argument("--mode", choices=("rules", "semantic"), default="rules")
    args = parser.parse_args()
    cases = json.loads(args.dataset.read_text(encoding="utf-8-sig"))
    if not isinstance(cases, list) or not cases:
        parser.error("The evaluation data must be a nonempty list.")
    references = {normalize(example) for category in load_categories().values() for example in category["examples"]}
    seen = set()
    for case in cases:
        if (not isinstance(case, dict)
            or not all(isinstance(case.get(field), str) and case[field].strip()
                       for field in ("id", "message", "title"))
            or case.get("category") not in GROUPS
            or case.get("priority") not in ("High", "Medium", "Low")
            or not isinstance(case.get("urgent"), bool)
            or case["id"] in seen):
            parser.error("Each case needs a unique id, message, category, urgent flag, priority and reference title.")
        seen.add(case["id"])
        if normalize(case["message"]) in references:
            parser.error(f"{case['id']} also appears in the category examples.")
    predict = analyze if args.mode == "semantic" else fallback
    predictions = [predict(case["message"]) for case in cases]
    for field, expected, predicted in (
        ("Category", [case["category"] for case in cases], [item["group"] for item in predictions]),
        ("Priority", [case["priority"] for case in cases], [item["priority"] for item in predictions]),
        ("Urgency", [case["urgent"] for case in cases],
         [item["priorityFactors"]["urgency"] >= 0.72 for item in predictions]),
    ):
        accuracy, f1 = accuracy_and_f1(expected, predicted)
        print(f"{field}: accuracy {accuracy:.1%}, macro-F1 {f1:.3f}")
        for case, want, got in zip(cases, expected, predicted):
            if want != got:
                print(f"  {case['id']}: expected {want}; predicted {got}")
    high = sum(case["priority"] == "High" for case in cases)
    hits = sum(case["priority"] == item["priority"] == "High" for case, item in zip(cases, predictions))
    print(f"High-priority recall: {hits}/{high}" if high else "High-priority recall: no High cases")
    print("Title review (check meaning and factual detail; exact wording may differ):")
    for case, item in zip(cases, predictions):
        print(f"  {case['id']}: {generate_title(case['message'], item)} | reference: {case['title']}")


if __name__ == "__main__":
    main()
