# Learning Tutor — RAG + LangGraph Study Assistant

A personal learning assistant built to practice **LangChain** and **RAG** (Retrieval-Augmented Generation). Upload a PDF (with YouTube transcript support in progress), and chat with a tutor agent that answers questions grounded strictly in your study material — citing sources and pages, and refusing to hallucinate answers the document doesn't contain.

## Features

- **Document ingestion** — PDF parsing via `PyMuPDFLoader`, with token-aware chunking matched to the embedding model's context limit
- **Local embeddings** — `sentence-transformers/all-MiniLM-L6-v2` via HuggingFace, run on CPU, no external embedding API required
- **Persistent vector store** — Chroma, with deterministic chunk IDs to avoid duplicate re-ingestion
- **Metadata-scoped retrieval** — every chunk tagged with its source document, so retrieval can be filtered per-document even when multiple PDFs share one vector store
- **MMR search** — Maximal Marginal Relevance retrieval to reduce redundant, near-duplicate context chunks
- **Multi-session support** — start a new session with a new document, or reconnect to a previously ingested document without re-processing it
- **LangGraph-based tutor agent** — a two-node graph (`retrieve` → `generate`) with conversation memory via `MemorySaver`, keyed by `thread_id`
- **Streaming responses** — token-by-token output in the Streamlit chat UI via `app.stream(..., stream_mode="messages")`
- **Streamlit frontend** — upload/select a document, then chat; supports a `/new` command to reset the session

## Architecture

```
Upload or select PDF
        │
   Ingestor  →  chunks + metadata → Chroma vector store
        │
   Retriever  (MMR search, filtered by source_file)
        │
   Orchestrator (LangGraph)
        │
   retrieve_node → generate_node
        │              │
   (vector search)   Tutor (LLM + prompt)
        │
   Streamlit chat UI (streamed)
```

## Project structure

```
learnLLM/
├── main.py                  # Streamlit frontend
├── docs/                    # Uploaded source documents
├── chroma_db/               # Persisted vector store
└── backend/
    ├── __init__.py
    ├── shared_resource.py    # Shared tokenizer, splitter, embedding model (loaded once)
    ├── ingestor.py           # Loading, chunking, embedding, storing documents
    ├── retriever.py          # Per-document retriever with MMR + metadata filtering
    ├── tutor.py              # LLM + prompt template + context formatting
    └── orchestrator.py       # LangGraph wiring: state, nodes, edges, memory
```

## Tech stack

| Layer | Tool |
|---|---|
| Orchestration | LangGraph |
| LLM | via OpenRouter (`langchain-openrouter`) |
| Embeddings | HuggingFace `all-MiniLM-L6-v2` |
| Vector store | Chroma |
| Document loading | `PyMuPDFLoader`, `youtube-transcript-api` |
| Frontend | Streamlit |

## Setup

```bash
pip install langchain langgraph langchain-community langchain-huggingface \
            langchain-chroma langchain-openrouter transformers \
            youtube-transcript-api streamlit pymupdf
```

Set your OpenRouter API key as an environment variable (or however `ChatOpenRouter` expects it in your setup).

## Running

```bash
streamlit run main.py
```

Then, in the browser:
1. Choose **Upload a new PDF** or **Use an existing document** (if one's already been ingested)
2. Ask questions about the material — answers stream in, grounded in retrieved context, with source/page citations
3. Type `/new` at any time to end the session and start over with a different document

## Known limitations / in progress

- YouTube ingestion (`ingest_youtube`) is implemented in the ingestor but not yet wired into the Streamlit UI
- No Summarizer or Quiz/Flashcard agent yet — the Tutor/QA agent is the only one currently built
- Retrieval always uses a fixed `k=5` MMR search; no hybrid (vector + keyword/BM25) search yet
- No automated evaluation of answer faithfulness/groundedness

## Roadmap

- [ ] Wire YouTube ingestion into the frontend
- [ ] Add a Summarizer agent (map-reduce structured notes)
- [ ] Add a Quiz/Flashcard agent (structured output via Pydantic schemas)
- [ ] Add hybrid retrieval (`EnsembleRetriever`: BM25 + vector)
- [ ] Add a router/orchestrator node to dispatch between Tutor, Summarizer, and Quiz agents
- [ ] Add basic RAG evaluation (e.g. RAGAS or a simple faithfulness check)
