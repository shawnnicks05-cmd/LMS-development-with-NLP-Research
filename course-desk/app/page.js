"use client";
import { useEffect, useRef, useState } from "react";
import {
  applyAction,
  assigneesFor,
  courses,
  demoStudent,
  isDemoStudent,
  ticketStudent,
  priorities,
  priorityOf,
  recurringIssues,
  refreshWorkspace,
  roles,
  sortTickets,
  statuses,
} from "../lib/workspace.mjs";
import { analyzeSemantically } from "../lib/analysis/semantic-nlp.mjs";

const storageKey = "coursedesk-v1";
const courseFor = (id) => courses.find((course) => course.id === id);
const stamp = (date) =>
  new Intl.DateTimeFormat("en-SG", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Singapore",
  }).format(new Date(date));
const ticketLabel = (id) =>
  id.length > 12 ? id.slice(0, 11).toUpperCase() : id;
const badgeClass = (label) => label.toLowerCase().replaceAll(" ", "-");

function Badge({ label }) {
  return <span className={"badge " + badgeClass(label)}>{label}</span>;
}

function Thread({ ticket, role, action, busy }) {
  const [reply, setReply] = useState("");
  return (
    <>
      <div className="messages" aria-label="Conversation">
        {ticket.messages.map((message) => (
          <div
            key={message.id}
            className={"message " + (message.role === role ? "own" : "")}
          >
            <span>
              {message.role === "Student"
                ? ticketStudent(ticket)
                : courseFor(ticket.course).professor}{" "}
              · {stamp(message.at)}
            </span>
            <p>{message.text}</p>
          </div>
        ))}
      </div>
      {ticket.status === "Resolved" ? (
        <p className="muted">This conversation is resolved.</p>
      ) : (
        role !== "Administrator" &&
        !(role === "Student" ? ticket.archived : ticket.professorArchived) && (
          <form
            className="reply"
            onSubmit={async (event) => {
              event.preventDefault();
              if (await action("reply", ticket.id, reply)) setReply("");
            }}
          >
            <label htmlFor="reply">Your reply</label>
            <textarea
              id="reply"
              required
              maxLength={2000}
              value={reply}
              onChange={(event) => setReply(event.target.value)}
              placeholder="Write a reply…"
            />
            <button className="primary" disabled={busy}>
              Send reply
            </button>
          </form>
        )
      )}
    </>
  );
}

