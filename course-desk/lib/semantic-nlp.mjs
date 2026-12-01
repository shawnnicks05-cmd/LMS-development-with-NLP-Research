const MODEL_ID = "Xenova/paraphrase-multilingual-MiniLM-L12-v2";

const INTENTS = {
  access: {
    category: "Access issue",
    classification: "Student concern",
    summary:
      "The student may be unable to access a course resource or account.",
    examples: [
      "I cannot open or access my course files, module, or learning platform.",
      "The course page is locked, unavailable, or shows an access permission error.",
      "Hindi ko mabuksan ang file o module dahil denied ang access ko.",
      "Di ko ma-open yung file o makapag-login sa learning platform.",
      "Hindi ko ma-open ang file.",
    ],
  },
  grade: {
    category: "Grade inquiry",
    classification: "Student concern",
    summary: "The student is asking about a score, grade, or grading decision.",
    examples: [
      "I would like to ask about my grade, score, or how my work was evaluated.",
      "Could you explain why I received this mark for the assignment?",
      "Magtatanong sana ako tungkol sa grado o score ko.",
      "Puwede bang ipaliwanag kung paano kinuwenta ang marka ko?",
    ],
  },
  schedule: {
    category: "Class schedule inquiry",
    classification: "Ordinary question",
    summary:
      "The student is asking when a class or course activity takes place.",
    examples: [
      "What day and time does our class meet?",
      "Has the class schedule or meeting time changed?",
      "Kailan at anong oras ang klase natin?",
      "May pagbabago ba sa schedule ng klase?",
    ],
  },
  coursework: {
    category: "Coursework",
    classification: "Student concern",
    summary:
      "The student is asking for help with an assignment or course requirement.",
    examples: [
      "I need help with an assignment, exam, activity, or course requirement.",
      "I have a question about submitting or uploading my coursework.",
      "Kailangan ko ng tulong sa assignment o requirements ng subject.",
      "Hindi ko alam kung paano ipapasa ang activity.",
    ],
  },
  clarification: {
    category: "Course content clarification",
    classification: "Student concern",
    summary: "The student is having difficulty understanding course content.",
    examples: [
      "I do not understand this topic and need it explained another way.",
      "I am confused about the lesson and would like clarification.",
      "Nahihirapan akong intindihin ang lesson at kailangan ko ng paliwanag.",
      "Hindi ko maintindihan ang topic kahit binasa ko na ang materials.",
    ],
  },
  generalConcern: {
    category: "General course concern",
    classification: "Student concern",
    summary:
      "The student raised a course-related concern that needs staff help.",
    examples: [
      "I have a problem with my course and need someone to help me.",
      "I am struggling with a course issue that does not fit another category.",
      "Please help me with this.",
      "I need help with this.",
      "May concern ako tungkol sa subject at kailangan ko ng tulong.",
      "May problema ako sa klase at hindi ko alam kung sino ang lalapitan.",
    ],
  },
  greeting: {
    category: "Politeness",
    classification: "Greeting",
    summary: "The message is a greeting or acknowledgment without a request.",
    examples: [
      "Hello, good morning, and thank you.",
      "Hi sir, good morning po.",
      "Salamat po, magandang umaga.",
    ],
  },
  unrelated: {
    category: "Not applicable",
    classification: "Unrelated discussion",
    summary: "The message does not appear to be about a course or class issue.",
    examples: [
      "I went shopping at the mall with my friends.",
      "I want to talk about a personal hobby unrelated to school.",
      "Namasyal ako sa mall at bumili ng mga damit.",
    ],
  },
  other: {
    category: "General course message",
    classification: "Other message",
    summary: "The student sent a general message without a clear request.",
    examples: [
      "I am sharing a general update without asking for help.",
      "This is a neutral message that does not describe a specific concern.",
      "Nagbibigay lang ako ng update tungkol sa sarili ko.",
    ],
  },
};

