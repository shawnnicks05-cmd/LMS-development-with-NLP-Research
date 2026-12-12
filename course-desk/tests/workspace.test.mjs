import assert from "node:assert/strict";
import test from "node:test";
import {
  analyze,
  applyAction,
  createTicket,
  demoStudent,
  priorityOf,
  recurringIssues,
  refreshWorkspace,
  sortTickets,
} from "../lib/workspace.mjs";
import { classifySemanticScores } from "../lib/analysis/semantic-nlp.mjs";

function sampleWorkspace() {
  const samples = [
    [
      "CD-101",
      "research",
      "Defense materials inaccessible",
      "Our research defense is tomorrow, but I cannot access the required research materials. Please help.",
      demoStudent,
    ],
    [
      "CD-102",
      "research",
      "Final grade clarification",
      "Could you confirm my final grade? I submitted all the requirements.",
      demoStudent,
    ],
    [
      "CD-103",
      "research",
      "Research class schedule",
      "Can you confirm our class schedule for Tuesday and Thursday?",
      "Sam Cruz",
    ],
    [
      "CD-104",
      "research",
      "Permission denied on defense guide",
      "The defense guide says access denied when I try to download it.",
      "Sam Cruz",
    ],
    [
      "CD-105",
      "nlp",
      "Module submission question",
      "I need help with the activity submission for this module.",
      "Jamie Santos",
    ],
  ];
  return {
    tickets: samples.map(([id, course, title, body, student], index) =>
      createTicket({
        id,
        course,
        title,
        body,
        student,
        at: new Date(
          Date.UTC(2026, 10, 24, 2, 0, 0) - index * 3600000,
        ).toISOString(),
      }),
    ),
  };
}

const at = "2026-11-24T03:00:00.000Z";
function perform(state, kind, role, value, fields = {}) {
  return applyAction(
    state,
    {
      ticketId: "CD-NEW",
      kind,
      role,
      value,
      professorCourse: "research",
      ...fields,
    },
    { id: "event-" + state.tickets[0].events.length + "-" + kind, at },
  );
}

test("research examples produce readable queue labels", () => {
  const runs = [
    [
      "Our research defense is tomorrow, but we still cannot access the required research materials.",
      "Student concern",
      "High",
    ],
    ["Is this my final grade in Research?", "Student concern", "Medium"],
    [
      "Is our class schedule on Tuesday and Thursday?",
      "Ordinary question",
      "Medium",
    ],
    ["I go to the mall and buy something.", "Unrelated discussion", "Low"],
    ["Hi sir, goodmorning!", "Greeting", "Low"],
    ["miss, goodmorning", "Greeting", "Low"],
    ["Please help me with this", "Student concern", "Medium"],
    ["Please help me with this today", "Student concern", "High"],
    ["Just sharing an update", "Other message", "Low"],
    [
      "Hindi namin ma-open yung file. Defense na bukas.",
      "Student concern",
      "High",
    ],
  ];
  for (const [text, classification, priority] of runs) {
    const outcome = analyze([{ role: "Student", text }]);
    assert.equal(outcome.classification, classification);
    assert.equal(outcome.priority, priority);
  }
  assert.equal(sortTickets(sampleWorkspace().tickets)[0].id, "CD-101");
  assert.equal(recurringIssues(sampleWorkspace().tickets)[0].tickets.length, 2);
});

