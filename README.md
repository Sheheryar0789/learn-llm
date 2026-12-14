# Sensei

Sensei turns study documents into readable summaries, notes, flashcards, quizzes, and a document-grounded AI tutor. It uses a React/Vite frontend, FastAPI backend, and Supabase for authentication, storage, and durable workspace data.

**Live app:** [sensei-five-kappa.vercel.app](https://sensei-five-kappa.vercel.app)

## Run locally

Requirements: Python 3.10+, Node.js, and Supabase and LLM credentials.

1. Install Python packages: `pip install -r requirements.txt`
2. Install frontend packages: `cd frontend && npm install`
3. Add Supabase and LLM keys to a root `.env` (see `.env.example`). For custom frontend Supabase settings, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Start the backend with `uvicorn backend.app:app --reload --port 8000`.
5. In another terminal, run `cd frontend && npm run dev`, then open [localhost:5173](http://localhost:5173).

For Supabase, run `supabase/schema.sql`, `supabase/ensure_documents_bucket.sql`, and `supabase/persist_app_state.sql` in the Supabase SQL Editor.

## Deploy

The project is configured for Vercel with `vercel.json`. Set the backend and frontend environment variables in the Vercel project, then deploy with `npx vercel --prod`.

## License

MIT. See [LICENSE](LICENSE).
