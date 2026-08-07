# Learning Tutor — RAG + LangGraph Study Assistant

A personal learning assistant built to practice **LangChain** and **RAG** (Retrieval-Augmented Generation). Upload one or more PDFs (with YouTube transcript support in progress), and get auto-generated study notes, on-demand flashcards, and a tutor agent that answers questions grounded strictly in your study material — citing sources and pages, and refusing to hallucinate answers the material doesn't contain.

## Features

- **Document ingestion** — PDF parsing via `PyMuPDFLoader`, with token-aware chunking matched to the embedding model's context limit
- **Local embeddings** — `sentence-transformers/all-MiniLM-L6-v2` via HuggingFace, run on CPU, no external embedding API required
- **Persistent vector store** — Chroma, with deterministic chunk IDs to avoid duplicate re-ingestion, and a per-document check so re-selecting an already-ingested PDF skips re-processing entirely
- **Multi-document sessions** — upload or select several PDFs at once and query across all of them in a single session, using Chroma's `$in` metadata filter
- **Metadata-scoped retrieval** — every chunk tagged with its source document, so retrieval, summarization, and flashcard generation can all be scoped per-document even when multiple PDFs share one vector store
- **MMR search** — Maximal Marginal Relevance retrieval to reduce redundant, near-duplicate context chunks
- **Multi-session support** — start a new session with new documents (`/new` command), or reconnect to previously ingested documents without re-processing them
- **LangGraph-based tutor agent** — a two-node graph (`retrieve` → `generate`) with conversation memory via `MemorySaver`, keyed by a per-session `thread_id`
- **Streaming responses** — token-by-token output in the Streamlit chat UI via `app.stream(..., stream_mode="messages")`
- **Summarizer agent** — map-reduce style summarization producing structured, learning-focused study notes per document, generated automatically when a session starts
- **Flashcard agent** — structured Q&A flashcards (Pydantic schema + `with_structured_output`) generated on-demand per document, built from that document's summary rather than reprocessing raw chunks
- **Tabbed Streamlit frontend** — separate tabs for Summary, Ask the Tutor, and Flashcards; supports uploading multiple PDFs or selecting from previously ingested ones

## Architecture

```
Upload or select PDF(s)
        │
   Ingestor  →  chunks + metadata (source_file) → Chroma vector store
        │
   Retriever  (MMR search, filtered by source_file via $in for multi-doc)
        │
   Orchestrator
        │
   ┌────┴─────────────┬──────────────────┐
   │                   │                  │
LangGraph (chat)   Summarizer         FlashcardMaker
retrieve → generate  (map-reduce,     (structured output,
   │                  per document)    built from summary)
Tutor (LLM + prompt)      │                  │
   │                      │                  │
   └──────────┬───────────┴──────────────────┘
              │
   Streamlit tabs: Summary | Ask the Tutor | Flashcards
```

Chat is the only capability wired into the LangGraph state machine — it's the only one that needs multi-turn memory. Summarization and flashcard generation are one-shot requests, called directly as `Orchestrator` methods, bypassing the graph entirely.

## Project structure

```
learnLLM/
├── main.py                   # Streamlit frontend (tabs, upload/select, chat, flashcards)
├── docs/                     # Uploaded source documents
├── chroma_db/                # Persisted vector store
└── backend/
    ├── __init__.py
    ├── shared_resource.py    # Shared tokenizer, splitter, embedding model (loaded once)
    ├── ingestor.py            # Loading, chunking, embedding, storing documents
    ├── retriever.py           # Per-document(s) retriever with MMR + metadata filtering
    ├── tutor.py                # LLM + prompt template + context formatting
    ├── summarizer.py           # Map-reduce summarizer producing study notes
    ├── flashcard_maker.py      # Pydantic schema + structured-output flashcard generator
    └── orchestrator.py         # LangGraph wiring (chat) + direct methods (summarize, flashcards)
```

## Tech stack

| Layer | Tool |
|---|---|
| Orchestration | LangGraph |
| LLM | via OpenRouter (`langchain-openrouter`) |
| Embeddings | HuggingFace `all-MiniLM-L6-v2` |
| Vector store | Chroma |
| Document loading | `PyMuPDFLoader`, `youtube-transcript-api` |
| Structured output | Pydantic + `with_structured_output` |
| Frontend | Streamlit |

## Setup

```bash
pip install langchain langgraph langchain-community langchain-huggingface \
            langchain-chroma langchain-openrouter transformers \
            youtube-transcript-api streamlit pymupdf pydantic
```

Set your OpenRouter API key as an environment variable (or however `ChatOpenRouter` expects it in your setup).

## Running

```bash
streamlit run main.py
```

Then, in the browser:
1. Choose **Upload a new PDF** (one or more files) or **Use an existing document** (multi-select across previously ingested PDFs)
2. Documents are summarized automatically on session start — view notes in the **Summary** tab
3. Ask questions in the **Ask the Tutor** tab — answers stream in, grounded in retrieved context across all selected documents, with source/page citations
4. Generate flashcards per document on-demand in the **Flashcards** tab
5. Type `/new` in the chat at any time to end the session and start over with different documents

## Known limitations / in progress

- YouTube ingestion (`ingest_youtube`) is implemented in the ingestor but not yet wired into the Streamlit UI
- No graceful handling of provider rate limits yet (e.g. OpenRouter free-tier daily limits) — errors currently surface as raw tracebacks in some flows
- Retrieval always uses a fixed `k=5` MMR search regardless of how many documents are selected; no per-document scaling yet
- No hybrid (vector + keyword/BM25) search yet
- No automated evaluation of answer faithfulness/groundedness
- Eager summarization at session start can be slow for multiple/large documents (sequential, not parallelized)

## Roadmap

- [ ] Wire YouTube ingestion into the frontend
- [ ] Catch and surface provider rate-limit errors as friendly messages (summarize, flashcards, and chat streaming)
- [ ] Scale retrieval `k` with the number of selected documents
- [ ] Add hybrid retrieval (`EnsembleRetriever`: BM25 + vector)
- [ ] Parallelize `summarize_all()` across documents
- [ ] Add a router/orchestrator node to dispatch between Tutor, Summarizer, and Flashcard agents automatically based on user intent
- [ ] Add basic RAG evaluation (e.g. RAGAS or a simple faithfulness check)