test("semantic intent scores select a category and account for urgency", () => {
  const analysis = classifySemanticScores(
    {
      access: 0.81,
      grade: 0.24,
      schedule: 0.22,
      coursework: 0.39,
      clarification: 0.31,
      generalConcern: 0.28,
      greeting: 0.12,
      unrelated: 0.08,
      other: 0.15,
    },
    0.62,
    "Hindi ko ma-open yung file, bukas na ang deadline.",
  );
  assert.equal(analysis.category, "Access issue");
  assert.equal(analysis.priority, "High");
  assert.equal(analysis.model, "multilingual-embeddings");
  assert.equal(analysis.semanticScore, 0.81);

  const greeting = classifySemanticScores(
    {
      access: 0.14,
      grade: 0.12,
      schedule: 0.13,
      coursework: 0.18,
      clarification: 0.1,
      generalConcern: 0.16,
      greeting: 0.73,
      unrelated: 0.08,
      other: 0.21,
    },
    0.11,
    "Good morning, sir.",
  );
  assert.equal(greeting.classification, "Greeting");
  assert.equal(greeting.priority, "Low");

  const nonUrgentAccess = classifySemanticScores(
    {
      access: 0.68,
      grade: 0.21,
      schedule: 0.12,
      coursework: 0.3,
      clarification: 0.41,
      generalConcern: 0.37,
      greeting: 0.08,
      unrelated: 0.04,
      other: 0.15,
    },
    0.61,
    "I cannot open the course file.",
  );
  assert.equal(nonUrgentAccess.priority, "Medium");

  const semanticallyUrgent = classifySemanticScores(
    {
      access: 0.68,
      grade: 0.21,
      schedule: 0.12,
      coursework: 0.3,
      clarification: 0.41,
      generalConcern: 0.37,
      greeting: 0.08,
      unrelated: 0.04,
      other: 0.15,
    },
    0.76,
    "I might miss the submission cutoff.",
  );
  assert.equal(semanticallyUrgent.priority, "High");
});

test("student, professor and admin share the same ticket lifecycle", () => {
  let state = applyAction(
    sampleWorkspace(),
    {
      kind: "create",
      role: "Student",
      body: "I cannot access the guide.",
      course: "research",
    },
    { id: "CD-NEW", at },
  );
  assert.equal(state.tickets[0].title, "I cannot access the guide");
  assert.equal(state.tickets[0].assignee, "Prof. Petralba");
  state = perform(state, "assign", "Administrator", "LMS support");
  state = perform(state, "priority", "Professor", "Low");
  state = perform(
    state,
    "reply",
    "Professor",
    "Can you confirm your deadline?",
  );
  assert.equal(state.tickets[0].unread, true);
  state = perform(state, "status", "Professor", "Waiting for student");
  state = perform(state, "reply", "Student", "Our deadline is tomorrow.");
  assert.equal(state.tickets[0].status, "In progress");
  assert.equal(state.tickets[0].analysis.priority, "High");
  assert.equal(priorityOf(state.tickets[0]), "Low");
  state = perform(state, "archive", "Student", true);
  assert.equal(state.tickets[0].archived, true);
  assert.equal(state.tickets[0].messages.length, 3);
  state = perform(state, "archive", "Student", false);
  assert.equal(state.tickets[0].archived, false);
  assert.equal(state.tickets[0].assignee, "LMS support");
  state = perform(state, "status", "Professor", "Resolved");
  assert.throws(
    () => perform(state, "reply", "Student", "More details"),
    /unavailable/,
  );
});

test("ticket creation preserves supplied semantic NLP analysis", () => {
  const analysis = classifySemanticScores(
    {
      access: 0.8,
      grade: 0.1,
      schedule: 0.1,
      coursework: 0.2,
      clarification: 0.1,
      generalConcern: 0.1,
      greeting: 0.1,
      unrelated: 0.1,
      other: 0.1,
    },
    0.1,
    "I cannot access the course guide.",
  );
  const state = applyAction(
    { tickets: [] },
    {
      kind: "create",
      role: "Student",
      body: "I cannot access the course guide.",
      course: "research",
      analysis,
    },
    { id: "CD-NLP", at },
  );
  assert.equal(state.tickets[0].analysis.model, "multilingual-embeddings");
  assert.equal(state.tickets[0].analysis.category, "Access issue");
});

