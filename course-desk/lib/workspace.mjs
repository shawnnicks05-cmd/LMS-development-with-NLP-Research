export const demoStudent = "Shawn Clyde Ares";
export const courses = [
  {
    id: "research",
    code: "RES 11049",
    title: "Methods of Research in Computing",
    professor: "Prof. Petralba",
    theme: "green",
    lesson: "Research defense preparation",
    detail:
      "Review the defense checklist and confirm access to the required materials.",
  },
  {
    id: "nlp",
    code: "NLP 11053",
    title: "Natural Language Processing",
    professor: "Prof. Magto",
    theme: "blue",
    lesson: "Text classification",
    detail:
      "Explore how text is normalized and classified into meaningful categories.",
  },
  {
    id: "vision",
    code: "CV 11076",
    title: "Computer Vision",
    professor: "Prof. Tejana",
    theme: "gold",
    lesson: "Image features",
    detail: "Review the examples before starting the image features exercise.",
  },
];
export const statuses = [
  "Open",
  "In progress",
  "Waiting for student",
  "Resolved",
];
export const priorities = ["High", "Medium", "Low"];
export const roles = ["Student", "Professor", "Administrator"];
export function assigneesFor(courseId) {
  const course = courses.find((item) => item.id === courseId);
  return course ? [course.professor, "LMS support"] : [];
}
const ranking = { High: 0, Medium: 1, Low: 2 };

const NLP_STOPWORDS = new Set([
//english
  "a",
  "am",
  "an",
  "and",
  "are",
  "at",
  "be",
  "been",
  "by",
  "for",
  "from",
  "have",
  "i",
  "in",
  "is",
  "it",
  "me",
  "my",
  "of",
  "on",
  "our",
  "please",
  "that",
  "the",
  "this",
  "to",
  "we",
  "with",
  "you",
  "your",

//tagalog
  "ang",
  "ng",
  "sa",
  "na",
  "pa",
  "ba",
  "naman",
  "lang",
  "din",
  "rin",
  "yung",
  "ung",
  "si",
  "ni",
  "kay",
  "ko",
  "mo",
  "ako",
  "ka",
  "kami",
  "kayo",
  "sila",
  "ito",
  "iyan",
  "iyon",

  //bisaya/cebuano
  "ug",
  "og",
  "mga",
  "man",
  "gud",
  "gyud",
  "ra",
  "bitaw",
  "karon",
  "niya",
  "nila",
  "nako",
  "namo",
  "nato",
  "kanang",
  "kining",
]);

