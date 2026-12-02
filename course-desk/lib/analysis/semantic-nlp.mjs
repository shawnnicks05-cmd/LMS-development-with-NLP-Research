import { categories as INTENTS, categoryAnalysis, hasExplicitUrgency } from "./categories.mjs";

const MODEL_ID = "Xenova/paraphrase-multilingual-MiniLM-L12-v2";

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
  return {
    ...categoryAnalysis(intent, timeSensitive),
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