export default function Home() {
  const [workspace, setWorkspace] = useState({ tickets: [] });
  const [mode, setMode] = useState("loading");
  const [role, setRole] = useState("Student");
  const [page, setPage] = useState("Dashboard");
  const [course, setCourse] = useState("");
  const [courseMenu, setCourseMenu] = useState(false);
  const [newConcernIntent, setNewConcernIntent] = useState(false);
  const coursesButton = useRef(null);
  const courseMenuClose = useRef(null);
  const [panel, setPanel] = useState("");
  const [active, setActive] = useState("");
  const [tab, setTab] = useState("Concerns");
  const [professorCourse, setProfessorCourse] = useState(courses[0].id);
  const professorSubject = courseFor(professorCourse);
  const visibleCourses = role === "Professor" ? [professorSubject] : courses;
  const [scope, setScope] = useState("");
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [metric, setMetric] = useState("");
  const [professorArchived, setProfessorArchived] = useState(false);
  const [archived, setArchived] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [confirmDeleteArchived, setConfirmDeleteArchived] = useState(false);
  const [confirmDeleteProfessor, setConfirmDeleteProfessor] = useState(false);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [draft, setDraft] = useState({ course: "", body: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const revision = useRef(-1);
  const launcher = useRef(null);
  const closePanel = useRef(null);
  const { tickets } = workspace;
  const ticket = tickets.find(
    (item) =>
      item.id === active &&
      (role !== "Professor" || item.course === professorCourse),
  );
  const selectedCourse = courseFor(course);
  const mine = tickets.filter(isDemoStudent);
  const archivedMine = mine.filter((item) => item.archived);
  const unread = mine.filter((item) => item.unread && !item.archived).length;

  useEffect(() => {
    let live = true;
    async function initialize() {
      try {
        const response =
          process.env.NEXT_PUBLIC_STATIC_DEMO === "1"
            ? null
            : await fetch("/api/workspace");
        if (response && response.status !== 404) {
          const data = await response.json();
          if (!response.ok) throw new Error(data.error);
          if (data.mode === "supabase") {
            if (live) {
              revision.current = data.revision;
              setWorkspace(data.state);
              setMode("supabase");
            }
            return;
          }
        }
        const cached = localStorage.getItem(storageKey);
        if (live) {
          if (cached) setWorkspace(refreshWorkspace(JSON.parse(cached)));
          setMode("browser");
        }
      } catch (failure) {
        if (live) {
          setMode("error");
          setError(failure.message || "The workspace could not be loaded.");
        }
      }
    }
    initialize();
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (mode !== "supabase") return;
    let pending;
    async function refresh() {
      if (document.hidden || saving.current || pending) return;
      const controller = new AbortController();
      pending = controller;
      try {
        const response = await fetch("/api/workspace", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) return;
        const data = await response.json();
        if (!controller.signal.aborted && !saving.current && data.revision > revision.current) {
          revision.current = data.revision;
          setWorkspace(data.state);
        }
      } catch {
        // Keep the current inbox and retry on the next refresh.
      } finally {
        pending = undefined;
      }
    }
    const interval = window.setInterval(refresh, 4000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
      pending?.abort();
    };
  }, [mode]);

  useEffect(() => {
    if (!panel) return;
    closePanel.current?.focus();
    const onKey = (event) => {
      if (event.key === "Escape") {
        setPanel("");
        setConfirmArchive(false);
        setConfirmDeleteArchived(false);
        setConfirmDeleteAll(false);
        launcher.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panel]);

  useEffect(() => {
    if (!courseMenu) return;
    courseMenuClose.current?.focus();
    function dismiss(event) {
      if (event.key === "Escape") {
        setCourseMenu(false);
        setNewConcernIntent(false);
        coursesButton.current?.focus();
      }
    }
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, [courseMenu]);

  function openCourse(id) {
    setCourse(id);
    setPage("Course Home");
    setCourseMenu(false);
    if (newConcernIntent || panel === "create") {
      setDraft((previous) => ({ ...previous, course: id }));
      setPanel("create");
      setNewConcernIntent(false);
    }
  }

  async function saveCommand(command) {
    if (mode === "supabase") {
      const response = await fetch("/api/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(command),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (data.revision >= revision.current) {
        revision.current = data.revision;
        setWorkspace(data.state);
      }
      return data.state;
    }

    const current = JSON.parse(localStorage.getItem(storageKey) || "null") || workspace;
    const state = applyAction(current, command, {
      id: "CD-" + crypto.randomUUID(),
      at: new Date().toISOString(),
    });
    localStorage.setItem(storageKey, JSON.stringify(state));
    setWorkspace(state);
    return state;
  }

  async function refineAnalysis(ticket) {
    const studentMessage = ticket.messages.findLast((message) => message.role === "Student");
    if (!studentMessage) return;
    try {
      const analysis = await analyzeSemantically(ticket.messages);
      await saveCommand({
        kind: "refineAnalysis",
        role: "Student",
        ticketId: ticket.id,
        messageId: studentMessage.id,
        analysis,
      });
    } catch {
      // The ticket has already been saved with the fallback analysis.
    }
  }

  async function action(kind, ticketId, value, details = {}) {
    if (saving.current || !["supabase", "browser"].includes(mode)) return false;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const command = {
        kind,
        ticketId,
        value,
        role,
        professorCourse,
        ...details,
      };
      const state = await saveCommand(command);
      if (role === "Student" && (kind === "create" || kind === "reply")) {
        const savedTicket = kind === "create"
          ? state.tickets[0]
          : state.tickets.find((item) => item.id === ticketId);
        if (savedTicket) void refineAnalysis(savedTicket);
      }
      return state;
    } catch (failure) {
      setError(failure.message || "The update could not be saved.");
      return false;
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  function changeRole(next) {
    setRole(next);
    setNewConcernIntent(false);
    setCourseMenu(false);
    setPage(
      next === "Student"
        ? "Dashboard"
        : next === "Professor"
          ? "Concerns Inbox"
          : "Overview",
    );
    setCourse("");
    setPanel("");
    setActive("");
    setScope("");
    setStatus("");
    setQuery("");
    setMetric("");
    setTab("Concerns");
    setProfessorArchived(false);
    setConfirmArchive(false);
    setConfirmDeleteArchived(false);
    setConfirmDeleteProfessor(false);
    setConfirmDeleteAll(false);
    if (mode !== "error") setError("");
  }

  function navigate(next) {
    setPage(next);
    if (panel === "create") setPanel("list");
    setNewConcernIntent(false);
    setCourseMenu(false);
    setCourse("");
    setActive("");
    setMetric("");
    setScope("");
    setStatus("");
    setQuery("");
  }

  function openTicket(item) {
    setActive(item.id);
    setConfirmArchive(false);
    setConfirmDeleteArchived(false);
    setConfirmDeleteProfessor(false);
    setConfirmDeleteAll(false);
    if (role === "Student") {
      setPanel("thread");
      if (item.unread) void action("read", item.id);
    }
  }

  function createDraft() {
    if (!course) {
      setNewConcernIntent(true);
      setPanel("");
      setCourseMenu(true);
      return;
    }
    setDraft((previous) => ({ ...previous, course }));
    setPanel("create");
  }

  const navigation =
    role === "Student"
      ? [
          ["⌂", "Dashboard"],
          ["▤", "Courses"],
        ]
      : role === "Professor"
        ? [
            ["▤", "Courses"],
            ["▣", "Concerns Inbox"],
          ]
        : [
            ["⌂", "Overview"],
            ["▣", "Ticket Queue"],
            ["◈", "Recurring Issues"],
          ];
  const isStaffQueue = page === "Ticket Queue" || page === "Concerns Inbox";
  const professorTab = (item) => {
    const label = item.analysis.classification;
    if (label === "Ordinary question") return "Questions";
    if (
      label === "Greeting" ||
      label === "Unrelated discussion" ||
      label === "Other message"
    )
      return "Other messages";
    return "Concerns";
  };
  const metricChecks = {
    Open: (item) => item.status !== "Resolved",
    "High priority": (item) =>
      item.status !== "Resolved" && priorityOf(item) === "High",
    Unassigned: (item) => item.status !== "Resolved" && !item.assignee,
    Resolved: (item) => item.status === "Resolved",
  };
  const filtered = sortTickets(
    tickets.filter(
      (item) =>
        (role !== "Professor" ||
          (item.course === professorCourse &&
            (professorArchived
              ? Boolean(item.professorArchived)
              : !item.professorArchived && professorTab(item) === tab))) &&
        (!scope || item.course === scope) &&
        (!status || item.status === status) &&
        (!metric || metricChecks[metric](item)) &&
        (!query ||
          [
            item.title,
            ticketStudent(item),
            item.id,
            item.analysis.category,
          ].some((text) =>
            text.toLowerCase().includes(query.toLowerCase().trim()),
          )),
    ),
  );
  const groups = recurringIssues(tickets);
  const professorArchivedTickets = tickets.filter(
    (item) => item.course === professorCourse && item.professorArchived,
  );
  const studentPage = page === "Dashboard" || page === "Courses";

  function ticketList(items) {
    if (!items.length)
      return <p className="empty">No tickets match this view.</p>;
    return (
      <ul className="ticket-list">
        {items.map((item) => (
          <li key={item.id}>
            <button
              className={"ticket-row " + (active === item.id ? "selected" : "")}
              onClick={() => openTicket(item)}
            >
              <span>
                <strong>{item.title}</strong>
                <small>
                  {ticketLabel(item.id)} · {courseFor(item.course).code} ·{" "}
                  {ticketStudent(item)}
                </small>
              </span>
              <span className="ticket-tags">
                <Badge label={priorityOf(item)} />
                <Badge label={item.status} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="app-shell">
      <aside className={courseMenu ? "sidebar courses-open" : "sidebar"}>
        <div className="brand">
          <span className="brand-mark">C</span>
          <span>
            CourseDesk<small>Academic workspace</small>
          </span>
        </div>
        <nav aria-label={role + " navigation"}>
          {navigation.map(([icon, label]) => (
            <button
              key={label}
              className={page === label ? "current" : ""}
              aria-current={page === label ? "page" : undefined}
              ref={label === "Courses" ? coursesButton : undefined}
              aria-expanded={label === "Courses" ? courseMenu : undefined}
              aria-controls={
                label === "Courses" && courseMenu
                  ? "course-navigation"
                  : undefined
              }
              onClick={() => {
                if (label !== "Courses") navigate(label);
                else {
                  setCourseMenu(!courseMenu);
                  if (courseMenu) setNewConcernIntent(false);
                }
              }}
            >
              <span aria-hidden="true">{icon}</span>
              {label}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <span className="avatar">
            {role === "Student" ? "SA" : role === "Professor" ? "CP" : "AD"}
          </span>
          <span>
            {role === "Student"
              ? demoStudent
              : role === "Professor"
                ? "Course professor"
                : "LMS administrator"}
            <small>Demo workspace</small>
          </span>
        </div>
      </aside>
      {courseMenu && (
        <>
          <div
            className="course-scrim"
            onClick={() => {
              setCourseMenu(false);
              setNewConcernIntent(false);
            }}
          />
          <section
            id="course-navigation"
            className="course-navigation"
            aria-label="Course navigation"
          >
            <header>
              <h2>{newConcernIntent ? "Open a course" : "Courses"}</h2>
              <button
                ref={courseMenuClose}
                className="icon-button"
                aria-label="Close course navigation"
                onClick={() => {
                  setCourseMenu(false);
                  setNewConcernIntent(false);
                  coursesButton.current?.focus();
                }}
              >
                ×
              </button>
            </header>
            <button
              className="course-nav-all"
              onClick={() => navigate("Courses")}
            >
              Browse all courses
            </button>
            <ul>
              {visibleCourses.map((item) => (
                <li key={item.id}>
                  <button onClick={() => openCourse(item.id)}>
                    <strong>{item.title}</strong>
                    <small>{item.code} · First semester</small>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
      <div className="app-main">
        <header className="topbar">
          <span>
            Learning workspace <span className="crumb">/</span> {page}
          </span>
          <label>
            Demo view{" "}
            <select
              value={role}
              disabled={busy}
              onChange={(event) => changeRole(event.target.value)}
            >
              {roles.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
        </header>
        {error && (
          <div className="error" role="alert">
            {error}
            {mode === "error" && (
              <button onClick={() => location.reload()}>Retry loading</button>
            )}
          </div>
        )}
        <main>
          {studentPage && (
            <>
              <div className="dashboard-header">
                <div>
                  <span className="eyebrow">First semester</span>
                  <h1>
                    {page === "Dashboard"
                      ? "Welcome, " + demoStudent + "."
                      : "Courses"}
                  </h1>
                </div>
              </div>
              <div>
                <section aria-labelledby="course-list-heading">
                  <div className="section-heading">
                    <h2 id="course-list-heading">Your courses</h2>
                  </div>
                  <div className="course-grid">
                    {visibleCourses.map((item) => (
                      <button
                        className="course-card dashboard-course"
                        key={item.id}
                        onClick={() => openCourse(item.id)}
                      >
                        <span className={"course-code " + item.theme}>
                          {item.code}
                        </span>
                        <strong>{item.title}</strong>
                        <small>{item.professor}</small>
                        <span className="course-lesson">{item.lesson}</span>
                      </button>
                    ))}
                  </div>
                </section>
                {page === "Dashboard" && (
                  <aside
                    className="dashboard-updates"
                    aria-labelledby="updates-heading"
                  >
                    <h2 id="updates-heading">Announcements</h2>
                    <article>
                      <h3>Research defense preparation</h3>
                      <p>
                        Review the defense checklist and confirm you can access
                        the required materials.
                      </p>
                      <button
                        className="text-button"
                        onClick={() => openCourse("research")}
                      >
                        View research course
                      </button>
                    </article>
                  </aside>
                )}
              </div>
            </>
          )}
          {page === "Course Home" && selectedCourse && (
            <>
              <button
                className="text-button"
                onClick={() => navigate("Courses")}
              >
                All courses
              </button>
              <div className="hero">
                <div>
                  <span className="eyebrow">{selectedCourse.code}</span>
                  <h1>{selectedCourse.title}</h1>
                  <p>{selectedCourse.professor} · First semester</p>
                </div>
              </div>
              <section className="announcement">
                <h2>{selectedCourse.lesson}</h2>
                <p>{selectedCourse.detail}</p>
                {role === "Student" && (
                  <button className="primary" onClick={createDraft}>
                    Raise a course concern
                  </button>
                )}
                {role === "Professor" && (
                  <button
                    className="primary"
                    onClick={() => {
                      navigate("Concerns Inbox");
                    }}
                  >
                    View course concerns
                  </button>
                )}
              </section>
            </>
          )}
          {page === "Overview" && (
            <>
              <div className="page-title">
                <h1>Administrator overview</h1>
                <p>
                  Monitor incoming concerns and see where staff action is
                  needed.
                </p>
              </div>
              <div className="metrics">
                {Object.entries(metricChecks).map(([label, check]) => (
                  <button
                    className="metric"
                    key={label}
                    onClick={() => {
                      navigate("Ticket Queue");
                      setMetric(label);
                    }}
                  >
                    <span>{label}</span>
                    <strong>{tickets.filter(check).length}</strong>
                    <small>View tickets</small>
                  </button>
                ))}
              </div>
              <section className="surface">
                <div className="section-heading">
                  <h2>Priority queue</h2>
                  <button
                    className="text-button"
                    onClick={() => navigate("Ticket Queue")}
                  >
                    Open ticket queue
                  </button>
                </div>
                {ticketList(
                  sortTickets(
                    tickets.filter((item) => item.status !== "Resolved"),
                  ).slice(0, 5),
                )}
              </section>
            </>
          )}
          {isStaffQueue && (
            <>
              <div className="page-title">
                <h1>{page}</h1>
                <p>
                  {role === "Professor"
                    ? professorSubject.title
                    : "Assign tickets and track their progress across courses."}
                </p>
              </div>
              {role === "Professor" && (
                <div className="filters">
                  <label>
                    Demo professor
                    <select
                      value={professorCourse}
                      disabled={busy}
                      onChange={(event) => {
                        setProfessorCourse(event.target.value);
                        navigate("Concerns Inbox");
                        setTab("Concerns");
                        setProfessorArchived(false);
                        setConfirmDeleteAll(false);
                      }}
                    >
                      {courses.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.professor} · {item.title}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
              {role === "Professor" && (
                <div className="tabs" aria-label="Message type">
                  {["Concerns", "Questions", "Other messages"].map((item) => (
                    <button
                      key={item}
                      aria-pressed={!professorArchived && tab === item}
                      onClick={() => {
                        setProfessorArchived(false);
                        setTab(item);
                        setActive("");
                        setConfirmDeleteAll(false);
                      }}
                    >
                      {item}
                    </button>
                  ))}
                  <button
                    aria-pressed={professorArchived}
                    onClick={() => {
                      setProfessorArchived(true);
                      setActive("");
                      setConfirmDeleteAll(false);
                    }}
                  >
                    Archived tickets
                  </button>
                </div>
              )}
              <section className="surface">
                <div className="filters">
                  <label>
                    Search tickets
                    <input
                      type="search"
                      placeholder="Title, student, or category"
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                    />
                  </label>
                  {role === "Administrator" && (
                    <label>
                      Course
                      <select
                        value={scope}
                        onChange={(event) => setScope(event.target.value)}
                      >
                        <option value="">All courses</option>
                        {courses.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.code}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label>
                    Status
                    <select
                      value={status}
                      onChange={(event) => setStatus(event.target.value)}
                    >
                      <option value="">All statuses</option>
                      {statuses.map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </select>
                  </label>
                </div>
                {metric && (
                  <button className="text-button" onClick={() => setMetric("")}>
                    {metric} · Clear filter
                  </button>
                )}
                {role === "Professor" &&
                  professorArchived &&
                  professorArchivedTickets.length > 0 && (
                    <div className="archive-confirm">
                      {confirmDeleteAll ? (
                        <>
                          <p>
                            Permanently delete all{" "}
                            {professorArchivedTickets.length} archived tickets
                            for {professorSubject.title}? This cannot be undone,
                            and the student and administrator will lose access.
                          </p>
                          <div className="panel-actions">
                            <button
                              className="danger"
                              disabled={busy}
                              onClick={async () => {
                                if (
                                  await action(
                                    "deleteAllProfessorArchived",
                                    "",
                                    undefined,
                                  )
                                )
                                  setConfirmDeleteAll(false);
                              }}
                            >
                              Delete all permanently
                            </button>
                            <button
                              className="text-button"
                              onClick={() => setConfirmDeleteAll(false)}
                            >
                              Cancel
                            </button>
                          </div>
                        </>
                      ) : (
                        <button
                          className="text-button"
                          disabled={busy}
                          onClick={() => setConfirmDeleteAll(true)}
                        >
                          Delete all archived
                        </button>
                      )}
                    </div>
                  )}
                {ticketList(filtered)}
              </section>
            </>
          )}
          {page === "Recurring Issues" && (
            <>
              <div className="page-title">
                <h1>Recurring issues</h1>
                <p>
                  Open concerns in the same category reported by different
                  students in a course.
                </p>
              </div>
              {groups.length ? (
                groups.map((group) => (
                  <section className="surface" key={group.key}>
                    <div className="section-heading">
                      <h2>{group.category}</h2>
                      <span>
                        {courseFor(group.course).code} · {group.tickets.length}{" "}
                        tickets
                      </span>
                    </div>
                    {ticketList(sortTickets(group.tickets))}
                  </section>
                ))
              ) : (
                <p className="empty">No recurring issues found.</p>
              )}
            </>
          )}
        </main>
      </div>
      {role === "Student" && (
        <>
          <button
            ref={launcher}
            className="launcher"
            aria-expanded={Boolean(panel)}
            aria-controls={panel ? "concerns-panel" : undefined}
            onClick={() => {
              setPanel(panel ? "" : "list");
              setConfirmArchive(false);
              setConfirmDeleteArchived(false);
              setConfirmDeleteAll(false);
            }}
          >
            <span aria-hidden="true">▱</span> Concerns{" "}
            {unread > 0 && <strong>{unread}</strong>}
          </button>
          {panel && (
            <section
              id="concerns-panel"
              className="chat-panel"
              role="region"
              aria-label="Concerns chat"
            >
              <header className="panel-header">
                <div>
                  <strong>
                    {panel === "thread"
                      ? ticket?.title
                      : panel === "create"
                        ? "New concern"
                        : "My concerns"}
                  </strong>
                  <small>
                    {panel === "thread" && ticket
                      ? ticketLabel(ticket.id)
                      : "Course support"}
                  </small>
                </div>
                <button
                  ref={closePanel}
                  className="icon-button"
                  aria-label="Minimize concerns"
                  onClick={() => {
                    setPanel("");
                    setConfirmArchive(false);
                    setConfirmDeleteArchived(false);
                    setConfirmDeleteAll(false);
                    launcher.current?.focus();
                  }}
                >
                  −
                </button>
              </header>
              <div className="panel-body">
                {error && (
                  <p className="inline-error" role="alert">
                    {error}
                  </p>
                )}
                {panel === "list" && (
                  <>
                    <div className="panel-actions">
                      <button className="primary" onClick={createDraft}>
                        New concern
                      </button>
                      <button
                        className="text-button"
                        onClick={() => {
                          setArchived(!archived);
                          setConfirmDeleteAll(false);
                        }}
                      >
                        {archived ? "Active tickets" : "Archived tickets"}
                      </button>
                    </div>
                    {archived && archivedMine.length > 0 && (
                      <div className="archive-confirm">
                        {confirmDeleteAll ? (
                          <>
                            <p>
                              Permanently delete all {archivedMine.length}{" "}
                              archived concerns? This cannot be undone, and
                              staff will no longer see these tickets.
                            </p>
                            <div className="panel-actions">
                              <button
                                className="danger"
                                disabled={busy}
                                onClick={async () => {
                                  if (
                                    await action(
                                      "deleteAllArchived",
                                      "",
                                      undefined,
                                    )
                                  )
                                    setConfirmDeleteAll(false);
                                }}
                              >
                                Delete all permanently
                              </button>
                              <button
                                className="text-button"
                                onClick={() => setConfirmDeleteAll(false)}
                              >
                                Cancel
                              </button>
                            </div>
                          </>
                        ) : (
                          <button
                            className="text-button"
                            disabled={busy}
                            onClick={() => setConfirmDeleteAll(true)}
                          >
                            Delete all archived
                          </button>
                        )}
                      </div>
                    )}
                    {mine.filter((item) => item.archived === archived)
                      .length === 0 && (
                      <p className="empty">
                        No {archived ? "archived" : "active"} concerns.
                      </p>
                    )}
                    {sortTickets(
                      mine.filter((item) => item.archived === archived),
                    ).map((item) => (
                      <button
                        className="chat-ticket"
                        key={item.id}
                        onClick={() => openTicket(item)}
                      >
                        <strong>
                          {item.title}
                          {item.unread && " · New reply"}
                        </strong>
                        <small>
                          {courseFor(item.course).code} · {item.status}
                        </small>
                      </button>
                    ))}
                  </>
                )}
                {panel === "create" && (
                  <form
                    className="stack"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      const saved = await action("create", "", "", draft);
                      if (saved) {
                        setDraft({ course: "", body: "" });
                        setArchived(false);
                        openTicket(saved.tickets[0]);
                      }
                    }}
                  >
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => setPanel("list")}
                    >
                      My concerns
                    </button>
                    <div className="concern-route">
                      <strong>{courseFor(draft.course)?.title}</strong>
                      <small>To {courseFor(draft.course)?.professor}</small>
                    </div>
                    <label>
                      Message
                      <textarea
                        required
                        maxLength={2000}
                        value={draft.body}
                        onChange={(event) =>
                          setDraft({ ...draft, body: event.target.value })
                        }
                        placeholder="Describe what happened."
                      />
                    </label>
                    <div className="panel-actions">
                      <button
                        className="primary"
                        disabled={
                          busy || mode === "loading" || mode === "error"
                        }
                      >
                        {busy ? "Sending…" : "Submit concern"}
                      </button>
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => {
                          setDraft({ course: "", body: "" });
                          setPanel("list");
                        }}
                      >
                        Delete draft
                      </button>
                    </div>
                  </form>
                )}
                {panel === "thread" && ticket && (
                  <>
                    <div className="panel-actions">
                      <button
                        className="text-button"
                        onClick={() => {
                          setPanel("list");
                          setConfirmArchive(false);
                          setConfirmDeleteArchived(false);
                        }}
                      >
                        My concerns
                      </button>
                      <Badge label={ticket.status} />
                    </div>
                    <Thread
                      key={ticket.id}
                      ticket={ticket}
                      role={role}
                      action={action}
                      busy={busy}
                    />
                    {confirmDeleteArchived ? (
                      <div className="archive-confirm">
                        <p>
                          Permanently delete this archived concern? Staff will
                          no longer see it, and this cannot be undone.
                        </p>
                        <div className="panel-actions">
                          <button
                            className="danger"
                            disabled={busy}
                            onClick={async () => {
                              if (
                                await action(
                                  "deleteArchived",
                                  ticket.id,
                                  undefined,
                                )
                              ) {
                                setPanel("list");
                                setConfirmDeleteArchived(false);
                              }
                            }}
                          >
                            Delete permanently
                          </button>
                          <button
                            className="text-button"
                            onClick={() => setConfirmDeleteArchived(false)}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : confirmArchive ? (
                      <div className="archive-confirm">
                        <p>
                          Delete this ticket from your active list? Staff can
                          still see it, and you can restore it from Archived
                          tickets.
                        </p>
                        <div className="panel-actions">
                          <button
                            className="danger"
                            disabled={busy}
                            onClick={async () => {
                              if (await action("archive", ticket.id, true)) {
                                setPanel("list");
                                setConfirmArchive(false);
                              }
                            }}
                          >
                            Delete from list
                          </button>
                          <button
                            className="text-button"
                            onClick={() => setConfirmArchive(false)}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="panel-actions">
                        <button
                          className="text-button"
                          disabled={busy}
                          onClick={async () => {
                            if (!ticket.archived) setConfirmArchive(true);
                            else if (
                              await action("archive", ticket.id, false)
                            ) {
                              setArchived(false);
                              setPanel("list");
                            }
                          }}
                        >
                          {ticket.archived
                            ? "Restore ticket"
                            : "Delete from my list"}
                        </button>
                        {ticket.archived && (
                          <button
                            className="text-button"
                            disabled={busy}
                            onClick={() => setConfirmDeleteArchived(true)}
                          >
                            Delete permanently
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            </section>
          )}
        </>
      )}
      {role !== "Student" &&
        ticket &&
        !studentPage &&
        page !== "Course Home" && (
          <div className="drawer-overlay" onClick={() => setActive("")}>
            <section
              className="drawer"
              role="region"
              aria-label="Ticket details"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="drawer-title">
                <div>
                  <small>
                    {ticketLabel(ticket.id)} · {courseFor(ticket.course).code}
                  </small>
                  <h2>{ticket.title}</h2>
                  <p>{ticketStudent(ticket)}</p>
                </div>
                <button
                  className="icon-button"
                  aria-label="Close ticket details"
                  onClick={() => setActive("")}
                >
                  ×
                </button>
              </div>
              {error && (
                <p className="inline-error" role="alert">
                  {error}
                </p>
              )}
              <div className="analysis">
                <div className="ticket-tags">
                  <Badge label={priorityOf(ticket)} />
                  <Badge label={ticket.analysis.category} />
                </div>
                <h3>{ticket.analysis.classification}</h3>
                <p>{ticket.analysis.summary}</p>
                <small>
                  {ticket.override
                    ? "Professor override · Suggested priority: " +
                      ticket.analysis.priority
                    : "Suggested priority"}{" "}
                  · {ticket.analysis.reason}
                </small>
              </div>
              <div className="filters">
                <label>
                  Status
                  <select
                    value={ticket.status}
                    disabled={busy}
                    onChange={(event) =>
                      action("status", ticket.id, event.target.value)
                    }
                  >
                    {statuses.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </label>
                {role === "Professor" ? (
                  <label>
                    Priority override
                    <select
                      value={ticket.override}
                      disabled={busy}
                      onChange={(event) =>
                        action("priority", ticket.id, event.target.value)
                      }
                    >
                      <option value="">Use suggestion</option>
                      {priorities.map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label>
                    Assignee
                    <select
                      value={
                        ticket.assignee === "Course professor"
                          ? courseFor(ticket.course).professor
                          : ticket.assignee
                      }
                      disabled={busy}
                      onChange={(event) =>
                        action("assign", ticket.id, event.target.value)
                      }
                    >
                      <option value="">Unassigned</option>
                      {assigneesFor(ticket.course).map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              <h3>Conversation</h3>
              <Thread
                key={ticket.id}
                ticket={ticket}
                role={role}
                action={action}
                busy={busy}
              />
              {role === "Professor" && (
                <div className="staff-archive">
                  {confirmDeleteProfessor ? (
                    <div className="archive-confirm">
                      <p>
                        Permanently delete this ticket from the shared
                        workspace? The student and administrator will also lose
                        access, and this cannot be undone.
                      </p>
                      <div className="panel-actions">
                        <button
                          className="danger"
                          disabled={busy}
                          onClick={async () => {
                            if (
                              await action(
                                "deleteProfessorArchived",
                                ticket.id,
                                undefined,
                              )
                            ) {
                              setActive("");
                              setConfirmDeleteProfessor(false);
                            }
                          }}
                        >
                          Delete permanently
                        </button>
                        <button
                          className="text-button"
                          onClick={() => setConfirmDeleteProfessor(false)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : confirmArchive ? (
                    <div className="archive-confirm">
                      <p>
                        Remove this ticket from your inbox? The student and
                        administrator can still see it.
                      </p>
                      <div className="panel-actions">
                        <button
                          className="danger"
                          disabled={busy}
                          onClick={async () => {
                            if (
                              await action("professorArchive", ticket.id, true)
                            ) {
                              setActive("");
                              setConfirmArchive(false);
                            }
                          }}
                        >
                          Delete from inbox
                        </button>
                        <button
                          className="text-button"
                          onClick={() => setConfirmArchive(false)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="panel-actions">
                      <button
                        className="text-button"
                        disabled={busy}
                        onClick={async () => {
                          if (!ticket.professorArchived)
                            setConfirmArchive(true);
                          else if (
                            await action("professorArchive", ticket.id, false)
                          )
                            setActive("");
                        }}
                      >
                        {ticket.professorArchived
                          ? "Restore ticket"
                          : "Delete from my inbox"}
                      </button>
                      {ticket.professorArchived && (
                        <button
                          className="text-button"
                          disabled={busy}
                          onClick={() => setConfirmDeleteProfessor(true)}
                        >
                          Delete permanently
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
              {role === "Administrator" && (
                <>
                  <h3>Activity history</h3>
                  <ul className="events">
                    {[...ticket.events].reverse().map((event) => (
                      <li key={event.id}>
                        <strong>{event.text}</strong>
                        <small>{stamp(event.at)}</small>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          </div>
        )}
    </div>
  );
}
