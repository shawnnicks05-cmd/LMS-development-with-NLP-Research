"""CourseDesk's Python web application."""
from concurrent.futures import ThreadPoolExecutor
import os
from pathlib import Path
from secrets import compare_digest, token_urlsafe
import sys

from dotenv import dotenv_values
from flask import Flask, abort, flash, jsonify, redirect, render_template, request, session, url_for

if __name__ == "__main__" and not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from nlp.analyzer import analyze
from nlp.datasets import TABS, ticket_group
from nlp.titles import generate_title
from python_web.storage import ROOT, Workspace
from python_web.tickets import (
    ALL_TICKETS, ARCHIVED_TICKETS, COURSES, PRIORITIES, ROLES, STATUSES, STUDENT,
    apply_action, belongs, priority, related_messages, student_text, unread_count,
)


def create_app(workspace=None, analyzer=analyze):
    # Flask CLI can preload blank .env placeholders before the app factory runs.
    config = dotenv_values(ROOT / ".env") | dotenv_values(ROOT / ".env.local")
    for key in ("SUPABASE_URL", "SUPABASE_SECRET_KEY", "SUPABASE_WORKSPACE_ID", "FLASK_SECRET_KEY"):
        value = config.get(key)
        if value and not os.getenv(key):
            os.environ[key] = value
    app = Flask(__name__)
    app.config.update(SECRET_KEY=os.getenv("FLASK_SECRET_KEY") or token_urlsafe(32),
                      MAX_CONTENT_LENGTH=16_384, SESSION_COOKIE_SAMESITE="Lax")
    store = workspace if workspace is not None else Workspace()
    worker = ThreadPoolExecutor(max_workers=1, thread_name_prefix="coursedesk")

    def context():
        role = request.values.get("role", "Student")
        course = request.values.get("course", "")
        tab = request.values.get("tab", ALL_TICKETS)
        tab = {"Concerns": "concerns", "Questions": "inquiries", "Other messages": "unrelated",
               "Archived tickets": ARCHIVED_TICKETS, "access": "access-issues",
               "grade": "inquiries", "schedule": "inquiries", "coursework": "concerns",
               "clarification": "concerns", "generalConcern": "concerns",
               "greeting": "unrelated", "unrelated": "unrelated", "other": "unrelated"}.get(tab, tab)
        if role not in ROLES or (course and course not in COURSES) or tab not in TABS:
            abort(400)
        if role == "Professor" and not course:
            course = next(iter(COURSES))
        return role, course, tab

    def refine(ticket_id, message_id):
        def recent_ticket(state):
            ticket = next((item for item in state["tickets"] if item["id"] == ticket_id), None)
            if ticket is None or ticket["status"] == "Resolved":
                return None
            latest = next((message for message in reversed(ticket["messages"]) if message["role"] == "Student"), None)
            if latest and latest["id"] == message_id:
                return ticket
            return None

        try:
            _, state = store.read()
            initial = recent_ticket(state)
            if initial:
                analysis = analyzer(
                    student_text(initial),
                    related_messages=related_messages(state, initial["course"], ticket_id),
                    student=STUDENT if belongs(initial) else initial["student"],
                )

                def update(state):
                    current = recent_ticket(state)
                    if current:
                        current["analysis"] = analysis
                        if current.pop("titlePending", False) and current["messages"][0]["id"] == message_id:
                            current["title"] = generate_title(current["messages"][0]["text"], analysis)
                        return True
                    return None

                store.change(update)
        except Exception as error:
            app.logger.warning("Python refinement unavailable (%s). Ticket saved with fallback analysis.", type(error).__name__)

    @app.get("/")
    def index():
        role, course, tab = context()
        csrf_token = session.setdefault("csrf_token", token_urlsafe(32))
        try:
            _, state = store.read()
        except Exception as error:
            app.logger.error("Could not read workspace (%s)", type(error).__name__)
            return "Could not load the ticket workspace. Check the storage configuration.", 503
        tickets = state["tickets"]
        archived = request.args.get("archived") == "1"
        view = request.args.get("view", "Overview" if role == "Administrator" else "")
        metric = request.args.get("metric", "")
        checks = {
            "open": lambda ticket: ticket["status"] != "Resolved",
            "high": lambda ticket: ticket["status"] != "Resolved" and priority(ticket) == "High",
            "unassigned": lambda ticket: ticket["status"] != "Resolved" and not ticket.get("assignee"),
            "resolved": lambda ticket: ticket["status"] == "Resolved",
        }
        metrics = {key: sum(check(ticket) for ticket in tickets) for key, check in checks.items()}
        if role == "Student":
            authorized = [ticket for ticket in tickets if belongs(ticket) and not ticket.get("studentDeleted")]
            visible = [ticket for ticket in authorized if bool(ticket.get("archived")) == archived]
            unread = sum(unread_count(ticket, role) for ticket in authorized if not ticket.get("archived"))
        elif role == "Professor":
            authorized = [ticket for ticket in tickets
                          if ticket["course"] == course and not ticket.get("professorDeleted")]
            active = [ticket for ticket in authorized if not ticket.get("professorArchived")]
            unread = sum(unread_count(ticket, role) for ticket in active)
            if tab == ARCHIVED_TICKETS:
                visible = [ticket for ticket in authorized if ticket.get("professorArchived")]
            elif tab == "urgency":
                visible = [ticket for ticket in active if priority(ticket) == "High"]
            elif tab == ALL_TICKETS:
                visible = active
            else:
                visible = [ticket for ticket in active if ticket_group(ticket["analysis"]) == tab]
        else:
            authorized = tickets
            visible = [ticket for ticket in tickets if not course or ticket["course"] == course]
            unread = 0
        if role == "Administrator" and metric in checks:
            visible = [ticket for ticket in visible if checks[metric](ticket)]
        status = request.args.get("status", "")
        search = request.args.get("q", "").strip().lower()
        visible = [ticket for ticket in visible if (not status or ticket["status"] == status)
                   and (not search or search in " ".join([ticket["title"], ticket["student"], ticket["analysis"]["category"]]).lower())]
        visible.sort(key=lambda ticket: ticket.get("updatedAt", ""), reverse=True)
        visible.sort(key=lambda ticket: (ticket["status"] == "Resolved",
                                         PRIORITIES.index(priority(ticket)) if priority(ticket) in PRIORITIES else len(PRIORITIES),
                                         -ticket["analysis"].get("priorityScore", 0)))
        selected = next((ticket for ticket in authorized if ticket["id"] == request.args.get("ticket")), None)
        groups = {}
        for ticket in tickets:
            if ticket["status"] != "Resolved" and ticket["analysis"]["classification"] == "Student concern":
                key = ticket["course"], ticket["analysis"]["category"]
                groups.setdefault(key, set()).add(STUDENT if belongs(ticket) else ticket["student"])
        return render_template(
            "index.html", role=role, roles=ROLES, courses=COURSES, course=course, tab=tab, tabs=TABS,
            student=STUDENT, statuses=STATUSES, priorities=PRIORITIES, priority=priority, archived=archived,
            visible=visible, selected=selected, csrf_token=csrf_token, mode=store.mode, status=status,
            view=view, metric=metric, metrics=metrics,
            search=search, chat=request.args.get("chat") == "1" or bool(selected),
            recurring={key: len(names) for key, names in groups.items() if len(names) > 1},
            unread=unread, unread_count=unread_count,
        )

    @app.post("/ticket")
    def change_ticket():
        if not compare_digest(request.form.get("csrf_token", ""), session.get("csrf_token", "!")):
            abort(403)
        role, course, tab = context()
        kind = request.form.get("action")
        selected_ticket_id = None
        try:
            result = store.change(lambda state: apply_action(state, role, course, request.form))
            if kind == "read" and request.form.get("background") == "1":
                return "", 204
            if result is None:
                raise ValueError("No ticket change was made.")
            ticket_id, message_id = result
            if message_id:
                worker.submit(refine, ticket_id, message_id)
            if kind not in ("archive", "delete_archive", "delete"):
                selected_ticket_id = ticket_id
        except ValueError as error:
            flash(str(error))
        except Exception as error:
            app.logger.error("Could not save workspace (%s)", type(error).__name__)
            flash("Could not save the change. Try again.")
        destination = url_for(
            "index",
            role=role,
            course=course,
            tab=tab,
            view="Ticket Queue" if role == "Administrator" else None,
            chat="1" if role == "Student" else None,
            archived="1" if role == "Student" and request.form.get("archived") == "1" else None,
            ticket=selected_ticket_id,
        )
        return redirect(destination, code=303)

    @app.get("/health")
    def health():
        return jsonify(server="python", storage=store.mode)

    return app


if __name__ == "__main__":
    create_app().run(host="127.0.0.1", port=5000)
