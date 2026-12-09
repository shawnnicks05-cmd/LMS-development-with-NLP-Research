"""Ticket operations shared by the Flask views and analyzer."""
from datetime import datetime, timezone
import re
from uuid import uuid4

from nlp.analyzer import URGENCY, classify_scores, read_data

STUDENT = "Shawn Clyde Ares"
COURSES = {
    "research": {"code": "RES 11049", "title": "Methods of Research in Computing", "professor": "Prof. Petralba"},
    "nlp": {"code": "NLP 11053", "title": "Natural Language Processing", "professor": "Prof. Magto"},
    "vision": {"code": "CV 11076", "title": "Computer Vision", "professor": "Prof. Tejana"},
}
ROLES = ("Student", "Professor", "Administrator")
STATUSES = ("Open", "In progress", "Waiting for student", "Resolved")
PRIORITIES = ("High", "Medium", "Low")
TABS = ("Concerns", "Questions", "Other messages", "Archived tickets")
CUES = {
    "access": r"\b(?:access|permission|locked|ma[- ]?open|can(?:not|'t) open)\b",
    "grade": r"\b(?:grade|score|mark|grado)\b",
    "schedule": r"\b(?:schedule|what time|what day|anong oras|kailan)\b",
    "unrelated": r"\b(?:mall|shopping)\b",
    "clarification": r"\b(?:confus\w*|understand|maintindihan|nahihirapan)\b",
    "coursework": r"\b(?:assignment|module|submission|submit|upload|chapter|extension|defense|exam|requirement)\b",
    "generalConcern": r"\b(?:help|problem|issue|need|tulong)\b",
}


def now():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def belongs(ticket):
    return ticket["student"] in (STUDENT, "Alex Rivera")


def priority(ticket):
    return ticket.get("override") or ticket["analysis"]["priority"]


def ticket_tab(ticket):
    if ticket.get("professorArchived"):
        return "Archived tickets"
    classification = ticket["analysis"]["classification"]
    if classification == "Ordinary question":
        return "Questions"
    if classification in ("Greeting", "Unrelated discussion", "Other message"):
        return "Other messages"
    return "Concerns"


def student_text(ticket):
    return " ".join(message["text"] for message in ticket["messages"] if message["role"] == "Student")


def fallback(text):
    cleaned = text.lower().replace("’", "'")
    greeting = re.fullmatch(r"[\W]*(?:(?:hi|hello|hey|good\s?morning|good evening|sir|miss|ma'am|po|thanks)[\W]*)+", cleaned)
    category = "greeting" if greeting else next(
        (key for key, pattern in CUES.items() if re.search(pattern, cleaned)),
        "generalConcern" if URGENCY.search(cleaned) else "other",
    )
    result = classify_scores(read_data("categories.json"), {category: 0}, 0, cleaned)
    result.pop("model")
    result.pop("semanticScore")
    return result


def add_event(ticket, label, at):
    ticket["updatedAt"] = at
    ticket.setdefault("events", []).append({"id": str(uuid4()), "text": label, "at": at})


def message_text(form):
    value = form.get("message", "").strip()
    if not value or len(value) > 2000:
        raise ValueError("Enter a message of up to 2,000 characters.")
    return value


def apply_action(state, role, course, form):
    kind = form.get("action")
    at = now()
    if kind == "create" and role == "Student" and course in COURSES:
        text = message_text(form)
        identifier = "CD-" + str(uuid4())
        analysis = fallback(text)
        subject = " ".join(text.split())
        title = analysis["category"] if analysis["classification"] == "Greeting" else (
            subject[:63].rstrip() + "…" if len(subject) > 64 else subject.rstrip(".!?")
        )
        ticket = {
            "id": identifier, "title": title or analysis["category"], "course": course,
            "student": STUDENT, "status": "Open", "assignee": COURSES[course]["professor"],
            "override": "", "archived": False, "professorArchived": False, "unread": False,
            "analysis": analysis, "messages": [{"id": identifier, "role": role, "text": text, "at": at}],
        }
        add_event(ticket, "Ticket opened", at)
        add_event(ticket, "Assigned to " + ticket["assignee"], at)
        state["tickets"].insert(0, ticket)
        return identifier, identifier

    ticket = next((item for item in state["tickets"] if item["id"] == form.get("ticket")), None)
    if not ticket or (role == "Student" and not belongs(ticket)) or (role == "Professor" and ticket["course"] != course):
        raise ValueError("This ticket is unavailable in this view.")

    value = form.get("value", "")
    identifier = ticket["id"]
    if kind == "reply" and role != "Administrator" and ticket["status"] != "Resolved":
        hidden = ticket.get("archived" if role == "Student" else "professorArchived")
        if hidden:
            raise ValueError("Restore the ticket before replying.")
        message_id = str(uuid4())
        ticket["messages"].append({"id": message_id, "role": role, "text": message_text(form), "at": at})
        ticket["unread"] = role == "Professor"
        if role == "Student":
            ticket["analysis"] = fallback(student_text(ticket))
            if ticket["status"] == "Waiting for student":
                ticket["status"] = "In progress"
        add_event(ticket, f"{role} replied", at)
        return identifier, message_id if role == "Student" else None
    if kind == "archive" and role in ("Student", "Professor") and value in ("yes", "no"):
        field = "archived" if role == "Student" else "professorArchived"
        ticket[field] = value == "yes"
        if role == "Professor":
            add_event(ticket, "Removed from professor inbox" if value == "yes" else "Restored to professor inbox", at)
    elif kind == "read" and role == "Student":
        ticket["unread"] = False
    elif kind == "status" and role != "Student" and value in STATUSES:
        ticket["status"] = value
        add_event(ticket, "Status changed to " + value, at)
    elif kind == "assign" and role == "Administrator" and value in ("", COURSES[ticket["course"]]["professor"], "LMS support"):
        ticket["assignee"] = value
        add_event(ticket, f"Assigned to {value}" if value else "Ticket unassigned", at)
    elif kind == "priority" and role == "Professor" and value in ("", *PRIORITIES):
        ticket["override"] = value
        add_event(ticket, f"Priority set to {value}" if value else "Suggested priority restored", at)
    else:
        raise ValueError("This action is unavailable.")
    return identifier, None
