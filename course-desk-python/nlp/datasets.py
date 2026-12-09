"""Load labeled reference datasets and map detailed labels to inbox tabs."""
from functools import lru_cache

from nlp.scoring import ROOT
import json

GROUPS = {
    "concerns": "Concerns",
    "unrelated": "Unrelated",
    "access-issues": "Access Issues",
    "inquiries": "Inquiries",
    "excuses": "Excuses",
}
TABS = {"all": "All Concerns", "urgency": "Urgency", **GROUPS, "archived": "Archived Tickets"}


@lru_cache(maxsize=1)
def load_categories():
    categories = {}
    for group in GROUPS:
        path = ROOT / "data" / "categories" / f"{group}.json"
        definitions = json.loads(path.read_text(encoding="utf-8-sig"))
        for key, definition in definitions.items():
            if key in categories:
                raise ValueError(f"Duplicate category ID: {key}")
            categories[key] = {**definition, "group": group}
    return categories


def ticket_group(analysis):
    group = analysis.get("group")
    if group in GROUPS:
        return group
    for definition in load_categories().values():
        if definition["category"] == analysis["category"]:
            return definition["group"]
    # Earlier snapshots can contain labels retired from the dataset.
    classification = analysis["classification"]
    if classification == "Ordinary question":
        return "inquiries"
    return "concerns" if classification == "Student concern" else "unrelated"
