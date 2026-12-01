# CourseDesk LMS

CourseDesk is a Next.js prototype for classroom support. Use the Demo view menu to switch between Student, Professor, and Administrator without signing in. All seeded records are fictional.

## Run locally

```sh
npm ci
npm run dev
```

Open http://localhost:3000. In browser mode, the three views share tickets saved in this browser. To demo the workflow, open a course, submit a titled concern from the bottom-right chat, switch to Professor to reply, and switch to Administrator to assign the ticket. Return to Student to check the unread reply and archive or restore the ticket.

## Connect Supabase

1. Run the SQL in `supabase/schema.sql` in the SQL Editor of a Supabase project.
2. Copy `.env.example` to `.env.local` and set `SUPABASE_URL` and `SUPABASE_SECRET_KEY`. Keep the secret on the Next.js server.
3. Restart the Next.js server. It creates an isolated demo workspace per browser using an HTTP-only cookie. The role switcher is unrestricted within that workspace. Use fictional data only.
4. For a hosted Supabase-backed demo, deploy the full Next.js server with those same environment variables and use HTTPS.

New student concerns and student replies are analyzed in the browser with a multilingual sentence-embedding model (`Xenova/paraphrase-multilingual-MiniLM-L12-v2`). The app embeds each message and compares it with example intents using cosine similarity to classify access, grade, schedule, coursework, clarification, general concern, greeting, unrelated, or other messages. Priority uses deadline cues and semantic urgency matching. The model is downloaded and cached by the browser on first analysis; message text is not sent to the model provider. In Supabase mode, the existing workspace API still receives and stores the ticket as before. Older saved analyses remain compatible and use the rules-based migration fallback until a student adds a new message.

This is pretrained semantic classification with hand-curated examples, not a model fine-tuned on CourseDesk data. Validate and expand the examples against representative English and Taglish messages before using the scores for real-world decisions. Recurring issues use course and category, with reports from at least two different students. The app does not subscribe to live Supabase updates.

## Verify and export

```sh
npm test
npm run build
npm run build:site
```

The last command produces a static browser-storage demo under `out/`. Supabase-backed mode requires the full Next.js server.
