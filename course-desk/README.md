# CourseDesk LMS

CourseDesk is a Next.js research prototype for student concerns. A student writes a message from a course, CourseDesk creates and routes the ticket, and the course professor can reply. The administrator can manage tickets across subjects. Workspaces start empty.

## Run locally

Open the `course-desk` folder in VS Code and run:

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Use **Demo view** to switch between Student, Professor, and Administrator. To test the workflow, open a course, submit a message through **Concerns**, then switch to the assigned professor to review the ticket and reply.

## Project structure

| Path | Purpose |
| --- | --- |
| `app/` | Student, professor, and administrator views, plus the workspace API |
| `lib/workspace.mjs` | Tickets, replies, routing, and fallback rules |
| `lib/analysis/` | Category lookup and browser embeddings |
| `data/categories.json` | Allowed category IDs, definitions, and examples |
| `supabase/schema.sql` | Database setup |
| `tests/` | Optional automated checks with temporary sample tickets |

## Optional setup

**Supabase:** Run `supabase/schema.sql` in the project’s SQL Editor. Copy `.env.example` to `.env.local`, set `SUPABASE_URL` and `SUPABASE_SECRET_KEY`, and restart Next.js. Without database configuration, tickets are stored in the browser.

## Add dataset examples

Edit `data/categories.json` and add representative messages to the `examples` array for each matching category. Include paraphrases and relevant languages, then reload the app. The browser compares student text with those examples using multilingual sentence embeddings and cosine similarity. It assigns priority using urgency rules.

The pretrained model files download to the browser on first use. Inference runs in the browser, and student messages go only to the workspace API when Supabase storage is enabled. If the model cannot load, local rules categorize the message. See [the research plan](NLP-RESEARCH-PLAN.md) for evaluation and planned scoring.

## Developer commands

- `npm test` runs optional automated checks.
- `npm run build` builds the full Next.js app.
- `npm run build:site` exports a browser-storage demo to `out/`.

## Share tickets across devices

Team members running CourseDesk against the same Supabase project see the same ticket workspace automatically. Keep the app open and it checks for new tickets and replies every four seconds. The dataset stays in the project files and is shared through Git.

If your team previously set `SUPABASE_WORKSPACE_ID` on every device, keep the same value to continue using that workspace. A new setup needs only the Supabase URL and server secret. Earlier browser-specific workspace records are retained separately. Use fictional or de-identified data in the demo because the role selector gives people in this workspace access to all views.
