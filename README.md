# Recall — Cloud-ready student learning platform

Recall is a React + Vite learning platform with individual student accounts, private cloud storage, cloud-synced study data and streaming Gemini AI responses. The existing dashboard, study planner, library, themes, quizzes, flashcards, AI modes and progress tools are retained.

## Hosting architecture (free tiers)

- **Cloudflare Pages:** hosts the built React application.
- **Cloudflare Pages Functions:** `/api/ai` streams Gemini responses and `/api/health` reports AI configuration. The Gemini key stays on the server.
- **Supabase Auth:** email/password student accounts.
- **Supabase Postgres:** one private workspace record per student, protected by Row Level Security.
- **Supabase Storage:** private `student-files` bucket for uploaded notes. Storage policies limit each student to their own folder.

## 1. Create and configure Supabase

1. Create a project at https://supabase.com/dashboard.
2. Open **Project Settings → API** and copy the Project URL and publishable/anon key.
3. Open **SQL Editor**, paste and run `supabase/migrations/0001_recall_cloud.sql`.
4. In **Authentication → URL Configuration**, set the Site URL to your Cloudflare Pages URL (for example `https://recall-study.pages.dev`). Add that URL to Redirect URLs. Add your custom domain later if you register one.
5. For initial testing, email confirmation can remain enabled. New students must confirm their email before signing in if that setting is enabled.

## 2. Local development

Requirements: Node.js 20 or newer.

```bash
npm.cmd install
copy .env.example .env
```

Fill `.env` with your Supabase URL, Supabase publishable/anon key and Gemini API key. Then run:

```bash
npm.cmd run dev
```

Open the Vite URL shown in the terminal. The local Express API is retained for local AI development; the browser handles streaming responses when deployed to Cloudflare Pages Functions.

## 3. Deploy to Cloudflare Pages

1. Push this project to a GitHub repository.
2. In Cloudflare Dashboard, open **Workers & Pages → Create → Pages → Connect to Git** and select the repository.
3. Set build command to `npm run build` and build output directory to `dist`.
4. In **Pages → Settings → Environment variables**, add:
   - `VITE_SUPABASE_URL` = your Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` = your Supabase publishable/anon key
   - `SUPABASE_URL` = your Supabase Project URL
   - `SUPABASE_ANON_KEY` = your Supabase publishable/anon key (used by the Worker to verify student sessions)
   - `GEMINI_MODEL` = `gemini-2.5-flash`
5. Add the Gemini key as a **secret**, not a normal variable. With Wrangler:

   ```bash
   npx wrangler pages secret put GEMINI_API_KEY --project-name recall-study
   ```

6. Redeploy after setting environment variables. Test registration, email confirmation, sign-in, file upload, refresh/persistence and AI streaming.

## 4. What is saved

The signed-in student's workspace record syncs decks (including saved flashcards and extracted study text), planner tasks, progress counters, profile name and theme to Supabase. Uploaded source files are stored in the private `student-files` bucket under the student's auth ID. The SQL policies prevent a student from listing, reading, changing or deleting another student's objects.

## 5. Important free-tier limits

Free tiers are suitable for an early pilot, not an unlimited production promise. Cloudflare Workers Free currently allows 100,000 Worker requests per day; static Pages assets are served separately. Supabase Free currently includes 500 MB database, 1 GB file storage, 50,000 monthly active users and 5 GB egress. Supabase Free projects can pause after a week of low activity. Uploaded files are capped at 50 MB by this project's bucket policy; the previous local upload limit was smaller. Gemini model availability and free quotas depend on Google's current model/region limits.

Sources: [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/), [Supabase pricing](https://supabase.com/pricing), [Supabase free-project pausing](https://supabase.com/docs/guides/platform/free-project-pausing).

## Security notes

- Never put `GEMINI_API_KEY` in a `VITE_` variable or frontend code.
- Use the Supabase publishable/anon key in the browser only with the supplied Row Level Security policies enabled.
- Never expose the Supabase service-role key in the browser or Cloudflare Pages variables accessible to client code.
- Configure Supabase email/redirect settings before inviting students.
- Free plans have quotas, no production SLA, and may pause or throttle. Monitor usage before sharing widely.
