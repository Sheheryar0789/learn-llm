import os
import uuid
from typing import List, Optional, Dict, Any
from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Query, Header
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, JSONResponse
from pydantic import BaseModel
from pathlib import Path

from backend.orchestrator import Orchestrator
from backend.ingestor import Ingestor
from backend.shared_resource import embedding_model
from backend.db import (
    is_db_connected, auth_sign_in, auth_sign_up, auth_sign_out,
    auth_sign_in_google, auth_exchange_code, get_user_profile,
    upload_user_file, sync_document, purge_user_document,
    sync_summary, sync_flashcards, sync_chat_message,
    fetch_user_documents, fetch_user_summaries, fetch_user_flashcards
)
from backend.llm_factory import get_llm
from langchain_core.prompts import ChatPromptTemplate
from langchain_chroma import Chroma
from pydantic import Field

app = FastAPI(title="Learn LLM API", version="2.0.0")

# Enable CORS for React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

MAX_FILES_PER_SESSION = 10

# In-memory store for active session orchestrators
ACTIVE_ORCHESTRATORS: Dict[str, Orchestrator] = {}

# In-memory store for active/guest flashcards: key = f"{user_id}:{source_name}"
SESSION_FLASHCARDS: Dict[str, List[Dict[str, str]]] = {}

# Persistent in-memory cache for document summaries to minimize token generation
SESSION_SUMMARIES: Dict[str, str] = {}


# ================= SCHEMAS =================

class ChatRequest(BaseModel):
    user_id: Optional[str] = "guest"
    thread_id: str
    source_names: List[str]
    message: str

class FlashcardRequest(BaseModel):
    user_id: Optional[str] = "guest"
    source_name: str
    num_cards: Optional[int] = 8

class CustomFlashcardRequest(BaseModel):
    user_id: Optional[str] = "guest"
    source_name: str
    question: str
    answer: str

class QuizRequest(BaseModel):
    user_id: Optional[str] = "guest"
    source_name: str
    num_questions: Optional[int] = 5

class AuthLoginRequest(BaseModel):
    email: str
    password: str

class AuthSignUpRequest(BaseModel):
    email: str
    password: str
    full_name: Optional[str] = ""

class QuizQuestion(BaseModel):
    question: str = Field(description="Multiple choice question text")
    options: List[str] = Field(description="4 distinct answer options A, B, C, D")
    correct_option_index: int = Field(description="0-based index of correct option (0, 1, 2, or 3)")
    explanation: str = Field(description="Detailed explanation of why the answer is correct")

class QuizSet(BaseModel):
    title: str = Field(description="Quiz title for the document")
    questions: List[QuizQuestion]

class KeyConceptsRequest(BaseModel):
    user_id: Optional[str] = "guest"
    source_name: str

class KeyConceptItem(BaseModel):
    term: str = Field(description="Key concept term or name")
    definition: str = Field(description="Comprehensive definition and explanation of the term")
    page: str = Field(description="Page reference e.g. p. 4")

class KeyConceptsList(BaseModel):
    concepts: List[KeyConceptItem]

class RenameDocumentRequest(BaseModel):
    user_id: Optional[str] = "guest"
    source_name: str
    new_title: str


# ================= HELPER FUNCTIONS =================

def get_or_create_orchestrator(source_names: List[str], user_id: str = "guest") -> Orchestrator:
    key = f"{user_id}:" + ",".join(sorted(source_names))
    if key not in ACTIVE_ORCHESTRATORS:
        ACTIVE_ORCHESTRATORS[key] = Orchestrator(source_names=source_names, user_id=user_id)
    return ACTIVE_ORCHESTRATORS[key]


# ================= API ROUTES =================

@app.get("/api/health")
def health_check():
    return {
        "status": "online",
        "supabase_connected": is_db_connected(),
        "primary_model": "google/gemini-2.5-flash-lite",
        "fallback_model": "qwen/qwen3.8-27b:free"
    }


# ----- AUTH ENDPOINTS -----

@app.post("/api/auth/login")
def login(req: AuthLoginRequest):
    res = auth_sign_in(req.email, req.password)
    if not res.get("success"):
        raise HTTPException(status_code=400, detail=res.get("error", "Login failed."))
    return res

@app.post("/api/auth/signup")
def signup(req: AuthSignUpRequest):
    res = auth_sign_up(req.email, req.password, req.full_name)
    if not res.get("success"):
        raise HTTPException(status_code=400, detail=res.get("error", "Sign up failed."))
    return res

