"""Ticket operations shared by the Flask views and analyzer."""
from datetime import datetime, timezone
import re
from uuid import uuid4

from nlp.analyzer import URGENCY, classify_scores
from nlp.datasets import load_categories
from nlp.titles import ABSENCE, EXTENSION, generate_title
from nlp.scoring import normalize

STUDENT = "Shawn Clyde Ares"
COURSES = {
    "research": {"code": "RES 11049", "title": "Methods of Research in Computing", "professor": "Prof. Petralba"},
    "nlp": {"code": "NLP 11053", "title": "Natural Language Processing", "professor": "Prof. Magto"},
    "vision": {"code": "CV 11076", "title": "Computer Vision", "professor": "Prof. Tejana"},
}
ROLES = ("Student", "Professor", "Administrator")
STATUSES = ("Open", "In progress", "Waiting for student", "Resolved")
PRIORITIES = ("High", "Medium", "Low")
ALL_TICKETS = "all"
ARCHIVED_TICKETS = "archived"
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


def related_messages(state, course, excluded_id=""):
    return [
        (ticket["analysis"]["category"], STUDENT if belongs(ticket) else ticket["student"], student_text(ticket))
        for ticket in state["tickets"]
        if ticket["course"] == course and ticket["id"] != excluded_id and ticket["status"] != "Resolved"
    ]


def student_text(ticket):
    return " ".join(message["text"] for message in ticket["messages"] if message["role"] == "Student")


def fallback(text, related=()):
    cleaned = text.lower().replace("’", "'")
    greeting = re.fullmatch(r"[\W]*(?:(?:hi|hello|hey|good\s?morning|good evening|sir|miss|ma'am|po|thanks)[\W]*)+", cleaned)
    category = "excuse" if EXTENSION.search(cleaned) or ABSENCE.search(cleaned) else "greeting" if greeting else next(
        (key for key, pattern in CUES.items() if re.search(pattern, cleaned)),
        "generalConcern" if URGENCY.search(cleaned) else "other",
    )
    categories = load_categories()
    matching_students = {name for label, name, message in related
                         if name != STUDENT and label == categories[category]["category"]
                         and normalize(message) == normalize(text)}
    result = classify_scores(categories, {category: 0}, 0, cleaned, 1 + len(matching_students))
    result.pop("model")
    result.pop("semanticScore")
    return result


def read_positions(ticket):
    if "readPositions" in ticket:
        return ticket["readPositions"]
    messages = ticket["messages"]
    end = len(messages)
    latest_reply = next((index for index in range(end - 1, -1, -1)
                         if messages[index]["role"] == "Professor"), None)
    return {
        "Student": latest_reply if ticket.get("unread") and latest_reply is not None else end,
        "Professor": end,
    }


def unread_count(ticket, role):
    if role not in ("Student", "Professor"):
        return 0
    start = read_positions(ticket).get(role, 0)
    return sum(message["role"] != role for message in ticket["messages"][start:])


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
        analysis = fallback(text, related_messages(state, course))
        ticket = {
            "id": identifier, "title": generate_title(text, analysis), "course": course,
            "student": STUDENT, "status": "Open", "assignee": COURSES[course]["professor"],
            "override": "", "archived": False, "professorArchived": False, "unread": False,
            "readPositions": {"Student": 1, "Professor": 0}, "titlePending": True,
            "analysis": analysis, "messages": [{"id": identifier, "role": role, "text": text, "at": at}],
        }
        add_event(ticket, "Ticket opened", at)
        add_event(ticket, "Assigned to " + ticket["assignee"], at)
        state["tickets"].insert(0, ticket)
        return identifier, identifier

    ticket = next((item for item in state["tickets"] if item["id"] == form.get("ticket")), None)
    if not ticket or (role == "Student" and not belongs(ticket)) or (role == "Professor" and ticket["course"] != course):
        raise ValueError("This ticket is unavailable in this view.")

    if role in ("Student", "Professor") and ticket.get("studentDeleted" if role == "Student" else "professorDeleted"):
        raise ValueError("This ticket has been removed from your archive.")

    value = form.get("value", "")
    identifier = ticket["id"]
    if kind == "reply" and role != "Administrator" and ticket["status"] != "Resolved":
        hidden = ticket.get("archived" if role == "Student" else "professorArchived")
        if hidden:
            raise ValueError("Restore the ticket before replying.")
        message_id = str(uuid4())
        positions = ticket.setdefault("readPositions", read_positions(ticket))
        ticket["messages"].append({"id": message_id, "role": role, "text": message_text(form), "at": at})
        positions[role] = len(ticket["messages"])
        ticket["unread"] = bool(unread_count(ticket, "Student"))
        if role == "Student":
            ticket["analysis"] = fallback(student_text(ticket), related_messages(state, ticket["course"], identifier))
            if ticket["status"] == "Waiting for student":
                ticket["status"] = "In progress"
        add_event(ticket, f"{role} replied", at)
        return identifier, message_id if role == "Student" else None
    if kind == "archive" and role in ("Student", "Professor") and value in ("yes", "no"):
        field = "archived" if role == "Student" else "professorArchived"
        ticket[field] = value == "yes"
        if role == "Professor":
            add_event(ticket, "Removed from professor inbox" if value == "yes" else "Restored to professor inbox", at)
    elif kind == "delete_archive" and role in ("Student", "Professor"):
        archive_field = "archived" if role == "Student" else "professorArchived"
        if not ticket.get(archive_field):
            raise ValueError("Archive the ticket before deleting it from your archive.")
        ticket["studentDeleted" if role == "Student" else "professorDeleted"] = True
        add_event(ticket, f"Removed from {role.lower()} archive", at)
    elif kind == "read" and role in ("Student", "Professor"):
        position = next((index for index, message in enumerate(ticket["messages"], 1)
                         if message["id"] == form.get("through")), None)
        if position is None:
            raise ValueError("The message to mark as read was not found.")
        positions = ticket.setdefault("readPositions", read_positions(ticket))
        if position <= positions.get(role, 0):
            return None
        positions[role] = position
        ticket["unread"] = bool(unread_count(ticket, "Student"))
    elif kind == "status" and role != "Student" and value in STATUSES:
        ticket["status"] = value
        add_event(ticket, "Status changed to " + value, at)
    elif kind == "assign" and role == "Administrator" and value in ("", COURSES[ticket["course"]]["professor"], "LMS support"):
        ticket["assignee"] = value
        add_event(ticket, f"Assigned to {value}" if value else "Ticket unassigned", at)
    elif kind == "delete" and role == "Administrator":
        state["tickets"].remove(ticket)
    elif kind == "priority" and role == "Professor" and value in ("", *PRIORITIES):
        ticket["override"] = value
        add_event(ticket, f"Priority set to {value}" if value else "Suggested priority restored", at)
    else:
        raise ValueError("This action is unavailable.")
    return identifier, None
