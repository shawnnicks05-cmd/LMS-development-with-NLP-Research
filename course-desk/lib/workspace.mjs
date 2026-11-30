export const demoStudent = 'Shawn Clyde Ares';
export const courses = [
  { id: 'research', code: 'RES 11049', title: 'Methods of Research in Computing', professor: 'Prof. Petralba', theme: 'green', lesson: 'Research defense preparation', detail: 'Review the defense checklist and confirm access to the required materials.' },
  { id: 'nlp', code: 'NLP 11053', title: 'Natural Language Processing', professor: 'Prof. Magto', theme: 'blue', lesson: 'Text classification', detail: 'Explore how text is normalized and classified into meaningful categories.' },
  { id: 'vision', code: 'CV 11076', title: 'Computer Vision', professor: 'Prof. Tejana', theme: 'gold', lesson: 'Image features', detail: 'Review the examples before starting the image features exercise.' }
];
export const statuses = ['Open', 'In progress', 'Waiting for student', 'Resolved'];
export const priorities = ['High', 'Medium', 'Low'];
export const roles = ['Student', 'Professor', 'Administrator'];
export function assigneesFor(courseId) {
  const course = courses.find(item => item.id === courseId);
  return course ? [course.professor, 'LMS support'] : [];
}
const ranking = { High: 0, Medium: 1, Low: 2 };

