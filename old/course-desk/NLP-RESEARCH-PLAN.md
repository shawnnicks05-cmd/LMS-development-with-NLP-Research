# CourseDesk NLP Research Plan

## Goal

Improve CourseDesk's multilingual ticket classification so it can recognize the intent behind English, Taglish, and Cebuano messages, including personal circumstances that affect coursework.

The current system uses a pretrained multilingual sentence-embedding model and cosine similarity against curated example messages. Adding examples improves the reference set; it does not fine-tune or retrain the model.

## Proposed categories

- **Access issue** — trouble opening course materials, accounts, or learning tools.
- **Grade inquiry** — questions about marks, scores, or grading.
- **Class schedule inquiry** — questions about class dates or times.
- **Coursework** — assignment, project, submission, exam, or requirement questions.
- **Course content clarification** — difficulty understanding a lesson or topic.
- **Personal circumstances** — health, family, or other personal circumstances affecting coursework or requiring an extension.
- **General course concern** — course-related help requests that do not fit another category.
- **Politeness**, **Not applicable**, and **General course message** — greetings, unrelated messages, and other messages without a clear request.

Do not infer a diagnosis or other personal details. Classify only the stated impact on coursework.

Confirm the proposed **Personal circumstances** category before implementation; it is a recommendation, not an existing category.

## Work plan

### 1. Finalize category definitions

Document what belongs in each category and how to handle overlapping cases. For example, a message about being unable to submit work because of a family emergency should be considered for **Personal circumstances**, while a message about a broken upload feature should be **Access issue** or **Coursework**, depending on its wording.

### 2. Curate example phrases

Add generalized, privacy-safe examples to the per-category examples in `data/categories.json`. Include varied English, Taglish, and Cebuano wording, such as:

- A student cannot submit a research project because of a family emergency.
- A student is unwell and cannot complete coursework today.
- A student cannot open a course file before a deadline.
- A student asks for clarification about a final grade.

Avoid copying identifiable ticket text into the source. Have fluent speakers review Taglish and Cebuano examples for natural wording and correct meaning.

### 3. Keep urgency separate from category

Personal or health circumstances should not automatically produce a **High** priority. Set priority using explicit urgency or deadline information. Add and validate local time expressions, including Cebuano wording for “today,” against non-urgent examples.

### 4. Build a held-out evaluation set

Create test messages that are not used as intent prototypes. Include:

- English, Taglish, and Cebuano paraphrases.
- Similar messages that belong to different categories.
- Messages with and without explicit urgency.
- Short, ambiguous, and unrelated messages.

Keep related messages from the same student in only one data split to reduce evaluation leakage.

### 5. Evaluate and refine

Review a confusion matrix and per-category precision, recall, and F1 score, along with macro-F1. Pay particular attention to confusion between **Personal circumstances**, **Coursework**, and **General course concern**. Refine the category definitions or examples based on errors, then rerun the held-out evaluation.

Keep staff priority overrides available. The semantic match score is a similarity measure, not a calibrated probability or a guarantee that a classification is correct.

## Privacy and responsible handling

- Use generalized or anonymized examples; do not put names or sensitive personal ticket text into model prototypes.
- Avoid predicting diagnoses or severity from health-related wording.
- Inference runs in the local Python worker. The pretrained model is downloaded and cached on the machine running Next.js.
- Make clear that tickets may still be sent to and stored by the configured CourseDesk workspace service.

## Suggested completion criteria

- Each category has a clear definition and reviewed multilingual examples.
- Held-out tests cover English, Taglish, and Cebuano, including urgency edge cases.
- Evaluation results and known limitations are recorded.
- Staff can review or override the suggested category and priority.