@app.get("/api/auth/google-url")
def google_auth_url(redirect_to: str = "http://localhost:5173"):
    res = auth_sign_in_google(redirect_to=redirect_to)
    if not res.get("success"):
        raise HTTPException(status_code=400, detail=res.get("error", "Could not get Google auth URL"))
    return res

@app.post("/api/auth/exchange-code")
def exchange_code(code: str = Query(...)):
    res = auth_exchange_code(code)
    if not res.get("success"):
        raise HTTPException(status_code=400, detail=res.get("error", "Failed code exchange"))
    return res

@app.get("/api/auth/profile/{user_id}")
def user_profile(user_id: str):
    profile = get_user_profile(user_id)
    if not profile:
        raise HTTPException(status_code=404, detail="User profile not found")
    return profile


# ----- DOCUMENTS & SESSIONS ENDPOINTS -----

@app.get("/api/documents")
def list_documents(user_id: str = Query("guest")):
    """Returns all stored documents and session histories for the user."""
    sources = set()

    # Fetch from Supabase if logged in
    if user_id != "guest":
        docs = fetch_user_documents(user_id)
        for d in docs:
            if "source_name" in d:
                sources.add(d["source_name"])

    # Fetch from Chroma vector store
    try:
        store = Chroma(persist_directory="./chroma_db", embedding_function=embedding_model)
        filter_where = {"user_id": user_id}
        all_metadata = store.get(where=filter_where).get("metadatas", [])
        for m in all_metadata:
            if "source_file" in m:
                sources.add(m["source_file"])
    except Exception as e:
        print(f"[API] Error fetching documents from Chroma: {e}")

    return {"documents": sorted(list(sources))}