test("student actions cannot update another demo student ticket or staff-only fields", () => {
  const state = sampleWorkspace();
  assert.throws(
    () => perform(state, "archive", "Student", true, { ticketId: "CD-104" }),
    /unavailable/,
  );
  assert.throws(
    () =>
      perform(state, "status", "Student", "Resolved", { ticketId: "CD-101" }),
    /unavailable/,
  );
});

test("students can permanently delete only their own archived ticket", () => {
  const state = perform(sampleWorkspace(), "archive", "Student", true, {
    ticketId: "CD-101",
  });
  const deleted = perform(state, "deleteArchived", "Student", undefined, {
    ticketId: "CD-101",
  });
  assert.deepEqual(
    deleted.tickets.map((ticket) => ticket.id),
    ["CD-102", "CD-103", "CD-104", "CD-105"],
  );
  assert.throws(
    () =>
      perform(state, "deleteArchived", "Student", undefined, {
        ticketId: "CD-102",
      }),
    /unavailable/,
  );
  assert.throws(
    () =>
      perform(state, "deleteArchived", "Student", undefined, {
        ticketId: "CD-104",
      }),
    /unavailable/,
  );
});

test("students can permanently delete all of their archived tickets only", () => {
  let state = perform(sampleWorkspace(), "archive", "Student", true, {
    ticketId: "CD-101",
  });
  state = perform(state, "archive", "Student", true, {
    ticketId: "CD-102",
  });
  const deleted = perform(state, "deleteAllArchived", "Student");
  assert.deepEqual(
    deleted.tickets.map((ticket) => ticket.id),
    ["CD-103", "CD-104", "CD-105"],
  );
  assert.throws(
    () => perform(deleted, "deleteAllArchived", "Student"),
    /unavailable/,
  );
});

test("tickets saved with the previous demo name stay available", () => {
  const state = sampleWorkspace();
  state.tickets[0].student = "Alex Rivera";
  const updated = perform(state, "archive", "Student", true, {
    ticketId: "CD-101",
  });
  assert.equal(updated.tickets[0].archived, true);
});

test("a professor can update tickets only for their own subject", () => {
  const state = sampleWorkspace();
  const fields = { ticketId: "CD-105" };
  assert.throws(
    () => perform(state, "reply", "Professor", "Reply", fields),
    /another subject/,
  );
  assert.equal(
    perform(state, "status", "Professor", "Resolved", {
      ...fields,
      professorCourse: "nlp",
    }).tickets.find((ticket) => ticket.id === "CD-105").status,
    "Resolved",
  );
});

test("generated titles skip polite introductions and stay short", () => {
  const state = sampleWorkspace();
  const submit = (body) =>
    perform(state, "create", "Student", undefined, { course: "nlp", body })
      .tickets[0].title;
  assert.equal(
    submit("Hi sir, goodmorning! I cannot open the module. It is due today."),
    "I cannot open the module",
  );
  assert.ok(
    Array.from(
      submit(
        "I need help opening the course module " +
          "because the page keeps failing ".repeat(6),
      ),
    ).length <= 64,
  );
  assert.equal(submit("Hi sir, goodmorning"), "Politeness");
});

test("text normalization confusion is reclassified on existing tickets", () => {
  const state = sampleWorkspace();
  const ticket = state.tickets[0];
  ticket.messages[0].text =
    "sir the text normalization was confusing how do we learn it";
  ticket.analysis.classification = "Needs review";
  ticket.analysis.priority = "Needs review";
  ticket.override = "High";
  const refreshed = refreshWorkspace(state).tickets[0];
  assert.equal(refreshed.analysis.category, "Course content clarification");
  assert.equal(refreshed.analysis.priority, "Medium");
  assert.equal(priorityOf(refreshed), "High");
  assert.equal(refreshed.id, ticket.id);
});