const URGENCY_EXAMPLES = [
  "This is urgent and I need help immediately.",
  "The deadline is tomorrow and I may miss it.",
  "Kailangan ko ng tulong ngayon dahil bukas na ang deadline.",
  "Apurahan ito at kailangan ko ng sagot sa lalong madaling panahon.",
];

const LABELS = Object.keys(INTENTS);
let extractorPromise;
let prototypePromise;

async function getExtractor() {
  if (!extractorPromise) {
    extractorPromise = import("@huggingface/transformers")
      .then(({ pipeline }) =>
        pipeline("feature-extraction", MODEL_ID, { dtype: "q8" }),
      )
      .catch((error) => {
        extractorPromise = undefined;
        throw error;
      });
  }
  return extractorPromise;
}

async function getPrototypes(extractor) {
  if (!prototypePromise) {
    const texts = [
      ...LABELS.flatMap((label) => INTENTS[label].examples),
      ...URGENCY_EXAMPLES,
    ];
    prototypePromise = extractor(texts, {
      pooling: "mean",
      normalize: true,
    })
      .then((output) => {
        const vectors = output.tolist();
        let offset = 0;
        const prototypes = {};
        for (const label of LABELS) {
          const count = INTENTS[label].examples.length;
          prototypes[label] = vectors.slice(offset, offset + count);
          offset += count;
        }
        const urgency = vectors.slice(offset);
        return { prototypes, urgency };
      })
      .catch((error) => {
        prototypePromise = undefined;
        throw error;
      });
  }
  return prototypePromise;
}

function cosineSimilarity(left, right) {
  return left.reduce((sum, value, index) => sum + value * right[index], 0);
}

function hasExplicitUrgency(text) {
  return /\b(?:urgent|urgently|asap|immediately|immediate|today|tonight|tomorrow|deadline|due soon|bukas|ngayon|agad|apurahan)\b/iu.test(
    text,
  );
}

export function classifySemanticScores(scores, urgencyScore, text = "") {
  const [best] = Object.entries(scores).sort(
    (left, right) => right[1] - left[1],
  );
  if (!best) throw new Error("No semantic intent scores were produced.");

  const [intent, similarity] = best;
  const matchedIntent = INTENTS[intent];
  if (!matchedIntent || !Number.isFinite(similarity)) {
    throw new Error("The NLP model returned invalid intent scores.");
  }

  const timeSensitive =
    hasExplicitUrgency(text) ||
    (Number.isFinite(urgencyScore) && urgencyScore >= 0.72);
  const actionable = [
    "access",
    "grade",
    "coursework",
    "clarification",
    "generalConcern",
  ].includes(intent);
  const priority = actionable
    ? timeSensitive
      ? "High"
      : "Medium"
    : intent === "schedule"
      ? "Medium"
      : "Low";

  return {
    classification: matchedIntent.classification,
    category: matchedIntent.category,
    priority,
    summary:
      timeSensitive && actionable
        ? `${matchedIntent.summary} The message also appears time-sensitive.`
        : matchedIntent.summary,
    reason: `Matched the ${matchedIntent.category.toLowerCase()} intent by semantic similarity.`,
    model: "multilingual-embeddings",
    semanticScore: Number(similarity.toFixed(4)),
  };
}

export async function analyzeSemantically(messages) {
  const text = messages
    .filter((message) => message.role === "Student")
    .map((message) => message.text)
    .join(" ")
    .trim();
  if (!text)
    throw new Error("Add a student message before running NLP analysis.");

  const extractor = await getExtractor();
  const [{ prototypes, urgency }, output] = await Promise.all([
    getPrototypes(extractor),
    extractor(text, { pooling: "mean", normalize: true }),
  ]);
  const [embedding] = output.tolist();
  const scores = Object.fromEntries(
    LABELS.map((label) => [
      label,
      Math.max(
        ...prototypes[label].map((prototype) =>
          cosineSimilarity(embedding, prototype),
        ),
      ),
    ]),
  );

  return classifySemanticScores(
    scores,
    Math.max(
      ...urgency.map((prototype) => cosineSimilarity(embedding, prototype)),
    ),
    text,
  );
}
