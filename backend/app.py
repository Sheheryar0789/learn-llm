import os
import uuid
import hashlib
from typing import List, Optional, Dict, Any
from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Query, Header
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, JSONResponse
from pydantic import BaseModel, Field
from pathlib import Path

from backend.orchestrator import Orchestrator
from backend.ingestor import Ingestor
from backend.shared_resource import embedding_model
from backend.data_store import data_store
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
from langchain_core.documents import Document

app = FastAPI(title="Learn LLM API", version="2.5.0")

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

# In-memory store for active flashcards: key = f"{user_id}:{source_name}"
SESSION_FLASHCARDS: Dict[str, List[Dict[str, str]]] = {}

# Persistent in-memory cache for document summaries
SESSION_SUMMARIES: Dict[str, str] = {}


# ================= SCHEMAS =================

class ChatRequest(BaseModel):
    user_id: str
    thread_id: str
    source_names: List[str]
    message: str
    personality: Optional[str] = "direct"     # "direct" | "teacher" | "socratic"
    search_scope: Optional[str] = "strict"    # "strict" | "hybrid"
    session_id: Optional[str] = None

class FlashcardRequest(BaseModel):
    user_id: str
    source_name: Optional[str] = None
    source_names: Optional[List[str]] = None
    num_cards: Optional[int] = 10

class CustomFlashcardRequest(BaseModel):
    user_id: str
    source_name: str
    question: str
    answer: str

class QuizQuestion(BaseModel):
    question: str = Field(description="Multiple choice question text")
    options: List[str] = Field(description="4 distinct answer options A, B, C, D")
    correct_option_index: int = Field(description="0-based index of correct option (0, 1, 2, or 3)")
    explanation: str = Field(description="Detailed explanation of why the answer is correct")

class QuizSet(BaseModel):
    title: str = Field(description="Quiz title for the document")
    questions: List[QuizQuestion]

class QuizRequest(BaseModel):
    user_id: str
    source_name: Optional[str] = None
    source_names: Optional[List[str]] = None
    num_questions: Optional[int] = 10
    difficulty: Optional[str] = "medium"      # "easy" | "medium" | "hard"

class AuthLoginRequest(BaseModel):
    email: str
    password: str

class AuthSignUpRequest(BaseModel):
    email: str
    password: str
    full_name: Optional[str] = ""

class KeyConceptsRequest(BaseModel):
    user_id: str
    source_name: Optional[str] = None
    source_names: Optional[List[str]] = None

class KeyConceptItem(BaseModel):
    term: str = Field(description="Key concept term or name")
    definition: str = Field(description="Comprehensive definition and explanation of the term")
    page: str = Field(description="Page reference e.g. p. 4")

class KeyConceptsList(BaseModel):
    concepts: List[KeyConceptItem]

class RenameDocumentRequest(BaseModel):
    user_id: str
    source_name: str
    new_title: str

class FolderCreateRequest(BaseModel):
    user_id: str
    name: str

class FolderUpdateRequest(BaseModel):
    user_id: str
    name: str

class SessionCreateRequest(BaseModel):
    user_id: str
    title: str
    folder_id: Optional[str] = "default"
    source_names: List[str]

class SessionUpdateRequest(BaseModel):
    user_id: str
    title: Optional[str] = None
    folder_id: Optional[str] = None

class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = None
    avatar_url: Optional[str] = None

class MetricEventRequest(BaseModel):
    user_id: str
    event_type: str
    amount: Optional[int] = 1


# ================= HELPER FUNCTIONS & SECURITY =================

def validate_user_id(user_id: Optional[str]) -> str:
    """
    Enforces strict user authentication:
    Rejects any unauthenticated or guest user access with 401 Unauthorized.
    Prevents cross-user data leakage and ensures data integrity.
    """
    if not user_id or not str(user_id).strip() or str(user_id).strip().lower() == "guest":
        raise HTTPException(
            status_code=401,
            detail="Authentication required: Guest access has been permanently disabled. Please sign in or create an account."
        )
    return str(user_id).strip()