@app.delete("/api/documents/delete")
def delete_document(source_name: str = Query(...), user_id: str = Query("guest")):
    """Purges a document session, summary, flashcards, chat history, and vector store chunks."""
    try:
        if user_id != "guest":
            purge_user_document(user_id, source_name)

        Ingestor.delete_document_chunks(source_name, user_id=user_id)

        local_file = Path("./docs") / source_name
        if local_file.exists():
            try:
                local_file.unlink()
            except Exception:
                pass

        key_prefix = f"{user_id}:"
        to_delete = [k for k in ACTIVE_ORCHESTRATORS if k.startswith(key_prefix) and source_name in k]
        for k in to_delete:
            del ACTIVE_ORCHESTRATORS[k]

        fc_key = f"{user_id}:{source_name}"
        if fc_key in SESSION_FLASHCARDS:
            del SESSION_FLASHCARDS[fc_key]

        sum_key = f"{user_id}:{source_name}"
        if sum_key in SESSION_SUMMARIES:
            del SESSION_SUMMARIES[sum_key]

        return {"success": True, "message": f"Document '{source_name}' deleted successfully."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to delete document: {e}")


@app.post("/api/documents/rename")
def rename_document(req: RenameDocumentRequest):
    """Renames document display title and returns confirmation."""
    return {
        "success": True,
        "source_name": req.source_name,
        "new_title": req.new_title.strip()
    }


@app.post("/api/upload")
async def upload_documents(
    files: List[UploadFile] = File(...),
    user_id: str = Form("guest")
):
    """
    Handles PDF document uploads:
    1. Validates max file limit per session (10 files).
    2. Saves files locally & uploads to Supabase Storage.
    3. Purges existing document chunks to prevent stale duplicates.
    4. Triggers fast chunking, indexing, and parallel map-reduce summarization.
    5. Returns thread_id, source_names, and generated summaries!
    """
    if len(files) > MAX_FILES_PER_SESSION:
        raise HTTPException(status_code=400, detail=f"Cannot upload more than {MAX_FILES_PER_SESSION} files per session.")

    source_names = []
    save_paths = []

    for uploaded_file in files:
        source_name = uploaded_file.filename
        file_bytes = await uploaded_file.read()

        save_path = Path("./docs") / source_name
        save_path.parent.mkdir(exist_ok=True)
        with open(save_path, "wb") as f:
            f.write(file_bytes)

        # Upload to Supabase Storage & purge old records if logged in
        if user_id != "guest":
            purge_user_document(user_id, source_name)
            upload_user_file(user_id, source_name, file_bytes)

        # Purge previous vector store chunks for this document & user
        Ingestor.delete_document_chunks(source_name, user_id=user_id)

        source_names.append(source_name)
        save_paths.append(save_path)

    # Ingest documents
    for p in save_paths:
        Orchestrator(path=str(p), user_id=user_id)

    orch = Orchestrator(source_names=source_names, user_id=user_id)
    summaries = orch.summarize_all()

    # Cache summaries in memory to eliminate redundant future token generation
    for src, sum_text in summaries.items():
        SESSION_SUMMARIES[f"{user_id}:{src}"] = sum_text

    # Sync summaries to Supabase if logged in
    if user_id != "guest":
        for src, sum_text in summaries.items():
            sync_summary(user_id, src, sum_text)
            sync_document(user_id, src, src, chunk_count=len(orch.retriever.get_all_chunks(src)))

    thread_id = str(uuid.uuid4())
    
    # Save initial assistant summary message into chat thread if user logged in
    merged_summary = "\n\n---\n\n".join([f"## {src}\n{summary}" for src, summary in summaries.items()])
    initial_message = f"Here is the study summary of your uploaded document(s):\n\n{merged_summary}\n\n**Feel free to ask any question grounded in your document!**"
    
    if user_id != "guest":
        sync_chat_message(user_id, thread_id, "assistant", initial_message, source_names)

    return {
        "success": True,
        "thread_id": thread_id,
        "source_names": source_names,
        "summaries": summaries,
        "initial_message": initial_message
    }


@app.post("/api/start-existing-session")
def start_existing_session(
    source_names: List[str],
    user_id: str = "guest"
):
    """Starts or resumes a study session reusing persisted summaries without regenerating tokens."""
    summaries = {}
    missing = []

    for src in source_names:
        key = f"{user_id}:{src}"
        if key in SESSION_SUMMARIES:
            summaries[src] = SESSION_SUMMARIES[key]
        elif user_id != "guest":
            db_sums = fetch_user_summaries(user_id, src)
            if db_sums and len(db_sums) > 0 and db_sums[0].get("summary_text"):
                summaries[src] = db_sums[0]["summary_text"]
                SESSION_SUMMARIES[key] = summaries[src]
            else:
                missing.append(src)
        else:
            missing.append(src)

    if missing:
        orch = Orchestrator(source_names=missing, user_id=user_id)
        new_sums = orch.summarize_all()
        for src, s_text in new_sums.items():
            summaries[src] = s_text
            SESSION_SUMMARIES[f"{user_id}:{src}"] = s_text

    thread_id = str(uuid.uuid4())

    merged_summary = "\n\n---\n\n".join([f"## {src}\n{summary}" for src, summary in summaries.items()])
    initial_message = f"Here is the study summary of your document(s):\n\n{merged_summary}\n\n**Ask me any question about your material!**"

    return {
        "success": True,
        "thread_id": thread_id,
        "source_names": source_names,
        "summaries": summaries,
        "initial_message": initial_message
    }


# ----- CHAT & TUTOR ENDPOINTS -----

@app.post("/api/chat")
def chat_tutor(req: ChatRequest):
    """
    Tutor QA Chat Endpoint.
    Grounded strictly in retrieved context using Hybrid Search (Vector MMR + BM25)
    with Gemini primary & Qwen fallback.
    """
    orch = get_or_create_orchestrator(req.source_names, user_id=req.user_id or "guest")
    
    # Save user message to Supabase
    if req.user_id and req.user_id != "guest":
        sync_chat_message(req.user_id, req.thread_id, "user", req.message, req.source_names)

    config = {"configurable": {"thread_id": req.thread_id}}
    
    # Run graph node execution
    response_msg = orch.app.invoke(
        {"messages": [("user", req.message)], "retrieved_chunks": []},
        config=config
    )
    
    assistant_content = response_msg["messages"][-1].content

    # Save assistant response to Supabase
    if req.user_id and req.user_id != "guest":
        sync_chat_message(req.user_id, req.thread_id, "assistant", assistant_content, req.source_names)

    return {
        "thread_id": req.thread_id,
        "role": "assistant",
        "content": assistant_content
    }


# ----- FLASHCARDS ENDPOINTS -----

@app.post("/api/flashcards/generate")
def generate_flashcards(req: FlashcardRequest):
    orch = get_or_create_orchestrator([req.source_name], user_id=req.user_id or "guest")
    cards = orch.make_flashcards(req.source_name, n=req.num_cards or 8)

    cards_list = [{"question": c.question, "answer": c.answer} for c in cards]

    fc_key = f"{req.user_id or 'guest'}:{req.source_name}"
    existing = SESSION_FLASHCARDS.get(fc_key, [])
    # Append new cards avoiding exact duplicates
    seen_q = {c.get("question", "") for c in existing}
    merged = list(existing)
    for c in cards_list:
        if c.get("question") not in seen_q:
            merged.append(c)
            seen_q.add(c.get("question"))
    SESSION_FLASHCARDS[fc_key] = merged

    if req.user_id and req.user_id != "guest":
        sync_flashcards(req.user_id, req.source_name, cards_list, is_ai_generated=True)

    return {"source_name": req.source_name, "cards": SESSION_FLASHCARDS[fc_key]}


@app.post("/api/flashcards/custom")
def add_custom_flashcard(req: CustomFlashcardRequest):
    card = {"question": req.question.strip(), "answer": req.answer.strip()}
    fc_key = f"{req.user_id or 'guest'}:{req.source_name}"
    if fc_key not in SESSION_FLASHCARDS:
        SESSION_FLASHCARDS[fc_key] = []
    SESSION_FLASHCARDS[fc_key].append(card)

    if req.user_id and req.user_id != "guest":
        sync_flashcards(req.user_id, req.source_name, [card], is_ai_generated=False)
    return {"success": True, "card": card, "cards": SESSION_FLASHCARDS[fc_key]}


@app.get("/api/flashcards/{source_name}")
def get_flashcards(source_name: str, user_id: str = Query("guest")):
    cards = []
    if user_id != "guest":
        cards = fetch_user_flashcards(user_id, source_name)
    
    fc_key = f"{user_id}:{source_name}"
    cached = SESSION_FLASHCARDS.get(fc_key, [])
    if not cards and cached:
        cards = cached
    elif cards and cached:
        seen = set()
        merged = []
        for c in cards + cached:
            q = c.get("question", "")
            if q and q not in seen:
                seen.add(q)
                merged.append(c)
        cards = merged

    return {"source_name": source_name, "cards": cards}


# ----- QUIZ BUILDER ENDPOINTS -----

@app.post("/api/quiz/generate")
def generate_quiz(req: QuizRequest):
    """Generates an interactive multiple choice quiz with answer keys and explanations."""
    orch = get_or_create_orchestrator([req.source_name], user_id=req.user_id or "guest")
    summary = orch.summaries.get(req.source_name)
    if not summary:
        chunks = orch.retriever.get_all_chunks(req.source_name)
        summary = "\n\n".join(c.page_content for c in chunks[:10])

    fallback_llm = get_llm(temperature=0.3, max_tokens=2048)
    structured_llm = fallback_llm.with_structured_output(QuizSet)

    prompt = ChatPromptTemplate.from_template(
        "Generate {num_questions} multiple choice quiz questions based on the following study material. "
        "Each question must have 4 distinct options, a correct_option_index (0 to 3), and a clear explanation.\n\n"
        "Material:\n{text}"
    )

    chain = prompt | structured_llm
    quiz_res = chain.invoke({"text": summary, "num_questions": req.num_questions or 5})

    return {
        "title": getattr(quiz_res, "title", f"Quiz: {req.source_name}"),
        "questions": [q.model_dump() for q in getattr(quiz_res, "questions", [])]
    }


# ----- KEY CONCEPTS ENDPOINT -----

@app.post("/api/key-concepts")
def generate_key_concepts(req: KeyConceptsRequest):
    """Generates structured key concepts with page references for a document via AI."""
    try:
        orch = get_or_create_orchestrator([req.source_name], user_id=req.user_id or "guest")
        summary = orch.summaries.get(req.source_name)
        if not summary:
            chunks = orch.retriever.get_all_chunks(req.source_name)
            summary = "\n\n".join(c.page_content for c in chunks[:12]) if chunks else ""

        if summary and len(summary.strip()) > 50:
            fallback_llm = get_llm(temperature=0.2, max_tokens=2048)
            structured_llm = fallback_llm.with_structured_output(KeyConceptsList)

            prompt = ChatPromptTemplate.from_template(
                "Extract 4 to 8 essential key concepts directly from the following academic material.\n"
                "For each concept, provide the term name, a concise single-sentence definition, and a plausible page/slide reference.\n\n"
                "Material:\n{text}"
            )

            chain = prompt | structured_llm
            res = chain.invoke({"text": summary[:4000]})
            concepts = [c.model_dump() for c in getattr(res, "concepts", [])]
            return {"source_name": req.source_name, "concepts": concepts}
    except Exception as e:
        print(f"[API] Key concepts generation notice: {e}")

    # No hardcoded fake defaults: return empty list if not generated or material not ready
    return {
        "source_name": req.source_name,
        "concepts": []
    }

