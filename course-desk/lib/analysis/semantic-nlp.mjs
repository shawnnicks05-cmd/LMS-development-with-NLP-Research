import { categories as INTENTS, categoryAnalysis, hasExplicitUrgency } from "./categories.mjs";

const MODEL_ID = "Xenova/paraphrase-multilingual-MiniLM-L12-v2";

const URGENCY_EXAMPLES = [
  "This is urgent and I need help immediately.",
  "The deadline is tomorrow and I may miss it.",
  "Kailangan ko ng tulong ngayon dahil bukas na ang deadline.",
  "Apurahan ito at kailangan ko ng sagot sa lalong madaling panahon.",
  "I urgently need assistance with this problem.",
  "Please help me as soon as possible.",
  "I need immediate attention regarding my situation.",
  "This matter requires urgent action.",
  "I cannot wait any longer for assistance.",
  "Please respond immediately because this is time-sensitive.",
  "I need help right away because the situation is getting worse.",
  "This issue needs to be addressed as soon as possible.",
  "I am facing an emergency and need assistance now.",
  "I have a serious problem that requires immediate attention.",
  "I need an urgent response because I am running out of time.",
  "I was rushed to the hospital due to a medical emergency.",
  "I am currently hospitalized and cannot attend my examination.",
  "I am experiencing a serious medical condition and need immediate assistance.",
  "I need to seek emergency medical treatment today.",
  "I am unable to attend class because I was admitted to the hospital.",
  "My medical condition suddenly worsened and I need urgent attention.",
  "I have been advised to undergo emergency medical treatment.",
  "I am currently receiving medical care and cannot complete my school requirements.",
  "I experienced a medical emergency and need to inform my instructor immediately.",
  "I need urgent consideration because I am recovering from an emergency operation.",
  "I was involved in a serious car accident and need immediate assistance.",
  "I got into a motorcycle accident on my way to school.",
  "I was injured in an accident and cannot attend class today.",
  "My family was involved in a road accident and I need to attend to them immediately.",
  "I need urgent assistance because I was involved in an unexpected accident.",
  "I am currently dealing with the consequences of a serious accident.",
  "I cannot submit my requirements because I was injured in an accident.",
  "I need immediate consideration because I was involved in an emergency situation.",
  "My father was involved in a serious accident and is currently hospitalized.",
  "My mother is currently in the hospital and I need to take care of her.",
  "A family member is in critical condition and I need to attend to them immediately.",
  "There is a family emergency that requires my immediate attention.",
  "I need to go home immediately because of an emergency involving my family.",
  "My family is experiencing an unexpected crisis and I cannot focus on my schoolwork.",
  "I need an extension because I had to attend to a family emergency.",
  "My parent was rushed to the hospital and I need to be with them.",
  "I am unable to attend my classes because of an emergency at home.",
  "I need urgent consideration due to a serious family situation.",
  "Our house caught fire, and my family had to evacuate immediately.",
  "Our area was affected by severe flooding and I cannot access my school materials.",
  "I had to evacuate because of an unexpected disaster.",
  "My family was affected by a natural disaster and needs immediate assistance.",
  "Our home was damaged by a storm and I cannot complete my requirements on time.",
  "I cannot attend class because our area is currently experiencing an emergency.",
  "I need urgent assistance because our community was affected by a disaster.",
  "I lost access to my school materials because of an emergency evacuation.",
  "My final examination starts in one hour, and I cannot access the examination materials.",
  "The submission portal is not working and the deadline is in a few minutes.",
  "My assignment is due tonight, but I cannot upload my file.",
  "I urgently need access to the course module because our examination is tomorrow.",
  "I cannot take my examination because my account is suddenly inaccessible.",
  "The deadline is approaching and I still cannot access the required materials.",
  "I need immediate help because my final project submission closes today.",
  "My examination is currently ongoing, but I cannot open the exam link.",
  "I have a defense tomorrow and an important requirement is still unavailable.",
  "I might fail to submit my coursework because of a technical problem that needs immediate attention.",
  "I have reported this problem several times, but it remains unresolved.",
  "I urgently need assistance because this issue is preventing me from completing my requirements.",
  "This problem has been affecting my studies for several days and needs immediate attention.",
  "I have tried multiple times to resolve this issue, but nothing has worked.",
  "I cannot proceed with my coursework until this issue is fixed.",
  "This unresolved issue is putting my academic requirements at risk.",
  "I have already contacted support, but I still need urgent assistance.",
  "I am unable to continue my schoolwork because the same problem keeps happening.",
  "I need this issue resolved immediately because it is affecting my academic progress.",
  "Kailangan ko po ng agarang tulong dahil malapit na ang deadline.",
  "Nasa ospital po ako ngayon dahil sa isang emergency.",
  "Naaksidente po ako at kailangan ko ng agarang tulong.",
  "Naospital po ang aking magulang kaya hindi ako makakapasok ngayon.",
  "May emergency po sa pamilya namin at kailangan ko pong umuwi agad.",
  "Hindi ko po ma-access ang exam kahit nagsisimula na ito.",
  "Mamayang gabi na po ang deadline at hindi pa rin gumagana ang submission portal.",
  "Bukas na po ang defense namin at hindi ko pa rin ma-access ang required materials.",
  "Kailangan ko po itong maayos agad dahil maaapektuhan ang aking requirements.",
  "Hindi ko na po kayang maghintay dahil malapit na ang deadline.",
  "May nangyaring aksidente sa pamilya namin at kailangan ko pong asikasuhin ito ngayon.",
  "Hindi po ako makakapagpasa sa oras dahil nasa ospital po ako.",
  "Agarang tulong po ang kailangan ko dahil hindi ako makapagpatuloy sa aking coursework.",
  "Paulit-ulit na po ang problemang ito at hindi pa rin naaayos.",
  "Kailangan ko po ng immediate assistance dahil ongoing na ang examination.",
  "I need help urgently because I am unable to continue my studies due to this situation.",
  "Please consider my request immediately because I am facing an unexpected emergency.",
  "I am running out of time and urgently need my instructor's assistance.",
  "I cannot wait until next week because my academic deadline is today.",
  "This situation is seriously affecting my ability to complete my academic responsibilities."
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