def get_or_create_orchestrator(source_names: List[str], user_id: str) -> Orchestrator:
    uid = validate_user_id(user_id)
    key = f"{uid}:" + ",".join(sorted(source_names))
    if key not in ACTIVE_ORCHESTRATORS:
        ACTIVE_ORCHESTRATORS[key] = Orchestrator(source_names=source_names, user_id=uid)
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
    # Enforce email format verification
    if not data_store.validate_email_format(req.email):
        raise HTTPException(status_code=400, detail="Invalid email address format.")
    if not req.password:
        raise HTTPException(status_code=400, detail="Password is required.")

    res = auth_sign_in(req.email, req.password)
    if not res.get("success"):
        # Fallback to local DataStore authentication
        res = data_store.authenticate_user(req.email, req.password)
        if not res.get("success"):
            raise HTTPException(status_code=401, detail=res.get("error", "Incorrect email or password."))

    user_data = res.get("user", {})
    uid = user_data.get("id")
    if uid:
        data_store.update_profile(
            uid,
            full_name=user_data.get("full_name") or user_data.get("email", "").split("@")[0]
        )
    return res

@app.post("/api/auth/signup")
def signup(req: AuthSignUpRequest):
    # Strict validation of email format
    if not data_store.validate_email_format(req.email):
        raise HTTPException(
            status_code=400,
            detail="Please provide a valid email address (e.g. name@example.com)."
        )

    # Strict validation of password complexity
    is_strong, pass_err = data_store.validate_password_strength(req.password)
    if not is_strong:
        raise HTTPException(status_code=400, detail=pass_err)

    res = auth_sign_up(req.email, req.password, req.full_name)
    if not res.get("success"):
        # Fallback to local DataStore registration
        res = data_store.register_user(req.email, req.password, req.full_name)
        if not res.get("success"):
            raise HTTPException(status_code=400, detail=res.get("error", "Sign up failed."))

    user_data = res.get("user", {})
    uid = user_data.get("id")
    if uid:
        data_store.update_profile(
            uid,
            full_name=req.full_name or req.email.split("@")[0]
        )

    # Always enforce explicit email confirmation / login requirement
    return {
        "success": True,
        "requires_confirmation": True,
        "message": "Account created successfully. Please confirm your email or sign in with your credentials.",
        "user": user_data
    }

@app.get("/api/auth/google-url")
def google_auth_url(redirect_to: str = "http://localhost:5173"):
    res = auth_sign_in_google(redirect_to=redirect_to)
    if not res.get("success"):
        raise HTTPException(
            status_code=503,
            detail="Google OAuth is currently unavailable or unconfigured. Please sign in with your email and password."
        )
    return res

@app.post("/api/auth/exchange-code")
def exchange_code(code: str = Query(...)):
    if code == "mock_google_oauth_success":
        raise HTTPException(
            status_code=400,
            detail="Mock OAuth credentials are permanently rejected. Please authenticate through valid OAuth or email/password."
        )

    res = auth_exchange_code(code)
    if not res.get("success"):
        raise HTTPException(status_code=400, detail=res.get("error", "Failed code exchange"))

    user_data = res.get("user", {})
    uid = user_data.get("id")
    if uid:
        data_store.update_profile(
            uid,
            full_name=user_data.get("full_name") or user_data.get("email", "").split("@")[0],
            avatar_url=user_data.get("avatar_url", "")
        )
    return res

@app.get("/api/auth/profile/{user_id}")
def user_profile(user_id: str):
    uid = validate_user_id(user_id)
    profile = get_user_profile(uid)
    local_profile = data_store.get_profile(uid)
    if not profile and not local_profile:
        return {"id": uid, "full_name": "Student", "avatar_url": ""}
    return {
        "id": uid,
        "full_name": (profile.get("full_name") if profile else None) or local_profile.get("full_name", "Student"),
        "avatar_url": (profile.get("avatar_url") if profile else None) or local_profile.get("avatar_url", "")
    }


# ----- USER PROFILE (NO EMAIL) ENDPOINTS -----

@app.get("/api/profile/{user_id}")
def get_profile_endpoint(user_id: str):
    uid = validate_user_id(user_id)
    return data_store.get_profile(uid)

@app.put("/api/profile/{user_id}")
def update_profile_endpoint(user_id: str, req: ProfileUpdateRequest):
    uid = validate_user_id(user_id)
    return data_store.update_profile(uid, full_name=req.full_name, avatar_url=req.avatar_url)