const NLP_INTENT_FEATURES = {
  access: [
    ["access", 4],
    ["blocked", 4],
    ["can not open", 5],
    ["cannot open", 5],
    ["can not", 2],
    ["cannot", 2],
    ["open", 2],
    ["maopen", 5],
    ["maabli", 5],
    ["mabuksan", 5],
    ["permission", 4],
    ["restricted", 4],
    ["login", 4],
    ["log in", 4],
    ["password", 4],
    ["account", 3],
    ["download", 3],
    ["locked", 4],
    ["unavailable", 4],
    ["expired", 4],
    ["invalid", 4],
    ["link", 3],
    ["error", 3],
    ["blank", 3],
    ["walay sulod", 4],
  ],
  grade: [
    ["grade", 5],
    ["grades", 5],
    ["grading", 5],
    ["score", 4],
    ["scores", 4],
    ["points", 4],
    ["mark", 3],
    ["grado", 4],
    ["iskor", 4],
    ["result", 4],
    ["results", 4],
    ["passing", 4],
    ["failed", 4],
    ["pasar", 4],
    ["bagsak", 4],
    ["incomplete", 4],
    ["inc", 4],
    ["recompute", 5],
  ],
  schedule: [
    ["schedule", 5],
    ["what time", 5],
    ["what day", 5],
    ["class", 2],
    ["kailan", 5],
    ["anong oras", 5],
    ["kanusa", 5],
    ["kanus a", 5],
    ["unsa oras", 5],
    ["deadline", 5],
    ["due", 4],
    ["due date", 5],
    ["extension", 4],
    ["extend", 4],
    ["late", 3],
    ["date", 3],
    ["oras", 4],
    ["petsa", 4],
  ],
  coursework: [
    ["assignment", 4],
    ["assignments", 4],
    ["submission", 4],
    ["submit", 4],
    ["pass", 3],
    ["upload", 4],
    ["reopen", 4],
    ["attempt", 4],
    ["module", 4],
    ["modules", 4],
    ["material", 3],
    ["materials", 3],
    ["handout", 4],
    ["slides", 3],
    ["pdf", 3],
    ["requirement", 3],
    ["requirements", 3],
    ["exam", 4],
    ["exams", 4],
    ["quiz", 4],
    ["quizzes", 4],
    ["activity", 3],
    ["activities", 3],
    ["project", 4],
    ["lab", 3],
    ["laboratory", 4],
    ["defense", 4],
    ["rubric", 4],
    ["syllabus", 4],
  ],
  clarification: [
    ["confused", 5],
    ["confusing", 5],
    ["confuse", 5],
    ["do not understand", 5],
    ["can not understand", 5],
    ["cannot understand", 5],
    ["hard to understand", 5],
    ["nahihirapan", 5],
    ["maintindihan", 5],
    ["kasabot", 5],
    ["libog", 5],
    ["malabo", 4],
    ["dili klaro", 5],
    ["hindi malinaw", 5],
    ["learn", 3],
    ["explain", 4],
    ["clarify", 5],
    ["clarification", 5],
    ["instruction", 4],
    ["instructions", 4],
    ["how to", 4],
    ["paano", 4],
    ["pano", 4],
    ["unsaon", 4],
    ["question", 3],
    ["pangutana", 4],
    ["tanong", 4],
  ],
  help: [
    ["help", 4],
    ["assist", 4],
    ["assistance", 4],
    ["problem", 3],
    ["issue", 3],
    ["concern", 3],
    ["unable", 4],
    ["struggle", 4],
    ["struggling", 4],
    ["need", 2],
    ["tulong", 4],
    ["patulong", 4],
    ["tabang", 4],
    ["patabang", 4],
    ["palihug", 4],
    ["fix", 3],
    ["broken", 4],
  ],
  unrelated: [
    ["mall", 5],
    ["shopping", 5],
    ["gala", 5],
    ["tambay", 5],
    ["laag", 5],
    ["suroy", 5],
    ["kain", 4],
    ["kaon", 4],
    ["lunch", 4],
    ["dinner", 4],
    ["coffee", 4],
    ["kape", 4],
    ["game", 5],
    ["gaming", 5],
    ["ml", 5],
    ["valorant", 5],
    ["roblox", 5],
    ["dota", 5],
    ["movie", 4],
    ["anime", 4],
    ["netflix", 5],
    ["tiktok", 5],
    ["joke", 5],
    ["bored", 4],
    ["laay", 4],
    ["tulog", 4],
    ["weather", 4],
    ["ulan", 4],
    ["baha", 4],
  ],
};

const GREETING_FEATURES = new Set([
  "hi",
  "hello",
  "hey",
  "good",
  "goodmorning",
  "morning",
  "afternoon",
  "evening",
  "thanks",
  "thank",
  "you",
  "sir",
  "miss",
  "maam",
  "professor",
  "po",
]);