export function analyze(messages) {
  const original = messages.filter(message => message.role === 'Student').map(message => message.text).join(' ');
  const text = original.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}.'’ ]+/gu, ' ').replace(/\s+/g, ' ').trim();
  const access = /access|blocked|cannot open|can't open|cant open|won.t open|di (ko |namin )?ma.?open|hindi (ko |namin )?ma.?open|permissions?|login|download|locked|error/.test(text);
  const deadline = /tomorrow|today|deadline|due tonight|urgent|asap|bukas|ngayon|immediate/.test(text);
  if (access) return { classification: 'Student concern', category: 'Access issue', priority: deadline ? 'High' : 'Medium', summary: deadline ? 'The student reports an access problem and mentions a deadline or requests urgent help.' : 'The student reports difficulty accessing course resources.', reason: deadline ? 'Access is blocked and the student indicates a time-sensitive need.' : 'The student may need help opening the course resource.' };
  if (/\bgrade\b|grading|score|mark|grado/.test(text)) return { classification: 'Student concern', category: 'Grade inquiry', priority: 'Medium', summary: 'The student asks for clarification about a grade.', reason: 'The professor can review the grade and explain the result.' };
  if (/schedule|what time|what day|when is (our |the )?class|kailan|anong oras/.test(text)) return { classification: 'Ordinary question', category: 'Class schedule inquiry', priority: 'Medium', summary: 'The student asks to confirm class timing.', reason: 'The student needs routine course information.' };
  if (/^(?:(?:miss|sir|ma[.’']?am|professor|mr|ms)[ .]+)?(hi|hello|hey|good\s?morning|good afternoon|good evening|thanks|thank you)([ .]*(sir|miss|ma.am|professor|po|hi|hello|good\s?morning|thanks|thank you))*[ .]*$/.test(text)) return { classification: 'Greeting', category: 'Politeness', priority: 'Low', summary: 'The message is a standalone greeting or acknowledgment.', reason: 'There is no specific issue to act on.' };
  if (/\bmall\b|shopping/.test(text) && !/course|class|assignment|research/.test(text)) return { classification: 'Unrelated discussion', category: 'Not applicable', priority: 'Low', summary: 'The message does not describe a course issue.', reason: 'There is no course-related action requested.' };
  if (/assignment|submission|upload|module|material|requirement|exam|activity|defense/.test(text)) return { classification: 'Student concern', category: 'Coursework', priority: deadline ? 'High' : 'Medium', summary: 'The student requests help with coursework.', reason: deadline ? 'The student indicates a time-sensitive coursework issue.' : 'The professor can review the coursework request.' };
  if (/\b(?:confus(?:ed|ing)|(?:don't|dont|do not|can't|cant|cannot) understand|hard to understand|how (?:do|can|should) (?:we|i) learn|nahihirapan|hindi (?:ko|namin) maintindihan)\b/u.test(text)) {
    return { classification: 'Student concern', category: 'Course content clarification', priority: 'Medium', summary: 'The student is having difficulty understanding course content and asks for help.', reason: 'The student describes a learning difficulty that the professor can clarify.' };
  }
  const asksForHelp = /\b(?:help|assist(?:ance)?|please|problem|issue|unable|cannot|can['’]?t|need|struggling|tulong|patulong)\b/u.test(text);
  if (asksForHelp || deadline) {
    return { classification: 'Student concern', category: 'General course concern', priority: deadline ? 'High' : 'Medium', summary: 'The student raised a general concern for this course.', reason: deadline ? 'The message contains a deadline or urgency cue.' : 'The message contains a request or difficulty for the professor to address.' };
  }
  return { classification: 'Other message', category: 'General course message', priority: 'Low', summary: 'The student sent a general message about this course.', reason: 'The message has no clear request for help or urgency cue.' };
}

export function isDemoStudent(ticket) {
  return ticket.student === demoStudent || ticket.student === 'Alex Rivera';
}

export function ticketStudent(ticket) {
  return isDemoStudent(ticket) ? demoStudent : ticket.student;
}

export function priorityOf(ticket) {
  return ticket.override || ticket.analysis.priority;
}

export function sortTickets(tickets) {
  return [...tickets].sort((a, b) => (a.status === 'Resolved') - (b.status === 'Resolved') || ranking[priorityOf(a)] - ranking[priorityOf(b)] || b.updatedAt.localeCompare(a.updatedAt));
}

export function recurringIssues(tickets) {
  const groups = new Map();
  for (const ticket of tickets) {
    if (ticket.status === 'Resolved' || ticket.analysis.classification !== 'Student concern') continue;
    const key = JSON.stringify([ticket.course, ticket.analysis.category]);
    const group = groups.get(key) || { key, course: ticket.course, category: ticket.analysis.category, tickets: [] };
    group.tickets.push(ticket);
    groups.set(key, group);
  }
  return [...groups.values()].filter(group => new Set(group.tickets.map(ticket => ticketStudent(ticket))).size > 1);
}

function limit(value, max) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new Error('Enter valid text within the character limit.');
  return value.trim();
}

function generateTitle(message, analysis) {
  if (analysis.classification === 'Greeting') return analysis.category;
  const subject = message
    .replace(/^(?:(?:hi|hello|hey|good\s?morning|good afternoon|good evening)(?:\s+(?:sir|ma[’']?am|professor|po))?[,!:.\s]+)+/iu, '')
    .replace(/\s+/g, ' ')
    .trim();
  const firstSentence = subject.match(/^.+?(?:[.!?](?=\s|$)|$)/u)?.[0].replace(/[.!?]+$/u, '').trim();
  if (!firstSentence || !/[\p{L}\p{N}]/u.test(firstSentence)) return analysis.category;
  const characters = Array.from(firstSentence);
  if (characters.length <= 64) return firstSentence;
  const prefix = characters.slice(0, 63).join('');
  const boundary = prefix.lastIndexOf(' ');
  return (boundary >= 36 ? prefix.slice(0, boundary) : prefix) + '…';
}

export function createTicket({ id, course, title, body, student = demoStudent, at }) {
  if (!courses.some(item => item.id === course)) throw new Error('Choose a course.');
  const messages = [{ id, role: 'Student', text: limit(body, 2000), at }];
  const analysis = analyze(messages);
  return { id, course, title: title === undefined ? generateTitle(messages[0].text, analysis) : limit(title, 100), student, messages, status: 'Open', override: '', assignee: '', archived: false,
    unread: false, updatedAt: at, analysis, events: [{ id, text: 'Ticket opened', at }] };
}

const previousProfessors = { research: 'Prof. Morgan Reyes', nlp: 'Prof. Taylor Cruz', vision: 'Prof. Jordan Santos' };

export function refreshWorkspace(state) {
  const tickets = state.tickets.map(ticket => {
    const previous = previousProfessors[ticket.course];
    const professor = courses.find(course => course.id === ticket.course)?.professor;
    if (previous && professor && (ticket.assignee === previous || ticket.events.some(event => event.text === 'Assigned to ' + previous))) {
      ticket = {
        ...ticket,
        assignee: ticket.assignee === previous ? professor : ticket.assignee,
        events: ticket.events.map(event => event.text === 'Assigned to ' + previous ? { ...event, text: 'Assigned to ' + professor } : event),
      };
    }
    if (ticket.analysis.classification === 'Unrelated discussion' && ticket.analysis.category === 'General discussion') {
      const analysis = { ...ticket.analysis, category: 'Not applicable' };
      return { ...ticket, analysis, title: ticket.title === 'General discussion' ? generateTitle(ticket.messages[0].text, analysis) : ticket.title };
    }
    if (ticket.analysis.classification !== 'Needs review' && ticket.analysis.priority !== 'Needs review') return ticket;
    return { ...ticket, analysis: analyze(ticket.messages) };
  });
  return tickets.every((ticket, index) => ticket === state.tickets[index]) ? state : { ...state, tickets };
}

export function seedWorkspace() {
  const samples = [
    ['CD-101', 'research', 'Defense materials inaccessible', 'Our research defense is tomorrow, but I cannot access the required research materials. Please help.', demoStudent],
    ['CD-102', 'research', 'Final grade clarification', 'Could you confirm my final grade? I submitted all the requirements.', demoStudent],
    ['CD-103', 'research', 'Research class schedule', 'Can you confirm our class schedule for Tuesday and Thursday?', 'Sam Cruz'],
    ['CD-104', 'research', 'Permission denied on defense guide', 'The defense guide says access denied when I try to download it.', 'Sam Cruz'],
    ['CD-105', 'nlp', 'Module submission question', 'I need help with the activity submission for this module.', 'Jamie Santos']
  ];
  return { tickets: samples.map(([id, course, title, body, student], index) => createTicket({ id, course, title, body, student, at: new Date(Date.UTC(2026, 10, 24, 2, 0, 0) - index * 3600000).toISOString() })) };
}

export function applyAction(state, action, { id, at }) {
  state = refreshWorkspace(state);
  const { kind, ticketId, role, value } = action;
  if (!roles.includes(role)) throw new Error('Choose a demo role.');
  if (kind === 'create' && role === 'Student') {
    const created = createTicket({ id, course: action.course, body: action.body, at });
    const [professor] = assigneesFor(created.course);
    created.assignee = professor;
    created.events.push({ id: id + '-assignment', text: 'Assigned to ' + professor, at });
    return { tickets: [created, ...state.tickets] };
  }
  const ticket = state.tickets.find(item => item.id === ticketId);
  if (!ticket || (role === 'Student' && !isDemoStudent(ticket))) throw new Error('This ticket is unavailable in this view.');
  if (role === 'Professor' && action.professorCourse !== ticket.course) throw new Error('This ticket belongs to another subject.');
  const next = { ...ticket };
  let event;
  if (kind === 'reply' && role !== 'Administrator' && (role === 'Student' ? !ticket.archived : !ticket.professorArchived) && ticket.status !== 'Resolved') {
    next.messages = [...ticket.messages, { id, role, text: limit(value, 2000), at }];
    next.unread = role === 'Professor';
    if (role === 'Student') {
      next.analysis = analyze(next.messages);
      if (ticket.status === 'Waiting for student') next.status = 'In progress';
    }
    event = next.status === ticket.status ? role + ' replied' : 'Student replied · In progress';
  } else if (kind === 'archive' && role === 'Student' && typeof value === 'boolean') {
    next.archived = value;
  } else if (kind === 'professorArchive' && role === 'Professor' && typeof value === 'boolean') {
    next.professorArchived = value;
    event = value ? 'Removed from professor inbox' : 'Restored to professor inbox';
  } else if (kind === 'read' && role === 'Student') {
    next.unread = false;
  } else if (kind === 'status' && role !== 'Student' && statuses.includes(value)) {
    next.status = value;
    event = 'Status changed to ' + value;
  } else if (kind === 'assign' && role === 'Administrator' && (value === '' || assigneesFor(ticket.course).includes(value))) {
    next.assignee = value;
    event = value ? 'Assigned to ' + value : 'Ticket unassigned';
  } else if (kind === 'priority' && role === 'Professor' && (value === '' || priorities.includes(value))) {
    next.override = value;
    event = value ? 'Priority changed to ' + value : 'Suggested priority restored';
  } else {
    throw new Error('This action is unavailable.');
  }
  if (event) {
    next.updatedAt = at;
    next.events = [...ticket.events, { id, text: event, at }];
  }
  return { tickets: state.tickets.map(item => item.id === ticketId ? next : item) };
}