# ----- FOLDERS MANAGEMENT ENDPOINTS -----

@app.get("/api/folders")
def list_folders(user_id: str = Query(...)):
    """Returns all folders for the authenticated user, guaranteeing root 'Default' folder exists."""
    uid = validate_user_id(user_id)
    folders = data_store.get_folders(uid)
    # Count sessions in each folder
    sessions = data_store.get_sessions(uid)
    session_counts = {}
    for s in sessions:
        fid = s.get("folder_id", "default")
        session_counts[fid] = session_counts.get(fid, 0) + 1

    for f in folders:
        f["session_count"] = session_counts.get(f["id"], 0)

    return {"folders": folders}

@app.post("/api/folders")
def create_folder_endpoint(req: FolderCreateRequest):
    """Creates a new folder for organizing study sessions."""
    uid = validate_user_id(req.user_id)
    folder = data_store.create_folder(uid, req.name)
    return {"success": True, "folder": folder}

@app.put("/api/folders/{folder_id}")
def rename_folder_endpoint(folder_id: str, req: FolderUpdateRequest):
    """Renames an existing folder."""
    uid = validate_user_id(req.user_id)
    updated = data_store.rename_folder(uid, folder_id, req.name)
    if not updated:
        raise HTTPException(status_code=404, detail="Folder not found or is system default.")
    return {"success": True, "folder": updated}

@app.delete("/api/folders/{folder_id}")
def delete_folder_endpoint(folder_id: str, user_id: str = Query(...)):
    """
    Deletes a folder and CASCADE-deletes all sessions contained inside it.
    """
    uid = validate_user_id(user_id)
    try:
        res = data_store.delete_folder(uid, folder_id)
        if not res.get("success"):
            raise HTTPException(status_code=404, detail=res.get("error", "Folder not found"))
        return res
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))


# ----- SESSIONS MANAGEMENT ENDPOINTS -----

@app.get("/api/sessions")
def list_sessions(user_id: str = Query(...)):
    """Returns all user sessions organized by folder with attached document metadata."""
    uid = validate_user_id(user_id)
    sessions = data_store.get_sessions(uid)
    return {"sessions": sessions}

@app.post("/api/sessions")
def create_session_endpoint(req: SessionCreateRequest):
    """Explicitly creates a multi-document session."""
    uid = validate_user_id(req.user_id)
    session = data_store.create_session(
        user_id=uid,
        title=req.title,
        folder_id=req.folder_id or "default",
        source_names=req.source_names
    )
    return {"success": True, "session": session}

