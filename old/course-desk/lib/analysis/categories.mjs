import INTENTS from "../../data/categories.json" with { type: "json" };

export { INTENTS as categories };

export function hasExplicitUrgency(text) {
  return /\b(?:urgent|urgently|asap|immediately|immediate|today|tonight|tomorrow|deadline|due soon|bukas|ngayon|agad|apurahan)\b/iu.test(
    text,
  );
}

export function categoryAnalysis(intent, timeSensitive) {
  if (!Object.hasOwn(INTENTS, intent)) throw new Error("Unknown category ID.");
  const category = INTENTS[intent];
  const actionable = category.classification === "Student concern";
  const priority = actionable ? (timeSensitive ? "High" : "Medium") :
    category.classification === "Ordinary question" ? "Medium" : "Low";
  return {
    classification: category.classification,
    category: category.category,
    priority,
    summary: timeSensitive && actionable
      ? `${category.summary} The message also appears time-sensitive.`
      : category.summary,
    reason: timeSensitive && actionable
      ? "The message describes a course concern with a time-sensitive cue."
      : actionable ? "The message asks for help with a course concern."
      : "The message does not describe an urgent course concern.",
  };
}
