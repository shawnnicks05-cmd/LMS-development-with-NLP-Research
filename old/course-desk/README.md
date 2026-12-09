# CourseDesk LMS

CourseDesk is a Next.js research prototype for student concerns. A student writes a message from a course, CourseDesk creates and routes the ticket, and the course professor can reply. The administrator can manage tickets across subjects. Workspaces start empty.

## Run locally

Open the `course-desk` folder in VS Code and run:

```sh
npm ci
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r requirements.txt
npm run dev
```

Open http://localhost:3000. Use **Demo view** to switch between Student, Professor, and Administrator. To test the workflow, open a course, submit a message through **Concerns**, then switch to the assigned professor to review the ticket and reply.

## Project structure

| Path | Purpose |
| --- | --- |
| `app/` | Student, professor, and administrator views, plus the workspace API |
| `lib/workspace.mjs` | Tickets, replies, routing, and fallback rules |
| `lib/analysis/` | Category lookup and the bridge to the local Python worker |
| `nlp/analyzer.py` | Live Python embedding and priority pipeline |
| `data/categories.json` | Allowed category IDs, definitions, and examples |
| `supabase/schema.sql` | Database setup |
| `tests/` | Optional automated checks with temporary sample tickets |

## Optional setup

**Supabase:** Run `supabase/schema.sql` in the project’s SQL Editor. Copy `.env.example` to `.env.local`, set `SUPABASE_URL` and `SUPABASE_SECRET_KEY`, and restart Next.js. Without database configuration, tickets are stored in the browser.

## Add dataset examples

Edit `data/categories.json` and add representative messages to the `examples` array for each matching category. Include paraphrases and relevant languages, then reload the app. The local Python worker compares student text with those examples using multilingual embeddings and cosine similarity. Edit `data/urgency.json` for urgency examples. Restart Next.js after changing either file to rebuild the cached reference vectors.

The first semantic analysis downloads model files to the server cache. Student text is processed by that local Python process. The app saves tickets first with rule-based labels, then refines them when the Python worker returns. A static export has no Python server and uses the rules. See [the research plan](NLP-RESEARCH-PLAN.md) for evaluation and planned scoring.

## Developer commands

- `npm test` runs optional automated checks.
- `npm run build` builds the full Next.js app.
- `npm run build:site` exports a browser-storage demo to `out/`.

## Share tickets across devices

Team members running CourseDesk against the same Supabase project see the same ticket workspace automatically. Keep the app open and it checks for new tickets and replies every four seconds. The dataset stays in the project files and is shared through Git.

If your team previously set `SUPABASE_WORKSPACE_ID` on every device, keep the same value to continue using that workspace. A new setup needs only the Supabase URL and server secret. Earlier browser-specific workspace records are retained separately. Use fictional or de-identified data in the demo because the role selector gives people in this workspace access to all views.

## Research evaluation

Run from the `course-desk` folder with Node.js and Python 3 installed:

```powershell
python scripts/evaluate.py data/evaluation.smoke.json --mode rules
.venv/Scripts/python.exe scripts/evaluate.py data/evaluation.smoke.json --mode both
```

The first command checks the fallback rules. The second also evaluates the same Python semantic analysis used by the website. Its first run may download the pretrained model. A model error stops the semantic evaluation rather than reporting fallback results as semantic predictions. The evaluation does not create tickets or use Supabase.

Copy `data/evaluation.smoke.json` to `data/evaluation.json` and replace its rows with de-identified, independently labeled messages that you held out of `data/categories.json`. Use a unique ID and label classification, category, and priority for every row. Run the evaluation on that file to compare accuracy, macro-F1, High-priority recall, and disagreements. The smoke cases are known development examples; their results are a pipeline check.

## Python website

The standalone Flask version is in [course-desk-python](../course-desk-python/README.md).
