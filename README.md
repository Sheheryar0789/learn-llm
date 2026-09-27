# Sensei (LearnLLM) — AI Study Assistant & Personal Tutor

<div align="center">
  <img src="frontend/public/app-icon-2x.png" width="96" height="96" alt="Sensei App Icon" style="border-radius: 20px;" />
  <br />
  <p><strong>A production-ready, full-stack academic study assistant powered by LangGraph, FastAPI, ChromaDB, and React.</strong></p>
  <p>Transform textbooks, lecture slides, papers, and transcripts into exhaustive study guides, adaptive tutoring sessions, interactive flashcards, and practice quizzes.</p>
</div>

---

## 🌟 Overview

**Sensei** is an end-to-end AI study assistant designed for students, researchers, and lifelong learners. Instead of generic conversational chat, Sensei focuses on **strict academic grounding**, **multi-document synthesis**, and **pedagogical retention**.

Upload one or more PDFs, PowerPoint slide decks (`.pptx`), Word documents (`.docx`), plain text files, or YouTube video URLs. Sensei automatically extracts and indexes the content, generates master study notes, creates interactive flashcard decks and practice tests, and provides an adaptive tutor agent with page-level citations and configurable teaching personalities.

---

## ✨ Key Features

### 📚 Multi-Format Document Ingestion
- **Formats Supported**: PDF (`PyMuPDF`), PowerPoint presentations (`python-pptx`), Word documents (`python-docx`), TXT, Markdown, CSV, and YouTube video transcripts (`youtube-transcript-api`).
- **Token-Aware Chunking**: Uses `RecursiveCharacterTextSplitter` matched to embedding context limits with metadata preservation (source file, slide number, page number, user ID).
- **Local Embeddings**: Runs `sentence-transformers/all-MiniLM-L6-v2` locally on CPU via HuggingFace for zero external embedding costs and complete privacy.
- **Deterministic Chroma Vector Store**: Deduplicates chunks by hash and scopes every query strictly to the authenticated user and session documents.

### 🤖 Grounded Adaptive Tutor Agent
- **LangGraph State Machine**: Two-node architecture (`retrieve` → `generate`) with conversation state management via `MemorySaver`.
- **Direct, High-Yield Answers First**: Responds with grounded explanations immediately, avoiding conversational preamble or fluff.
- **Configurable AI Personas**:
  - **Direct**: Punchy, factual, and focused on key facts.
  - **Teacher**: Explains complex concepts with real-world analogies, mechanisms, and structured breakdowns.
  - **Socratic**: Guides students through analytical hints and targeted follow-up questions.
- **Grounding Scope & Web-Augmented Search**:
  - **Strict Document Only**: Answers derived exclusively from uploaded material with explicit notice if information is not covered.
  - **Hybrid / Web-Augmented**: Seamlessly triggers external search (DuckDuckGo Lite & Wikipedia fallback) when context is missing, while prioritizing the primary text.
- **Clean Academic Citations**: Displays source document names and page numbers (e.g., `[ch2.pptx, p. 4]`), strictly omitting noisy external hyperlinks.
- **Complete Output Guarantee**: High token limits (`max_tokens=4096`) ensure long, comprehensive explanations and notes never abruptly stop mid-sentence.

### 📝 Map-Reduce Master Summarizer
- **Two-Phase Synthesis**: Batches chunks in parallel (`ThreadPoolExecutor`) during the *Map* phase, then synthesizes an exhaustive, cohesive master study guide during the *Reduce* phase.
- **Summary Styles**:
  - **Detailed**: Executive overview, analytical breakdown by concept, technical formulas, and key terminology.
  - **Concise**: High-yield exam cheat sheet with bulleted takeaways and core definitions.
- **Initial Q&A Overview**: When starting a study session, the entire study summary is displayed first before questions begin.

### 🗂️ Interactive AI Flashcards & Practice Quizzes
- **Structured Flashcards**: Pydantic schema validation generates clean Question & Answer flashcard decks (presets for 10, 15, or 20 cards) with 3D flip card UI and review progress tracking.
- **Practice Assessment Maker**: Generates multi-question multiple-choice quizzes with adjustable difficulty (Easy, Medium, Hard) and question counts (10, 15, 20), featuring instant scoring, explanations, and celebratory particle animations.

### 📁 Session & Folder Organization System
- **Folder Management**: Organize study sessions into custom folders (or the default folder).
- **Session Operations**: Seamlessly create, rename, delete, and transfer sessions across folders.
- **Cascade Deletion**: Safely purges sessions and vectors when a parent folder or document is deleted.
- **Smart Truncation**: Automatically applies `truncateMiddle` to long document titles (e.g., `Organic_Chemi...Final.pdf`) to keep the interface pristine.

