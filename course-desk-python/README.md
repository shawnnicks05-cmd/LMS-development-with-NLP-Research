# CourseDesk Python

The standalone Flask version of CourseDesk. It uses Python for routes, ticket handling, Supabase access, and NLP. The templates use HTML and CSS. A small browser script refreshes the inbox and conversation.

## Run on Windows

Open this folder in VS Code and run:

```powershell
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r requirements.txt
.venv/Scripts/python.exe -m flask --app python_web.app run --port 5000
```

Open http://localhost:5000. When Supabase is unconfigured, tickets are saved to a SQLite file in this folder.

## Use the shared Supabase tickets

Create `.env.local` in this folder and set `SUPABASE_URL` and `SUPABASE_SECRET_KEY` for the same project. If the team uses a custom `SUPABASE_WORKSPACE_ID`, add the same value here. The Supabase schema needs to be applied only once to that project. Use the included [SQL schema](supabase/schema.sql) for a new project. Keep the actual key out of Git.

## Edit the classifier

Edit the files in `data/categories/` for labeled category examples and `data/urgency.json` for time-sensitive examples. Restart Flask after editing either file. The first semantic analysis may download model files to the local cache. Tickets are saved before semantic inference starts.

## Weighted priority scoring

CourseDesk calculates `0.35U + 0.30S + 0.20I + 0.10N + 0.05F` for urgency, severity, academic importance, negative sentiment, and frequency. Scores of at least 0.70 are High, scores from 0.40 up to 0.70 are Medium, and lower scores are Low. Greetings and non-academic messages receive zero.

Edit `data/scoring.json` to adjust category profiles and the sentiment lexicon. Severity and academic importance start from category profiles and can increase when a message contains a blocker or an important academic requirement. Sentiment averages matched lexicon weights and handles common negation cues. Frequency counts distinct student identities with compatible, unresolved reports in the same course, including the current student. The semantic path uses a cosine similarity threshold of 0.85, and the fallback uses normalized exact text matches. The demo student is a shared identity, so repeated tickets from that identity do not increase the distinct-student count.

The ticket stores the calculated score and factor values for analysis. The inbox shows the label and explanation. New submissions and student replies are scored automatically. Existing tickets retain their saved analysis until a new student reply triggers reanalysis.

## Dataset files and evaluation

- `data/categories/` contains separate reference examples for Concerns, Access Issues, Inquiries, Excuses and Unrelated. Each file groups detailed labels that appear under its inbox tab.
- `data/urgency.json` contains time-pressure examples. `data/scoring.json` contains the weighted priority configuration.
- `data/title_patterns.json` controls the title patterns and safe fallback titles. The code extracts supported subjects from the message.
- `data/evaluation.json` contains starter evaluation cases. Replace or expand them with de-identified messages labeled independently by your team. Keep paraphrases of the same case together, and keep evaluation messages separate from reference examples.

From this folder, run `..venvScriptspython.exe -m scripts.evaluate --mode rules` or change `rules` to `semantic`. The evaluation reports category, urgency, and priority metrics and prints titles for human review. The included cases check the pipeline; they are too few to establish accuracy.

All Concerns and Urgency are views of the same tickets. Unread counts are saved separately for student and professor roles and clear up to the last displayed message. Delete from archive removes a ticket from that role's view after confirmation; admins and the other role can still access the conversation. Administrator delete confirmation permanently removes the ticket and its conversation and activity history from the workspace.
