"""Evaluate CourseDesk predictions against labeled examples."""
import argparse
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

FIELDS = ("classification", "category", "priority")
ROOT = Path(__file__).resolve().parent.parent


def load_cases(path):
    cases = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(cases, list) or not cases:
        raise ValueError("The dataset must be a nonempty JSON array.")
    ids = set()
    for index, case in enumerate(cases, 1):
        fields = ("id", "message", *FIELDS)
        if not isinstance(case, dict) or any(
            not isinstance(case.get(field), str) or not case[field].strip()
            for field in fields
        ):
            raise ValueError(f"Row {index} needs nonempty values for {', '.join(fields)}.")
        if case["id"] in ids:
            raise ValueError(f"Duplicate ID: {case['id']}")
        if case["priority"] not in {"High", "Medium", "Low"}:
            raise ValueError(f"Invalid priority in row {index}.")
        ids.add(case["id"])
    return cases


def counts(expected, predicted, label):
    true_positive = sum(a == b == label for a, b in zip(expected, predicted))
    return true_positive, expected.count(label), predicted.count(label)


def report(cases, predictions):
    for field in FIELDS:
        expected = [case[field] for case in cases]
        predicted = [predictions[case["id"]][field] for case in cases]
        labels = sorted(set(expected) | set(predicted))
        scores = []
        for label in labels:
            true_positive, actual, selected = counts(expected, predicted, label)
            scores.append(2 * true_positive / (actual + selected))
        correct = sum(a == b for a, b in zip(expected, predicted))
        print(f"  {field}: accuracy {correct}/{len(cases)} ({correct / len(cases):.1%}), "
              f"macro-F1 {sum(scores) / len(scores):.3f}")
        if field == "priority":
            true_positive, actual, _ = counts(expected, predicted, "High")
            print(f"    High-priority recall: {true_positive}/{actual}" if actual
                  else "    High-priority recall: unavailable (no High cases)")
        for case, actual, result in zip(cases, expected, predicted):
            if actual != result:
                print(f"    {case['id']}: expected {actual}; predicted {result}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dataset", type=Path)
    parser.add_argument("--mode", choices=("rules", "semantic", "both"), default="rules")
    args = parser.parse_args()
    try:
        dataset = args.dataset.resolve()
        cases = load_cases(dataset)
        modes = ("rules", "semantic") if args.mode == "both" else (args.mode,)
        with TemporaryDirectory() as directory:
            output = Path(directory) / "predictions.json"
            for mode in modes:
                if mode == "semantic":
                    sys.path.insert(0, str(ROOT))
                    from nlp.analyzer import analyze
                    predictions = [{"id": case["id"], **analyze(case["message"])} for case in cases]
                    print(f"{mode} ({len(cases)} cases)")
                    report(cases, {item["id"]: item for item in predictions})
                    continue
                subprocess.run(
                    ["node", str(ROOT / "scripts" / "predict.mjs"), mode, str(dataset), str(output)],
                    cwd=ROOT, check=True,
                )
                predictions = json.loads(output.read_text(encoding="utf-8"))
                print(f"{mode} ({len(cases)} cases)")
                report(cases, {item["id"]: item for item in predictions})
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"Evaluation failed: {error}\n")


if __name__ == "__main__":
    main()