test("student and professor archive flags can be changed independently", () => {
  const fields = { ticketId: "CD-101" };
  const state = perform(
    sampleWorkspace(),
    "professorArchive",
    "Professor",
    true,
    fields,
  );
  assert.equal(state.tickets[0].professorArchived, true);
  assert.equal(state.tickets[0].archived, false);
  const archived = perform(state, "archive", "Student", true, fields);
  const restored = perform(
    archived,
    "professorArchive",
    "Professor",
    false,
    fields,
  );
  assert.equal(restored.tickets[0].professorArchived, false);
  assert.equal(restored.tickets[0].archived, true);
  assert.equal(restored.tickets[0].messages.length, 1);
});

test("professors can permanently delete only archived tickets in their subject", () => {
  const archived = perform(
    sampleWorkspace(),
    "professorArchive",
    "Professor",
    true,
    { ticketId: "CD-101" },
  );
  const deleted = perform(
    archived,
    "deleteProfessorArchived",
    "Professor",
    undefined,
    { ticketId: "CD-101" },
  );
  assert.deepEqual(
    deleted.tickets.map((ticket) => ticket.id),
    ["CD-102", "CD-103", "CD-104", "CD-105"],
  );
  assert.throws(
    () =>
      perform(archived, "deleteProfessorArchived", "Professor", undefined, {
        ticketId: "CD-102",
      }),
    /unavailable/,
  );
  assert.throws(
    () =>
      perform(archived, "deleteProfessorArchived", "Professor", undefined, {
        ticketId: "CD-105",
        professorCourse: "research",
      }),
    /another subject/,
  );
});

test("professor delete all removes only archived tickets in the selected subject", () => {
  let state = perform(
    sampleWorkspace(),
    "professorArchive",
    "Professor",
    true,
    { ticketId: "CD-101" },
  );
  state = perform(state, "professorArchive", "Professor", true, {
    ticketId: "CD-104",
  });
  state = perform(state, "professorArchive", "Professor", true, {
    ticketId: "CD-105",
    professorCourse: "nlp",
  });
  const deleted = applyAction(
    state,
    {
      kind: "deleteAllProfessorArchived",
      role: "Professor",
      professorCourse: "research",
    },
    { id: "delete-all-research", at },
  );
  assert.deepEqual(
    deleted.tickets.map((ticket) => ticket.id),
    ["CD-102", "CD-103", "CD-105"],
  );
  assert.equal(deleted.tickets[2].professorArchived, true);
});

test("unrelated test-case messages keep the selected course and professor", () => {
  const state = perform(sampleWorkspace(), "create", "Student", undefined, {
    course: "nlp",
    body: "I go to the mall and buy something.",
  });
  const [ticket] = state.tickets;
  assert.equal(ticket.title, "I go to the mall and buy something");
  assert.equal(ticket.analysis.classification, "Unrelated discussion");
  assert.equal(ticket.analysis.category, "Not applicable");
  assert.equal(ticket.analysis.priority, "Low");
  assert.equal(ticket.course, "nlp");
  assert.equal(ticket.assignee, "Prof. Magto");
});

test("background analysis preserves the thread and ignores stale student messages", () => {
  const at = "2026-12-02T00:00:00.000Z";
  const created = applyAction({ tickets: [] }, {
    kind: "create", role: "Student", course: "research", body: "I cannot open the file.",
  }, { id: "new", at });
  const saved = applyAction(created, {
    kind: "priority", role: "Professor", professorCourse: "research", ticketId: "new", value: "Low",
  }, { id: "override", at });
  const command = {
    kind: "refineAnalysis", role: "Student", ticketId: "new", messageId: "new",
    analysis: { ...saved.tickets[0].analysis, priority: "High" },
  };
  const refined = applyAction(saved, command, { id: "analysis", at });
  assert.equal(refined.tickets[0].analysis.priority, "High");
  assert.equal(priorityOf(refined.tickets[0]), "Low");
  assert.deepEqual(refined.tickets[0].messages, saved.tickets[0].messages);
  const replied = applyAction(refined, {
    kind: "reply", role: "Student", ticketId: "new", value: "It opens now.",
  }, { id: "reply", at });
  assert.equal(applyAction(replied, command, { id: "stale", at }), replied);
});
