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

Edit `data/categories.json` for labeled category examples and `data/urgency.json` for time-sensitive examples. Restart Flask after editing either file. The first semantic analysis may download model files to the local cache. Tickets are saved before semantic inference starts.