### 🔐 Security & Dual-Storage Architecture
- **Supabase Cloud Persistence**: Built-in support for Supabase Auth (Email + Google OAuth), Postgres tables, and Document Storage.
- **Zero-Config Local DataStore Fallback**: Features an atomic, local JSON data store (`backend/data_store.py`) enabling 100% offline functionality without external database credentials.
- **Multi-Tenant Data Isolation**: Strict user ID checks on all vector queries, document chunks, folders, chat sessions, and metrics.
- **Authentication Guardrails**: Comprehensive email regex validation and 5-attribute password complexity enforcement (uppercase, lowercase, number, special character, 8+ characters).

### 🎨 Reading Ergonomics & Modern Interface
- **Theme Modes**: Light, System, and Dark mode using pure inverse neutral color palettes.
- **Responsive Typography**: Font size toggles (Small, Medium, Large) paired with Google Fonts (Outfit, Inter, and serif reading fonts).
- **Profile Customization**: Custom display names and avatar image uploads (strictly omitting raw email text from profile views).
- **High-Resolution Branding**: Includes official Sensei app icons (`@1x`, `@2x`), SVG icons, and browser favicons.

---

## 🏛️ System Architecture

```
                                  USER INTERFACE
             ┌─────────────────────────────────────────────────────────┐
             │       React 19 + Vite + Tailwind CSS / Vanilla CSS      │
             │   (Dashboard, Sessions, Workspace, Flashcards, Quiz)    │
             └────────────────────────────┬────────────────────────────┘
                                          │ HTTP / REST
                                          ▼
                                   FASTAPI BACKEND
             ┌─────────────────────────────────────────────────────────┐
             │  • Auth & User Isolation      • Sessions & Folders API  │
             │  • Document Ingestion         • Flashcards & Quiz Engine│
             │  • Map-Reduce Summarizer      • Web Search Fallback     │
             └──────┬─────────────────────┬─────────────────────┬──────┘
                    │                     │                     │
                    ▼                     ▼                     ▼
             LANGGRAPH RAG          DATA PERSISTENCE      VECTOR STORE
        ┌──────────────────────┐  ┌──────────────────┐  ┌─────────────┐
        │  [Retrieve Node]     │  │  Supabase Cloud  │  │  ChromaDB   │
        │         │            │  │        OR        │  │ (MiniLM-L6) │
        │         ▼            │  │ Local DataStore  │  │ User Scoped │
        │  [Generate Node]     │  │  (store.json)    │  └─────────────┘
        │   (Gemini / Qwen)    │  └──────────────────┘
        └──────────────────────┘
```

---

## 📁 Repository Structure

```
learnLLM/
├── backend/
│   ├── app.py                # FastAPI REST API endpoints & server logic
│   ├── orchestrator.py       # LangGraph RAG graph & session orchestration
│   ├── tutor.py              # Sensei tutor agent (prompts, grounding, personas)
│   ├── summarizer.py         # Map-reduce parallel document summarizer
│   ├── flashcard_maker.py    # Structured-output flashcard generator
│   ├── retriever.py          # Chroma MMR retriever with metadata filtering
│   ├── ingestor.py           # Multi-format document parser (PDF, PPTX, DOCX, TXT)
│   ├── shared_resource.py    # Shared tokenizer, splitter, and embedding model
│   ├── llm_factory.py        # LLM factory with automatic model fallback
│   ├── web_search.py         # DuckDuckGo Lite & Wikipedia fallback search
│   ├── db.py                 # Unified database abstraction
│   ├── data_store.py         # Local JSON datastore with user isolation
│   └── supabase_client.py    # Supabase authentication, database & storage client
├── frontend/
│   ├── public/               # Favicons, web manifest, and app icons (@1x, @2x)
│   ├── src/
│   │   ├── components/
│   │   │   ├── UnifiedWorkspace.jsx # Single-session workspace (Summary, Chat, Quiz, Cards)
│   │   │   ├── SummaryView.jsx      # Reading-friendly study guide viewer
│   │   │   ├── QuizTab.jsx          # Interactive multiple-choice assessment
│   │   │   ├── FlashcardsTab.jsx    # 3D interactive flip-card study deck
│   │   │   ├── SessionsView.jsx     # Folder & session explorer
│   │   │   ├── DashboardView.jsx    # Study metrics and activity overview
│   │   │   ├── SettingsView.jsx     # Theme, AI mode, typography, and profile settings
│   │   │   ├── Sidebar.jsx          # Left-rail navigation with brand header
│   │   │   ├── AuthView.jsx         # Full-screen landing & authentication view
│   │   │   └── AuthModal.jsx        # Quick sign-in modal
│   │   ├── utils/
│   │   │   ├── supabase.js          # Supabase JS SDK client
│   │   │   └── formatters.js        # Text truncation & date helpers
│   │   ├── App.jsx                  # Main application state & routing controller
│   │   └── index.css                # Custom theme variables and typography
│   ├── package.json
│   └── vite.config.js
├── docs/
│   ├── rag_evaluation_matrix.md     # RAG benchmarking metrics and evaluation report
│   └── rag_evaluation_matrix.docx   # Word document version of evaluation matrix
├── scripts/
│   └── evaluate_rag.py       # Automated RAG benchmarking evaluation script
├── supabase/
│   └── schema.sql            # Postgres database tables, policies, and storage setup
├── main.py                   # Legacy Streamlit prototype interface
├── requirements.txt          # Python dependencies
└── README.md                 # Project documentation
```