function normalizeNlpText(text) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’‘]/gu, "'")
    .replace(/\bdli\b/gu, "dili")
    .replace(/\b(hndi|ndi)\b/gu, "hindi")
    .replace(/\bma[- ]?open\b/gu, "maopen")
    .replace(/\b(di|hindi|dili|wa|wala)\s+maopen\b/gu, "cannot open")
    .replace(/\b(can|do)n[' ]?t\b/gu, "$1nt")
    .replace(/\b(can|do)nt\b/gu, "$1 not")
    .replace(/\b(pls|plz)\b/gu, "please")
    .replace(/\bma'?am\b|\bmam\b/gu, "maam")
    .replace(/\bkanus[- ]?a\b/gu, "kanus a")
    .replace(/\blog[- ]?in\b/gu, "log in")
    .replace(/\bdue[- ]?date\b/gu, "due date")
    .replace(/[^\p{L}\p{N}' ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function lightStem(token) {
  if (token === "goodmorning") return token;
  if (token.length <= 4) return token;
  if (token.endsWith("ies") && token.length > 5)
    return token.slice(0, -3) + "y";
  if (token.endsWith("ing") && token.length > 5) return token.slice(0, -3);
  if (token.endsWith("ed") && token.length > 4) return token.slice(0, -2);
  if (token.endsWith("es") && token.length > 4) return token.slice(0, -2);
  if (token.endsWith("s") && token.length > 3) return token.slice(0, -1);
  return token;
}

function extractNlpFeatures(text) {
  const normalized = normalizeNlpText(text);
  const rawTokens =
    normalized.match(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)?/gu) || [];
  const tokens = rawTokens
    .map(lightStem)
    .filter((token) => !NLP_STOPWORDS.has(token) && token.length > 1);
  const tokenSet = new Set(tokens);
  const bigrams = new Set(
    tokens.slice(1).map((token, index) => `${tokens[index]} ${token}`),
  );
  return { normalized, tokens, tokenSet, bigrams };
}

function scoreIntent(text, features, intent) {
  return NLP_INTENT_FEATURES[intent].reduce((score, [feature, weight]) => {
    const normalizedFeature = normalizeNlpText(feature);
    const featureTokens = normalizedFeature.split(" ");
    const matched =
      featureTokens.length === 1
        ? features.tokenSet.has(lightStem(normalizedFeature))
        : text.includes(normalizedFeature);
    return score + (matched ? weight : 0);
  }, 0);
}

export function analyze(messages) {
  const original = messages
    .filter((message) => message.role === "Student")
    .map((message) => message.text)
    .join(" ");
  const features = extractNlpFeatures(original);
  const text = features.normalized;
  const deadline =
    /\b(?:tomorrow|today|deadline|due tonight|urgent|asap|bukas|ngayon|immediate)\b/u.test(
      text,
    );
  const scores = Object.keys(NLP_INTENT_FEATURES).reduce((result, intent) => {
    result[intent] = scoreIntent(text, features, intent);
    return result;
  }, {});

  if (scores.access >= 4)
    return {
      classification: "Student concern",
      category: "Access issue",
      priority: deadline ? "High" : "Medium",
      summary: deadline
        ? "The student reports an access problem and mentions a deadline or requests urgent help."
        : "The student reports difficulty accessing course resources.",
      reason: deadline
        ? "Access is blocked and the student indicates a time-sensitive need."
        : "The student may need help opening the course resource.",
    };
  if (scores.grade >= 4)
    return {
      classification: "Student concern",
      category: "Grade inquiry",
      priority: "Medium",
      summary: "The student asks for clarification about a grade.",
      reason: "The professor can review the grade and explain the result.",
    };
  if (scores.schedule >= 5)
    return {
      classification: "Ordinary question",
      category: "Class schedule inquiry",
      priority: "Medium",
      summary: "The student asks to confirm class timing.",
      reason: "The student needs routine course information.",
    };
  const greetingOnly =
    features.tokens.length > 0 &&
    features.tokens.every((token) => GREETING_FEATURES.has(token));
  if (greetingOnly)
    return {
      classification: "Greeting",
      category: "Politeness",
      priority: "Low",
      summary: "The message is a standalone greeting or acknowledgment.",
      reason: "There is no specific issue to act on.",
    };
  if (
    scores.unrelated >= 5 &&
    scores.coursework < 3 &&
    scores.access < 4 &&
    scores.grade < 4 &&
    scores.schedule < 5
  )
    return {
      classification: "Unrelated discussion",
      category: "Not applicable",
      priority: "Low",
      summary: "The message does not describe a course issue.",
      reason: "There is no course-related action requested.",
    };
  if (scores.coursework >= 3)
    return {
      classification: "Student concern",
      category: "Coursework",
      priority: deadline ? "High" : "Medium",
      summary: "The student requests help with coursework.",
      reason: deadline
        ? "The student indicates a time-sensitive coursework issue."
        : "The professor can review the coursework request.",
    };
  if (scores.clarification >= 4) {
    return {
      classification: "Student concern",
      category: "Course content clarification",
      priority: "Medium",
      summary:
        "The student is having difficulty understanding course content and asks for help.",
      reason:
        "The student describes a learning difficulty that the professor can clarify.",
    };
  }
  if (scores.help >= 2 || deadline) {
    return {
      classification: "Student concern",
      category: "General course concern",
      priority: deadline ? "High" : "Medium",
      summary: "The student raised a general concern for this course.",
      reason: deadline
        ? "The message contains a deadline or urgency cue."
        : "The message contains a request or difficulty for the professor to address.",
    };
  }
  return {
    classification: "Other message",
    category: "General course message",
    priority: "Low",
    summary: "The student sent a general message about this course.",
    reason: "The message has no clear request for help or urgency cue.",
  };
}

export function isDemoStudent(ticket) {
  return ticket.student === demoStudent || ticket.student === "Alex Rivera";
}

export function ticketStudent(ticket) {
  return isDemoStudent(ticket) ? demoStudent : ticket.student;
}

export function priorityOf(ticket) {
  return ticket.override || ticket.analysis.priority;
}

function validateAnalysis(analysis) {
  const classifications = [
    "Student concern",
    "Ordinary question",
    "Greeting",
    "Unrelated discussion",
    "Other message",
  ];
  if (
    !analysis ||
    !classifications.includes(analysis.classification) ||
    typeof analysis.category !== "string" ||
    !priorities.includes(analysis.priority) ||
    typeof analysis.summary !== "string" ||
    typeof analysis.reason !== "string" ||
    (analysis.model !== undefined &&
      (typeof analysis.model !== "string" ||
        typeof analysis.semanticScore !== "number" ||
        !Number.isFinite(analysis.semanticScore)))
  ) {
    throw new Error("The NLP analysis result is invalid.");
  }
}

export function sortTickets(tickets) {
  return [...tickets].sort(
    (a, b) =>
      (a.status === "Resolved") - (b.status === "Resolved") ||
      ranking[priorityOf(a)] - ranking[priorityOf(b)] ||
      b.updatedAt.localeCompare(a.updatedAt),
  );
}

export function recurringIssues(tickets) {
  const groups = new Map();
  for (const ticket of tickets) {
    if (
      ticket.status === "Resolved" ||
      ticket.analysis.classification !== "Student concern"
    )
      continue;
    const key = JSON.stringify([ticket.course, ticket.analysis.category]);
    const group = groups.get(key) || {
      key,
      course: ticket.course,
      category: ticket.analysis.category,
      tickets: [],
    };
    group.tickets.push(ticket);
    groups.set(key, group);
  }
  return [...groups.values()].filter(
    (group) =>
      new Set(group.tickets.map((ticket) => ticketStudent(ticket))).size > 1,
  );
}

function limit(value, max) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    throw new Error("Enter valid text within the character limit.");
  return value.trim();
}

function generateTitle(message, analysis) {
  if (analysis.classification === "Greeting") return analysis.category;
  const subject = message
    .replace(
      /^(?:(?:hi|hello|hey|good\s?morning|good afternoon|good evening)(?:\s+(?:sir|ma[’']?am|professor|po))?[,!:.\s]+)+/iu,
      "",
    )
    .replace(/\s+/g, " ")
    .trim();
  const firstSentence = subject
    .match(/^.+?(?:[.!?](?=\s|$)|$)/u)?.[0]
    .replace(/[.!?]+$/u, "")
    .trim();
  if (!firstSentence || !/[\p{L}\p{N}]/u.test(firstSentence))
    return analysis.category;
  const characters = Array.from(firstSentence);
  if (characters.length <= 64) return firstSentence;
  const prefix = characters.slice(0, 63).join("");
  const boundary = prefix.lastIndexOf(" ");
  return (boundary >= 36 ? prefix.slice(0, boundary) : prefix) + "…";
}

export function createTicket({
  id,
  course,
  title,
  body,
  student = demoStudent,
  at,
  analysis: suppliedAnalysis,
}) {
  if (!courses.some((item) => item.id === course))
    throw new Error("Choose a course.");
  const messages = [{ id, role: "Student", text: limit(body, 2000), at }];
  const analysis = suppliedAnalysis || analyze(messages);
  if (suppliedAnalysis) validateAnalysis(suppliedAnalysis);
  return {
    id,
    course,
    title:
      title === undefined
        ? generateTitle(messages[0].text, analysis)
        : limit(title, 100),
    student,
    messages,
    status: "Open",
    override: "",
    assignee: "",
    archived: false,
    unread: false,
    updatedAt: at,
    analysis,
    events: [{ id, text: "Ticket opened", at }],
  };
}

const previousProfessors = {
  research: "Prof. Morgan Reyes",
  nlp: "Prof. Taylor Cruz",
  vision: "Prof. Jordan Santos",
};

export function refreshWorkspace(state) {
  const tickets = state.tickets.map((ticket) => {
    const previous = previousProfessors[ticket.course];
    const professor = courses.find(
      (course) => course.id === ticket.course,
    )?.professor;
    if (
      previous &&
      professor &&
      (ticket.assignee === previous ||
        ticket.events.some((event) => event.text === "Assigned to " + previous))
    ) {
      ticket = {
        ...ticket,
        assignee: ticket.assignee === previous ? professor : ticket.assignee,
        events: ticket.events.map((event) =>
          event.text === "Assigned to " + previous
            ? { ...event, text: "Assigned to " + professor }
            : event,
        ),
      };
    }
    if (
      ticket.analysis.classification === "Unrelated discussion" &&
      ticket.analysis.category === "General discussion"
    ) {
      const analysis = { ...ticket.analysis, category: "Not applicable" };
      return {
        ...ticket,
        analysis,
        title:
          ticket.title === "General discussion"
            ? generateTitle(ticket.messages[0].text, analysis)
            : ticket.title,
      };
    }
    if (
      ticket.analysis.classification !== "Needs review" &&
      ticket.analysis.priority !== "Needs review"
    )
      return ticket;
    return { ...ticket, analysis: analyze(ticket.messages) };
  });
  return tickets.every((ticket, index) => ticket === state.tickets[index])
    ? state
    : { ...state, tickets };
}

export function applyAction(state, action, { id, at }) {
  state = refreshWorkspace(state);
  const { kind, ticketId, role, value } = action;
  if (!roles.includes(role)) throw new Error("Choose a demo role.");
  if (kind === "create" && role === "Student") {
    const created = createTicket({
      id,
      course: action.course,
      body: action.body,
      analysis: action.analysis,
      at,
    });
    const [professor] = assigneesFor(created.course);
    created.assignee = professor;
    created.events.push({
      id: id + "-assignment",
      text: "Assigned to " + professor,
      at,
    });
    return { tickets: [created, ...state.tickets] };
  }
  if (kind === "deleteAllArchived" && role === "Student") {
    const remaining = state.tickets.filter(
      (item) => !isDemoStudent(item) || !item.archived,
    );
    if (remaining.length === state.tickets.length)
      throw new Error("This action is unavailable.");
    return { ...state, tickets: remaining };
  }
  if (kind === "deleteAllProfessorArchived" && role === "Professor") {
    if (!courses.some((course) => course.id === action.professorCourse))
      throw new Error("Choose a course.");
    const remaining = state.tickets.filter(
      (item) =>
        item.course !== action.professorCourse || !item.professorArchived,
    );
    if (remaining.length === state.tickets.length)
      throw new Error("This action is unavailable.");
    return { ...state, tickets: remaining };
  }
  const ticket = state.tickets.find((item) => item.id === ticketId);
  if (!ticket || (role === "Student" && !isDemoStudent(ticket)))
    throw new Error("This ticket is unavailable in this view.");
  if (role === "Professor" && action.professorCourse !== ticket.course)
    throw new Error("This ticket belongs to another subject.");
  if (kind === "deleteArchived" && role === "Student" && ticket.archived)
    return {
      ...state,
      tickets: state.tickets.filter((item) => item.id !== ticketId),
    };
  if (
    kind === "deleteProfessorArchived" &&
    role === "Professor" &&
    ticket.professorArchived
  )
    return {
      ...state,
      tickets: state.tickets.filter((item) => item.id !== ticketId),
    };
  if (kind === "refineAnalysis" && role === "Student") {
    const latest = ticket.messages.findLast((message) => message.role === "Student");
    if (!latest || latest.id !== action.messageId || ticket.status === "Resolved") return state;
    validateAnalysis(action.analysis);
    return {
      ...state,
      tickets: state.tickets.map((item) =>
        item.id === ticketId ? { ...item, analysis: action.analysis } : item,
      ),
    };
  }
  const next = { ...ticket };
  let event;
  if (
    kind === "reply" &&
    role !== "Administrator" &&
    (role === "Student" ? !ticket.archived : !ticket.professorArchived) &&
    ticket.status !== "Resolved"
  ) {
    next.messages = [
      ...ticket.messages,
      { id, role, text: limit(value, 2000), at },
    ];
    next.unread = role === "Professor";
    if (role === "Student") {
      next.analysis = action.analysis || analyze(next.messages);
      if (action.analysis) validateAnalysis(action.analysis);
      if (ticket.status === "Waiting for student") next.status = "In progress";
    }
    event =
      next.status === ticket.status
        ? role + " replied"
        : "Student replied · In progress";
  } else if (
    kind === "archive" &&
    role === "Student" &&
    typeof value === "boolean"
  ) {
    next.archived = value;
  } else if (
    kind === "professorArchive" &&
    role === "Professor" &&
    typeof value === "boolean"
  ) {
    next.professorArchived = value;
    event = value
      ? "Removed from professor inbox"
      : "Restored to professor inbox";
  } else if (kind === "read" && role === "Student") {
    next.unread = false;
  } else if (
    kind === "status" &&
    role !== "Student" &&
    statuses.includes(value)
  ) {
    next.status = value;
    event = "Status changed to " + value;
  } else if (
    kind === "assign" &&
    role === "Administrator" &&
    (value === "" || assigneesFor(ticket.course).includes(value))
  ) {
    next.assignee = value;
    event = value ? "Assigned to " + value : "Ticket unassigned";
  } else if (
    kind === "priority" &&
    role === "Professor" &&
    (value === "" || priorities.includes(value))
  ) {
    next.override = value;
    event = value
      ? "Priority changed to " + value
      : "Suggested priority restored";
  } else {
    throw new Error("This action is unavailable.");
  }
  if (event) {
    next.updatedAt = at;
    next.events = [...ticket.events, { id, text: event, at }];
  }
  return {
    tickets: state.tickets.map((item) => (item.id === ticketId ? next : item)),
  };
}