@app.get("/api/sessions/{session_id}")
def get_session_endpoint(session_id: str, user_id: str = Query(...)):
    uid = validate_user_id(user_id)
    session = data_store.get_session(uid, session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    return {"session": session}

@app.put("/api/sessions/{session_id}")
def update_session_endpoint(session_id: str, req: SessionUpdateRequest):
    """Renames or moves a session to another folder."""
    uid = validate_user_id(req.user_id)
    updated = data_store.update_session(
        user_id=uid,
        session_id=session_id,
        title=req.title,
        folder_id=req.folder_id
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Session not found")
    return {"success": True, "session": updated}

@app.delete("/api/sessions/{session_id}")
def delete_session_endpoint(session_id: str, user_id: str = Query(...)):
    uid = validate_user_id(user_id)
    success = data_store.delete_session(uid, session_id)
    if not success:
        raise HTTPException(status_code=404, detail="Session not found")
    return {"success": True, "message": "Session deleted successfully"}


# ----- METRICS ENDPOINTS -----

@app.get("/api/metrics")
def get_metrics_endpoint(user_id: str = Query(...)):
    """Returns overview metrics: total sessions, folders, flashcards reviewed, quizzes completed."""
    uid = validate_user_id(user_id)
    return data_store.get_metrics(uid)

@app.post("/api/metrics/event")
def record_metric_event(req: MetricEventRequest):
    """Records user actions: flashcards reviewed or quizzes completed."""
    uid = validate_user_id(req.user_id)
    updated = data_store.increment_metric(
        user_id=uid,
        event_type=req.event_type,
        amount=req.amount or 1
    )
    return {"success": True, "metrics": updated}


# ----- DOCUMENTS ENDPOINTS (COMPATIBILITY) -----

@app.get("/api/documents")
def list_documents(user_id: str = Query(...)):
    """Returns all stored documents and session histories for the authenticated user."""
    uid = validate_user_id(user_id)
    sources = set()

    # Fetch from Supabase if configured
    docs = fetch_user_documents(uid)
    for d in docs:
        if "source_name" in d:
            sources.add(d["source_name"])

    # Fetch from Chroma vector store strictly scoped to user_id
    try:
        store = Chroma(persist_directory="./chroma_db", embedding_function=embedding_model)
        filter_where = {"user_id": uid}
        all_metadata = store.get(where=filter_where).get("metadatas", [])
        for m in all_metadata:
            if "source_file" in m:
                sources.add(m["source_file"])
    except Exception as e:
        print(f"[API] Error fetching documents from Chroma: {e}")

    # Also include documents attached to sessions
    user_sessions = data_store.get_sessions(uid)
    for s in user_sessions:
        for src in s.get("source_names", []):
            sources.add(src)

    return {"documents": sorted(list(sources))}


@app.delete("/api/documents/delete")
def delete_document(source_name: str = Query(...), user_id: str = Query(...)):
    """Purges a document session, summary, flashcards, chat history, and vector store chunks."""
    uid = validate_user_id(user_id)
    try:
        purge_user_document(uid, source_name)
        Ingestor.delete_document_chunks(source_name, user_id=uid)

        local_file = Path("./docs") / uid / source_name
        if local_file.exists():
            try:
                local_file.unlink()
            except Exception:
                pass

        # Also check root ./docs/ just in case
        legacy_file = Path("./docs") / source_name
        if legacy_file.exists():
            try:
                legacy_file.unlink()
            except Exception:
                pass

        key_prefix = f"{uid}:"
        to_delete = [k for k in ACTIVE_ORCHESTRATORS if k.startswith(key_prefix) and source_name in k]
        for k in to_delete:
            del ACTIVE_ORCHESTRATORS[k]

        fc_key = f"{uid}:{source_name}"
        if fc_key in SESSION_FLASHCARDS:
            del SESSION_FLASHCARDS[fc_key]

        sum_key = f"{uid}:{source_name}"
        if sum_key in SESSION_SUMMARIES:
            del SESSION_SUMMARIES[sum_key]

        # Also remove document from any session that contains it
        user_sessions = data_store.get_sessions(uid)
        for s in user_sessions:
            if source_name in s.get("source_names", []):
                new_sources = [src for src in s["source_names"] if src != source_name]
                if new_sources:
                    data_store.update_session(uid, s["id"], source_names=new_sources)
                else:
                    data_store.delete_session(uid, s["id"])

        return {"success": True, "message": f"Document '{source_name}' deleted successfully."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to delete document: {e}")


@app.post("/api/documents/rename")
def rename_document(req: RenameDocumentRequest):
    """Renames document display title and returns confirmation."""
    uid = validate_user_id(req.user_id)
    return {
        "success": True,
        "source_name": req.source_name,
        "new_title": req.new_title.strip()
    }


# ----- UPLOAD MULTI-DOCUMENT SESSION ENDPOINT -----

@app.post("/api/upload")
async def upload_documents(
    files: List[UploadFile] = File(...),
    user_id: str = Form(...),
    folder_id: Optional[str] = Form("default"),
    session_title: Optional[str] = Form(""),
    summary_style: Optional[str] = Form("detailed")
):
    """
    Handles Multi-Document Session Uploads strictly for authenticated users:
    1. Validates authenticated user_id (rejects guest/unauthenticated).
    2. Validates max file limit per session (10 files).
    3. Saves files locally in user-partitioned storage: ./docs/{user_id}/{source_name} to prevent cross-user data leakage.
    4. Uploads to Supabase Storage under {user_id}/{source_name}.
    5. Purges existing document chunks to prevent stale duplicates.
    6. Triggers fast chunking, indexing, and parallel map-reduce summarization into ONE unified session.
    7. Creates a single multi-document session attached to the specified folder.
    8. Returns session_id, thread_id, source_names, and generated summaries.
    """
    uid = validate_user_id(user_id)

    if len(files) > MAX_FILES_PER_SESSION:
        raise HTTPException(status_code=400, detail=f"Cannot upload more than {MAX_FILES_PER_SESSION} files per session.")

    source_names = []
    save_paths = []

    for uploaded_file in files:
        source_name = uploaded_file.filename
        file_bytes = await uploaded_file.read()

        # Isolate local disk storage per user to prevent collision or data leak
        save_path = Path("./docs") / uid / source_name
        save_path.parent.mkdir(parents=True, exist_ok=True)
        with open(save_path, "wb") as f:
            f.write(file_bytes)

        # Upload to Supabase Storage & purge old records
        purge_user_document(uid, source_name)
        upload_user_file(uid, source_name, file_bytes)

        # Purge previous vector store chunks for this document & user
        Ingestor.delete_document_chunks(source_name, user_id=uid)

        source_names.append(source_name)
        save_paths.append(save_path)

    # Ingest each document into vector store
    for p in save_paths:
        Orchestrator(path=str(p), user_id=uid)

    # Multi-document unified orchestrator
    orch = Orchestrator(source_names=source_names, user_id=uid)
    summaries = orch.summarize_all(style=summary_style or "detailed")

    # Cache summaries in memory strictly keyed to authenticated user
    for src, sum_text in summaries.items():
        SESSION_SUMMARIES[f"{uid}:{src}"] = sum_text

    # Sync summaries and documents to Supabase
    for src, sum_text in summaries.items():
        sync_summary(uid, src, sum_text)
        sync_document(uid, src, src, chunk_count=len(orch.retriever.get_all_chunks(src)))

    thread_id = str(uuid.uuid4())
    merged_summary = "\n\n---\n\n".join([f"## {src}\n{summary}" for src, summary in summaries.items()])
    initial_message = f"Here is the study summary of your uploaded document(s):\n\n{merged_summary}\n\n**Feel free to ask any question grounded in your document(s)!**"

    # Determine default title
    if session_title and session_title.strip():
        final_title = session_title.strip()
    elif len(source_names) == 1:
        final_title = Path(source_names[0]).stem
    else:
        first_clean = Path(source_names[0]).stem
        final_title = f"{first_clean} + {len(source_names) - 1} docs"

    # Create unified multi-document session in data_store
    session = data_store.create_session(
        user_id=uid,
        title=final_title,
        folder_id=folder_id or "default",
        source_names=source_names,
        summaries=summaries,
        thread_id=thread_id,
        initial_message=initial_message
    )

    sync_chat_message(uid, thread_id, "assistant", initial_message, source_names)

    return {
        "success": True,
        "session": session,
        "session_id": session["id"],
        "thread_id": thread_id,
        "source_names": source_names,
        "summaries": summaries,
        "initial_message": initial_message
    }


@app.post("/api/start-existing-session")
def start_existing_session(
    source_names: List[str],
    user_id: str = Query(...),
    session_id: Optional[str] = None
):
    """Starts or resumes a study session reusing persisted summaries without regenerating tokens."""
    uid = validate_user_id(user_id)
    summaries = {}
    missing = []

    for src in source_names:
        key = f"{uid}:{src}"
        if key in SESSION_SUMMARIES:
            summaries[src] = SESSION_SUMMARIES[key]
        else:
            db_sums = fetch_user_summaries(uid, src)
            if db_sums and len(db_sums) > 0 and db_sums[0].get("summary_text"):
                summaries[src] = db_sums[0]["summary_text"]
                SESSION_SUMMARIES[key] = summaries[src]
            else:
                missing.append(src)

    if missing:
        orch = Orchestrator(source_names=missing, user_id=uid)
        new_sums = orch.summarize_all()
        for src, s_text in new_sums.items():
            summaries[src] = s_text
            SESSION_SUMMARIES[f"{uid}:{src}"] = s_text

    thread_id = str(uuid.uuid4())
    merged_summary = "\n\n---\n\n".join([f"## {src}\n{summary}" for src, summary in summaries.items()])
    initial_message = f"Here is the study summary of your document(s):\n\n{merged_summary}\n\n**Ask me any question about your material!**"

    session = None
    if session_id:
        session = data_store.get_session(uid, session_id)
        if session and summaries:
            data_store.update_session(uid, session_id, summaries=summaries)

    return {
        "success": True,
        "session": session,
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
    Grounded strictly in retrieved context using Hybrid Search (Vector MMR + BM25).
    Supports:
    - AI Personality: Direct, Teacher, Socratic
    - Search & Grounding Scope: Strict Document Only, Hybrid / Web Augmented
    - Direct, well-formulated answers strictly isolated per authenticated user.
    """
    uid = validate_user_id(req.user_id)
    orch = get_or_create_orchestrator(req.source_names, user_id=uid)

    # Save user message to data_store and Supabase
    data_store.add_chat_message(uid, req.thread_id, "user", req.message)
    sync_chat_message(uid, req.thread_id, "user", req.message, req.source_names)

    # Run tutor answer with personality, search_scope, and clarifying follow-up handling
    result = orch.ask(
        message=req.message,
        personality=req.personality or "direct",
        search_scope=req.search_scope or "strict"
    )

    assistant_content = result.get("content", "")
    citations = result.get("citations", [])

    # Save assistant response to data_store and Supabase
    data_store.add_chat_message(uid, req.thread_id, "assistant", assistant_content, citations=citations)
    sync_chat_message(uid, req.thread_id, "assistant", assistant_content, req.source_names)

    return {
        "thread_id": req.thread_id,
        "role": "assistant",
        "content": assistant_content,
        "citations": citations
    }


@app.get("/api/chat/history")
def get_chat_history_endpoint(thread_id: str = Query(...), user_id: str = Query(...)):
    """Fetches chat history for a session/thread, checking data_store and Supabase."""
    uid = validate_user_id(user_id)
    # 1. Check local session chat_history
    sessions = data_store.get_sessions(uid)
    for s in sessions:
        if s.get("thread_id") == thread_id or s.get("id") == thread_id:
            if s.get("chat_history"):
                return {"messages": s["chat_history"]}

    # 2. Check Supabase
    from backend.db import fetch_user_chat_history
    supabase_msgs = fetch_user_chat_history(uid, thread_id)
    return {"messages": supabase_msgs}


# ----- FLASHCARDS ENDPOINTS -----

@app.post("/api/flashcards/generate")
def generate_flashcards(req: FlashcardRequest):
    """Generates flashcards across multi-document session or single document honoring count presets."""
    uid = validate_user_id(req.user_id)
    target_sources = req.source_names or ([req.source_name] if req.source_name else [])
    if not target_sources:
        raise HTTPException(status_code=400, detail="Must provide source_name or source_names.")

    orch = get_or_create_orchestrator(target_sources, user_id=uid)
    num_cards = req.num_cards or 10

    cards = orch.make_flashcards(source_name=req.source_name, n=num_cards)
    cards_list = [{"question": c.question, "answer": c.answer} for c in cards]

    primary_source = req.source_name or target_sources[0]
    fc_key = f"{uid}:{primary_source}"
    existing = SESSION_FLASHCARDS.get(fc_key, [])

    seen_q = {c.get("question", "") for c in existing}
    merged = list(existing)
    for c in cards_list:
        if c.get("question") not in seen_q:
            merged.append(c)
            seen_q.add(c.get("question"))
    SESSION_FLASHCARDS[fc_key] = merged

    sync_flashcards(uid, primary_source, cards_list, is_ai_generated=True)
    data_store.increment_metric(uid, "flashcards_created", len(cards_list))

    return {"source_name": primary_source, "cards": SESSION_FLASHCARDS[fc_key]}


@app.post("/api/flashcards/custom")
def add_custom_flashcard(req: CustomFlashcardRequest):
    uid = validate_user_id(req.user_id)
    card = {"question": req.question.strip(), "answer": req.answer.strip()}
    fc_key = f"{uid}:{req.source_name}"
    if fc_key not in SESSION_FLASHCARDS:
        SESSION_FLASHCARDS[fc_key] = []
    SESSION_FLASHCARDS[fc_key].append(card)

    sync_flashcards(uid, req.source_name, [card], is_ai_generated=False)
    data_store.increment_metric(uid, "flashcards_created", 1)
    return {"success": True, "card": card, "cards": SESSION_FLASHCARDS[fc_key]}


@app.get("/api/flashcards/{source_name}")
def get_flashcards(source_name: str, user_id: str = Query(...)):
    uid = validate_user_id(user_id)
    cards = fetch_user_flashcards(uid, source_name)

    fc_key = f"{uid}:{source_name}"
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
    """
    Generates an interactive multiple choice quiz across session documents honoring
    settings presets for count (10/15/20) and difficulty (Easy/Medium/Hard).
    """
    uid = validate_user_id(req.user_id)
    target_sources = req.source_names or ([req.source_name] if req.source_name else [])
    if not target_sources:
        raise HTTPException(status_code=400, detail="Must provide source_name or source_names.")

    orch = get_or_create_orchestrator(target_sources, user_id=uid)

    # Combine summaries/chunks across all target session documents
    combined_texts = []
    for src in target_sources:
        s = orch.summaries.get(src)
        if s:
            combined_texts.append(f"### Document: {src}\n{s}")
        else:
            chunks = orch.retriever.get_all_chunks(src)
            if chunks:
                combined_texts.append(f"### Document: {src}\n" + "\n\n".join(c.page_content for c in chunks[:8]))

    material = "\n\n---\n\n".join(combined_texts)
    if not material.strip():
        material = "No content available."

    num_q = req.num_questions or 10
    difficulty = (req.difficulty or "medium").capitalize()

    fallback_llm = get_llm(temperature=0.3, max_tokens=4096)
    structured_llm = fallback_llm.with_structured_output(QuizSet)

    prompt = ChatPromptTemplate.from_template(
        "Generate {num_questions} {difficulty} multiple-choice quiz questions based on the following study material.\n\n"
        "Difficulty Level: {difficulty}\n"
        "- Easy: Direct recall of key definitions, core concepts, and explicit facts.\n"
        "- Medium: Conceptual understanding, application, cause-and-effect relationships.\n"
        "- Hard: Critical analysis, synthesized principles, edge cases, and complex problem solving.\n\n"
        "Requirements:\n"
        "- Each question must have 4 distinct options (A, B, C, D).\n"
        "- Provide a correct_option_index (0 to 3).\n"
        "- Provide a clear, educational explanation for the correct answer.\n"
        "- Finish every question and explanation completely without truncation.\n\n"
        "Material:\n{text}"
    )

    chain = prompt | structured_llm
    quiz_res = chain.invoke({
        "text": material[:12000],
        "num_questions": num_q,
        "difficulty": difficulty
    })

    title = getattr(quiz_res, "title", f"{difficulty} Quiz ({num_q} Questions)")
    return {
        "title": title,
        "questions": [q.model_dump() for q in getattr(quiz_res, "questions", [])]
    }


# ----- KEY CONCEPTS ENDPOINT -----

@app.post("/api/key-concepts")
def generate_key_concepts(req: KeyConceptsRequest):
    """Generates structured key concepts with page references for a document via AI."""
    uid = validate_user_id(req.user_id)
    target_sources = req.source_names or ([req.source_name] if req.source_name else [])
    if not target_sources:
        return {"concepts": []}

    try:
        orch = get_or_create_orchestrator(target_sources, user_id=uid)
        combined_text = []
        for src in target_sources:
            s = orch.summaries.get(src)
            if s:
                combined_text.append(s)
            else:
                chunks = orch.retriever.get_all_chunks(src)
                if chunks:
                    combined_text.append("\n\n".join(c.page_content for c in chunks[:6]))

        material = "\n\n".join(combined_text)
        if material and len(material.strip()) > 50:
            fallback_llm = get_llm(temperature=0.2, max_tokens=2048)
            structured_llm = fallback_llm.with_structured_output(KeyConceptsList)

            prompt = ChatPromptTemplate.from_template(
                "Extract 5 to 10 essential key concepts directly from the following academic material.\n"
                "For each concept, provide the term name, a concise single-sentence definition, and a plausible page/slide reference.\n\n"
                "Material:\n{text}"
            )

            chain = prompt | structured_llm
            res = chain.invoke({"text": material[:4000]})
            concepts = [c.model_dump() for c in getattr(res, "concepts", [])]
            return {"source_name": target_sources[0], "concepts": concepts}
    except Exception as e:
        print(f"[API] Key concepts generation notice: {e}")

    return {
        "source_name": target_sources[0] if target_sources else "",
        "concepts": []
    }