---

## 🚀 Getting Started

### Prerequisites
- **Python**: Version 3.10, 3.11, or 3.12
- **Node.js**: Version 18.x or higher (with `npm`)
- **OpenRouter API Key** (or Gemini / OpenAI key)

### 1. Clone the Repository
```bash
git clone https://github.com/Sheheryar0789/learn-llm.git
cd learn-llm
```

### 2. Backend Setup
```bash
# Create and activate a Python virtual environment
python -m venv .venv

# Windows
.venv\Scripts\activate
# macOS/Linux
source .venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

### 3. Environment Configuration
Create a `.env` file in the project root:
```env
# Primary LLM API (OpenRouter)
OPENROUTER_API_KEY=your_openrouter_api_key_here

# Optional: Supabase Cloud Configuration (falls back to local data store if omitted)
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your_supabase_anon_key_here
```

### 4. Frontend Setup
```bash
cd frontend
npm install
cd ..
```

---

## 🏃 Running the Application

### Option A: Run Full-Stack Sensei (FastAPI + React) — Recommended

Start the **FastAPI Backend**:
```bash
# From project root with .venv activated
uvicorn backend.app:app --host 127.0.0.1 --port 8000 --reload
```

In a separate terminal, start the **React Frontend**:
```bash
cd frontend
npm run dev
```

Open your browser and navigate to:
👉 **`http://localhost:5173`**

### Option B: Run Legacy Streamlit Prototype
```bash
streamlit run main.py
```

---

## 📊 RAG Benchmarking & Evaluation

Sensei includes a dedicated RAG evaluation suite located in [`scripts/evaluate_rag.py`](file:///d:/Dev/learnLLM/scripts/evaluate_rag.py).

The matrix evaluates retrieval fidelity across:
- **Chunking Sizes & Overlaps**: 250 tokens / 30 overlap vs 500 tokens / 50 overlap.
- **Retrieval Top-K & Methods**: MMR vs Similarity across 3, 5, and 7 context chunks.
- **RAG Metrics**: Context Precision, Context Recall, Answer Faithfulness, and Answer Relevance.

The complete evaluation report is available in both Markdown ([`docs/rag_evaluation_matrix.md`](file:///d:/Dev/learnLLM/docs/rag_evaluation_matrix.md)) and Word format ([`docs/rag_evaluation_matrix.docx`](file:///d:/Dev/learnLLM/docs/rag_evaluation_matrix.docx)).

---

## 🔌 Core API Endpoints

| Endpoint | Method | Description |
|---|---|---|
| `/api/health` | `GET` | Health check & model connection status |
| `/api/auth/signup` | `POST` | Register with email validation & password strength rules |
| `/api/auth/login` | `POST` | Authenticate user with token generation |
| `/api/upload` | `POST` | Upload and ingest multi-format documents into a session |
| `/api/chat` | `POST` | Query tutor agent with personality & search scope |
| `/api/chat/history` | `GET` | Retrieve session conversation history |
| `/api/flashcards/generate` | `POST` | Generate structured Q&A flashcards |
| `/api/quiz/generate` | `POST` | Generate multiple-choice assessment test |
| `/api/sessions` | `GET`, `POST` | List and create study sessions |
| `/api/sessions/{id}` | `GET`, `PUT`, `DELETE` | Retrieve, move/rename, or delete a session |
| `/api/folders` | `GET`, `POST` | List and create document folders |
| `/api/folders/{id}` | `DELETE` | Cascade delete folder and contained sessions |
| `/api/metrics` | `GET` | Retrieve study metrics (cards reviewed, quizzes taken) |

---

## 🛡️ License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.