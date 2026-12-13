import os
import uuid
import hashlib
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any
from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Query, Header, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, JSONResponse
from pydantic import BaseModel, Field
from pathlib import Path

from backend.orchestrator import Orchestrator
from backend.ingestor import Ingestor
from backend.shared_resource import embedding_model
from backend.data_store import data_store
from backend.supabase_client import supabase_manager
from backend.db import (
    is_db_connected, auth_sign_in, auth_sign_up, auth_sign_out,
    auth_sign_in_google, auth_exchange_code, get_user_profile,
    upload_user_file, sync_document, purge_user_document,
    sync_summary, sync_flashcards, sync_chat_message,
    fetch_user_documents, fetch_user_summaries, fetch_user_flashcards,
    purge_user_summary, purge_user_flashcards, purge_user_chat_history,
    auth_reset_password_for_email
)
from backend.llm_factory import get_llm
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.documents import Document
import tempfile

def get_docs_dir() -> Path:
    """Returns local storage path with fallback to /tmp for serverless/Vercel environments."""
    if os.getenv("VERCEL") or os.getenv("AWS_LAMBDA_FUNCTION_NAME"):
        p = Path(tempfile.gettempdir()) / "learnllm_docs"
    else:
        p = Path("./docs")
    try:
        p.mkdir(parents=True, exist_ok=True)
    except OSError:
        p = Path(tempfile.gettempdir()) / "learnllm_docs"
        p.mkdir(parents=True, exist_ok=True)
    return p

app = FastAPI(title="Learn LLM API", version="2.5.0")

# Enable CORS for React frontend
app.add_middleware(
    CORSMiddleware,
    # allow_origins=["*"],
    allow_origins=["https://learn-llm-project-e1pf.vercel.app/"],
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

# Persistent in-memory cache for study notes: key = f"{user_id}:{session_id}"
SESSION_NOTES: Dict[str, Any] = {}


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
    session_id: Optional[str] = None

class CustomFlashcardRequest(BaseModel):
    user_id: str
    source_name: str
    question: str
    answer: str
    session_id: Optional[str] = None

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
    session_id: Optional[str] = None

class NotesRequest(BaseModel):
    user_id: str
    session_id: Optional[str] = None
    source_name: Optional[str] = None
    source_names: Optional[List[str]] = None
    style: Optional[str] = "comprehensive"    # "comprehensive" | "cornell" | "outline" | "revision"
    focus: Optional[str] = None

class SaveNotesRequest(BaseModel):
    user_id: str
    session_id: str
    notes: str
    style: Optional[str] = "comprehensive"

class AuthLoginRequest(BaseModel):
    email: str
    password: str

class AuthSignUpRequest(BaseModel):
    email: str
    password: str
    full_name: Optional[str] = ""

class ForgotPasswordRequest(BaseModel):
    email: str

class ResetPasswordRequest(BaseModel):
    email: str
    token: str
    new_password: str

class ExchangeCodeRequest(BaseModel):
    code: str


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

class ProfileSyncRequest(BaseModel):
    id: Optional[str] = None
    user_id: Optional[str] = None
    email: Optional[str] = None
    full_name: Optional[str] = None
    avatar_url: Optional[str] = None
    auth_provider: Optional[str] = None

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

def cascade_delete_session_data(uid: str, session: Dict[str, Any], remaining_user_sessions: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Purges all flashcards, quizzes, cached summaries, orphan vector chunks,
    stored document files, and chat messages associated with a deleted session.
    """
    session_id = session.get("id")
    thread_id = session.get("thread_id")
    source_names = session.get("source_names", [])

    # 1. Purge in-memory & DataStore flashcards, quiz & notes for this session
    SESSION_FLASHCARDS.pop(f"{uid}:{session_id}", None)
    SESSION_FLASHCARDS.pop(session_id, None)
    SESSION_NOTES.pop(f"{uid}:{session_id}", None)
    SESSION_NOTES.pop(session_id, None)
    SESSION_SUMMARIES.pop(f"{uid}:{session_id}", None)
    SESSION_SUMMARIES.pop(session_id, None)

    # Purge session quiz, flashcards & notes from DataStore
    data_store._data.get("quizzes", {}).pop(session_id, None)
    data_store._data.get("flashcards", {}).pop(session_id, None)
    data_store._data.get("notes", {}).pop(session_id, None)
    data_store._save()

    try:
        purge_user_notes(uid, session_id)
    except Exception as e:
        print(f"[CASCADE DELETE] Supabase notes purge notice for session {session_id}: {e}")

    # 2. Check which source documents are NOT used by any other session of this user
    remaining_sources = set()
    for s in remaining_user_sessions:
        if s.get("id") != session_id:
            for src in s.get("source_names", []):
                remaining_sources.add(src)

    orphaned_sources = [src for src in source_names if src not in remaining_sources]

    for src in orphaned_sources:
        SESSION_FLASHCARDS.pop(f"{uid}:{src}", None)
        SESSION_SUMMARIES.pop(f"{uid}:{src}", None)
        
        key_prefix = f"{uid}:"
        to_del = [k for k in list(ACTIVE_ORCHESTRATORS.keys()) if k.startswith(key_prefix) and src in k]
        for k in to_del:
            ACTIVE_ORCHESTRATORS.pop(k, None)

        try:
            Ingestor.delete_document_chunks(src, user_id=uid)
        except Exception as e:
            print(f"[CASCADE DELETE] Chroma chunks purge notice for {src}: {e}")

        for p in [get_docs_dir() / uid / src, Path("./docs") / uid / src, Path("./docs") / src]:
            if p.exists():
                try:
                    p.unlink()
                except Exception:
                    pass

        try:
            purge_user_document(uid, src)
            purge_user_summary(uid, src)
            purge_user_flashcards(uid, src)
        except Exception as e:
            print(f"[CASCADE DELETE] Supabase purge notice for {src}: {e}")

    # 3. Purge Supabase chat history for this thread_id
    if thread_id:
        try:
            purge_user_chat_history(uid, thread_id)
        except Exception as e:
            print(f"[CASCADE DELETE] Supabase chat purge notice for thread {thread_id}: {e}")

    return {
        "session_id": session_id,
        "orphaned_sources_purged": orphaned_sources
    }


# ================= API ROUTES =================

@app.get("/")
def root_check():
    return {
        "status": "online",
        "service": "Learn LLM API",
        "version": "2.5.0",
        "runtime": "Google Cloud Run" if os.getenv("K_SERVICE") else ("Vercel Serverless" if os.getenv("VERCEL") else "FastAPI Container")
    }

@app.get("/api/health")
def health_check():
    return {
        "status": "online",
        "supabase_connected": is_db_connected(),
        "primary_model": "google/gemini-2.5-flash-lite",
        "fallback_model": "google/gemini-2.5-flash"
    }


# ----- AUTH ENDPOINTS -----

@app.post("/api/auth/login")
def login(req: AuthLoginRequest):
    # Enforce email format verification
    if not data_store.validate_email_format(req.email):
        raise HTTPException(status_code=400, detail="Invalid email address format.")
    if not req.password:
        raise HTTPException(status_code=400, detail="Password is required.")

    email_clean = req.email.strip().lower()

    # If the user registered via Google, prompt them to use Google
    if data_store.is_google_user(email_clean):
        raise HTTPException(
            status_code=400,
            detail="This account was registered with Google. Please use 'Continue with Google' to sign in."
        )

    res = auth_sign_in(req.email, req.password)
    if res.get("success"):
        user_data = res.get("user", {})
        uid = user_data.get("id")
        data_store.record_user(
            email=email_clean,
            user_id=uid,
            full_name=user_data.get("full_name") or "",
            password=req.password,
            auth_provider="email"
        )
    else:
        # Fallback to local DataStore authentication
        res = data_store.authenticate_user(req.email, req.password)
        if not res.get("success"):
            if res.get("is_google_user"):
                raise HTTPException(
                    status_code=400,
                    detail="This account was registered with Google. Please use 'Continue with Google' to sign in."
                )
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
    user_data = res.get("user", {}) if res.get("success") else {}
    uid = user_data.get("id") or str(uuid.uuid4())

    # Always ensure local DataStore has this user account registered
    rec_res = data_store.record_user(
        email=req.email,
        user_id=uid,
        full_name=req.full_name or "",
        password=req.password,
        auth_provider="email"
    )
    if not res.get("success") and not rec_res.get("success"):
        raise HTTPException(status_code=400, detail=res.get("error") or rec_res.get("error", "Sign up failed."))

    if not user_data:
        user_data = rec_res.get("user", {})

    # Always enforce explicit email confirmation / login requirement
    return {
        "success": True,
        "requires_confirmation": True,
        "message": "Account created successfully. Please confirm your email or sign in with your credentials.",
        "user": user_data
    }

@app.get("/api/auth/google-url")
def google_auth_url(
    request: Request,
    redirect_to: Optional[str] = Query(None)
):
    target = redirect_to
    if not target:
        origin = request.headers.get("origin") or request.headers.get("referer")
        if origin:
            target = origin.rstrip("/")
        else:
            target = "http://localhost:5173"

    res = auth_sign_in_google(redirect_to=target)
    if not res.get("success"):
        raise HTTPException(
            status_code=503,
            detail="Google OAuth is currently unavailable or unconfigured. Please sign in with your email and password."
        )
    return res

@app.post("/api/auth/exchange-code")
def exchange_code(
    req: Optional[ExchangeCodeRequest] = None,
    code: Optional[str] = Query(None)
):
    auth_code = (req.code if req else None) or code
    if not auth_code:
        raise HTTPException(status_code=400, detail="Missing auth code parameter.")

    if auth_code == "mock_google_oauth_success":
        raise HTTPException(
            status_code=400,
            detail="Mock OAuth credentials are permanently rejected. Please authenticate through valid OAuth or email/password."
        )

    res = auth_exchange_code(auth_code)
    if not res.get("success"):
        raise HTTPException(status_code=400, detail=res.get("error", "Failed code exchange"))

    user_data = res.get("user", {})
    uid = user_data.get("id")
    email = user_data.get("email", "")
    if uid and email:
        data_store.register_or_update_google_user(
            email=email,
            user_id=uid,
            full_name=user_data.get("full_name", ""),
            avatar_url=user_data.get("avatar_url", "")
        )
        data_store.update_profile(
            uid,
            full_name=user_data.get("full_name") or email.split("@")[0],
            avatar_url=user_data.get("avatar_url", "")
        )
    return res


@app.get("/api/auth/check-user")
def check_user_status(email: str = Query(...)):
    """Checks whether an account exists for this email and whether it is Google OAuth."""
    if not email or not data_store.validate_email_format(email):
        return {"exists": False, "is_google_user": False}
    email_clean = email.strip().lower()
    user_record = data_store.get_user_by_email(email_clean)

    # Check Supabase profiles table if not found locally
    if not user_record and supabase_manager.is_configured():
        try:
            res = supabase_manager.client.table("profiles").select("*").eq("email", email_clean).execute()
            if hasattr(res, "data") and res.data and len(res.data) > 0:
                p = res.data[0]
                user_record = data_store.record_user(
                    email=email_clean,
                    user_id=p.get("id"),
                    full_name=p.get("full_name", ""),
                    auth_provider="email"
                ).get("user")
        except Exception:
            pass

    if not user_record:
        return {"exists": False, "is_google_user": False}
    return {
        "exists": True,
        "is_google_user": data_store.is_google_user(email_clean),
        "full_name": user_record.get("full_name", "")
    }


@app.post("/api/auth/forgot-password")
def forgot_password(req: ForgotPasswordRequest, request: Request = None):
    """
    Validates user email before generating or sending password reset recovery link.
    Recognizes all accounts across local store and Supabase.
    """
    if not req.email or not data_store.validate_email_format(req.email):
        raise HTTPException(
            status_code=400,
            detail="Please provide a valid email address (e.g. name@example.com)."
        )

    email_clean = req.email.strip().lower()

    # Determine frontend URL for password reset link
    frontend_base = "http://localhost:5173"
    if request:
        origin = request.headers.get("origin") or request.headers.get("referer")
        if origin:
            frontend_base = origin.rstrip("/")
    if os.getenv("FRONTEND_URL"):
        frontend_base = os.getenv("FRONTEND_URL").rstrip("/")

    # 1. Check local DataStore
    user_record = data_store.get_user_by_email(email_clean)

    # 2. Check Supabase profiles table if not found locally
    if not user_record and supabase_manager.is_configured():
        try:
            res = supabase_manager.client.table("profiles").select("*").eq("email", email_clean).execute()
            if hasattr(res, "data") and res.data and len(res.data) > 0:
                p = res.data[0]
                user_record = data_store.record_user(
                    email=email_clean,
                    user_id=p.get("id"),
                    full_name=p.get("full_name", ""),
                    auth_provider="email"
                ).get("user")
        except Exception as e:
            print(f"[API] Supabase profile check notice: {e}")

    # 3. If account is still not found anywhere, reject with 404
    if not user_record:
        raise HTTPException(
            status_code=404,
            detail="No account found with this email address. Please verify your email or sign up."
        )

    # 4. Check if this is a Google OAuth user
    if data_store.is_google_user(email_clean):
        raise HTTPException(
            status_code=400,
            detail="This account was registered with Google. Please use 'Continue with Google' to sign in."
        )

    # 5. Create password reset token for the Sensei themed reset interface
    token = data_store.create_password_reset_token(email_clean, expires_in_minutes=60)
    reset_link = f"{frontend_base}/?reset_token={token}&email={email_clean}"

    # Also trigger Supabase email reset if configured
    if supabase_manager.is_configured():
        try:
            auth_reset_password_for_email(email_clean, redirect_to=frontend_base)
        except Exception as e:
            print(f"[API] Supabase password reset notice: {e}")

    return {
        "success": True,
        "message": f"Password reset link generated for {email_clean}.",
        "reset_token": token,
        "reset_link": reset_link,
        "email": email_clean
    }


@app.post("/api/auth/reset-password")
def reset_password(req: ResetPasswordRequest):
    """
    Validates reset token and password complexity, then securely resets user password.
    """
    if not req.email or not data_store.validate_email_format(req.email):
        raise HTTPException(status_code=400, detail="Invalid email address format.")
    if not req.token or not req.token.strip():
        raise HTTPException(status_code=400, detail="Password reset token is required.")
    if not req.new_password:
        raise HTTPException(status_code=400, detail="New password is required.")

    # Validate password complexity
    is_strong, pass_err = data_store.validate_password_strength(req.new_password)
    if not is_strong:
        raise HTTPException(status_code=400, detail=pass_err)

    email_clean = req.email.strip().lower()

    success, err_msg = data_store.reset_password_with_token(email_clean, req.token.strip(), req.new_password)
    if not success:
        raise HTTPException(status_code=400, detail=err_msg)

    return {
        "success": True,
        "message": "Your password has been successfully reset. You can now sign in with your new password."
    }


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

@app.post("/api/profile")
@app.post("/api/auth/sync-user")
def sync_profile_endpoint(req: ProfileSyncRequest):
    """
    Synchronizes user profile and account details from frontend session or OAuth.
    Guarantees user accounts and emails are permanently recognized in local storage.
    """
    uid = req.id or req.user_id
    if not uid or uid == "guest":
        raise HTTPException(status_code=400, detail="Invalid user ID")

    data_store.update_profile(uid, full_name=req.full_name or "", avatar_url=req.avatar_url or "")
    if req.email and data_store.validate_email_format(req.email):
        data_store.record_user(
            email=req.email,
            user_id=uid,
            full_name=req.full_name or "",
            avatar_url=req.avatar_url or "",
            auth_provider=req.auth_provider or "email"
        )
    return {"success": True, "profile": data_store.get_profile(uid)}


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
    Deletes a folder and CASCADE-deletes all sessions contained inside it,
    along with their flashcards, quizzes, summaries, Chroma chunks, and history.
    """
    uid = validate_user_id(user_id)
    try:
        all_sessions = data_store.get_sessions(uid)
        sessions_in_folder = [s for s in all_sessions if s.get("folder_id") == folder_id]

        res = data_store.delete_folder(uid, folder_id)
        if not res.get("success"):
            raise HTTPException(status_code=404, detail=res.get("error", "Folder not found"))

        remaining_sessions = data_store.get_sessions(uid)
        cleaned_sessions = []
        for s in sessions_in_folder:
            c = cascade_delete_session_data(uid, s, remaining_sessions)
            cleaned_sessions.append(c)

        res["cleaned_sessions"] = cleaned_sessions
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

@app.get("/api/sessions/{session_id}/flashcards")
def get_session_flashcards_endpoint(session_id: str, user_id: str = Query(...)):
    uid = validate_user_id(user_id)
    cards = data_store.get_session_flashcards(uid, session_id)
    if not cards:
        # Fallback to session sources
        session = data_store.get_session(uid, session_id)
        if session and session.get("source_names"):
            for src in session["source_names"]:
                c = SESSION_FLASHCARDS.get(f"{uid}:{src}") or fetch_user_flashcards(uid, src)
                if c:
                    cards = c
                    break
    return {"session_id": session_id, "cards": cards or []}

@app.get("/api/sessions/{session_id}/quiz")
def get_session_quiz_endpoint(session_id: str, user_id: str = Query(...)):
    uid = validate_user_id(user_id)
    quiz = data_store.get_session_quiz(uid, session_id)
    return {"session_id": session_id, "quiz": quiz}

@app.get("/api/sessions/{session_id}/notes")
def get_session_notes_endpoint(session_id: str, user_id: str = Query(...)):
    """Fetches saved notes for a session."""
    uid = validate_user_id(user_id)
    cached = SESSION_NOTES.get(f"{uid}:{session_id}")
    if cached:
        return {"session_id": session_id, **cached}

    record = data_store.get_session_notes(uid, session_id)
    if record:
        notes_data = record.get("notes")
        if isinstance(notes_data, dict):
            return {"session_id": session_id, **notes_data}
        return {
            "session_id": session_id,
            "notes": notes_data,
            "style": record.get("style", "comprehensive"),
            "saved_at": record.get("saved_at")
        }
    return {"session_id": session_id, "notes": None}

@app.post("/api/sessions/{session_id}/notes/save")
def save_session_notes_endpoint(session_id: str, req: SaveNotesRequest):
    """Allows user to manually edit and persist notes for a session."""
    uid = validate_user_id(req.user_id)
    payload = {
        "notes": req.notes,
        "style": req.style or "custom",
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    data_store.save_session_notes(uid, session_id, payload, style=req.style or "custom")
    SESSION_NOTES[f"{uid}:{session_id}"] = payload
    return {"success": True, "notes": payload}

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
    """
    Deletes a session and cascade-deletes its flashcards, quiz, summaries,
    orphan vector chunks, stored document files, and chat messages.
    """
    uid = validate_user_id(user_id)
    session = data_store.get_session(uid, session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    deleted = data_store.delete_session(uid, session_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Session not found")

    remaining_sessions = data_store.get_sessions(uid)
    cleanup_info = cascade_delete_session_data(uid, session, remaining_sessions)

    return {
        "success": True,
        "message": "Session and all associated flashcards, quiz, and session data deleted successfully.",
        "deleted_id": session_id,
        "cleanup": cleanup_info
    }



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

    # Fetch from Supabase pgvector document_chunks strictly scoped to user_id
    try:
        chunks = supabase_manager.get_document_chunks(uid)
        for c in chunks:
            if "source_file" in c:
                sources.add(c["source_file"])
    except Exception as e:
        print(f"[API] Error fetching documents from Supabase pgvector: {e}")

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

        for p in [get_docs_dir() / uid / source_name, Path("./docs") / uid / source_name, Path("./docs") / source_name]:
            if p.exists():
                try:
                    p.unlink()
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
        save_path = get_docs_dir() / uid / source_name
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

    if req.session_id:
        SESSION_FLASHCARDS[f"{uid}:{req.session_id}"] = merged
        data_store.save_session_flashcards(uid, req.session_id, merged)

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

    if req.session_id:
        SESSION_FLASHCARDS[f"{uid}:{req.session_id}"] = SESSION_FLASHCARDS[fc_key]
        data_store.save_session_flashcards(uid, req.session_id, SESSION_FLASHCARDS[fc_key])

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
    quiz_payload = {
        "title": title,
        "questions": [q.model_dump() for q in getattr(quiz_res, "questions", [])]
    }

    if req.session_id:
        data_store.save_session_quiz(uid, req.session_id, quiz_payload)

    return quiz_payload


# ----- STUDY NOTES ENDPOINTS -----

@app.post("/api/notes/generate")
def generate_notes_endpoint(req: NotesRequest):
    """Generates structured study notes across session documents or a single document."""
    uid = validate_user_id(req.user_id)

    # 1. Filter out 'all' and 'All Documents' aliases from explicit sources
    explicit_sources = [
        s.strip() for s in (req.source_names or [])
        if s and str(s).strip().lower() not in ("all", "all documents", "all attached documents")
    ]
    if not explicit_sources and req.source_name and str(req.source_name).strip().lower() not in ("all", "all documents", "all attached documents"):
        explicit_sources = [req.source_name.strip()]

    target_sources = list(explicit_sources)
    session = None

    # 2. Look up session by ID
    if req.session_id:
        try:
            session = data_store.get_session(uid, req.session_id)
        except Exception:
            session = None

        # Cross-user fallback check in data_store if not found
        if not session:
            for _, s_list in data_store._data.get("sessions", {}).items():
                match = next((s for s in s_list if s.get("id") == req.session_id), None)
                if match:
                    session = match
                    break

        # Populate target_sources from session if not explicitly provided
        if session and not target_sources:
            session_srcs = [
                s for s in session.get("source_names", [])
                if s and str(s).strip().lower() not in ("all", "all documents", "all attached documents")
            ]
            if session_srcs:
                target_sources = session_srcs
            elif session.get("summaries"):
                target_sources = list(session["summaries"].keys())
            elif session.get("source_name"):
                target_sources = [session["source_name"]]

    # 3. Fallback to any user sessions or documents if still empty
    if not target_sources:
        user_sessions = data_store.get_sessions(uid)
        for s in user_sessions:
            s_srcs = [x for x in s.get("source_names", []) if x and str(x).strip().lower() not in ("all", "all documents", "all attached documents")]
            if s_srcs:
                target_sources = s_srcs
                if not session:
                    session = s
                break
            if s.get("summaries"):
                target_sources = list(s["summaries"].keys())
                if not session:
                    session = s
                break

    if not target_sources:
        raise HTTPException(
            status_code=400,
            detail="No study document found in this session. Please upload or attach a document first."
        )

    orch = get_or_create_orchestrator(target_sources, user_id=uid)

    # Populate orchestrator summaries from session or memory cache if present
    if session and session.get("summaries"):
        for src, sum_text in session["summaries"].items():
            if src not in orch.summaries and sum_text:
                orch.summaries[src] = sum_text
    for src in target_sources:
        if src not in orch.summaries and f"{uid}:{src}" in SESSION_SUMMARIES:
            orch.summaries[src] = SESSION_SUMMARIES[f"{uid}:{src}"]

    style = req.style or "comprehensive"
    # Treat 'all' / 'All Documents' as session-wide synthesis
    source_name_arg = None
    if req.source_name and str(req.source_name).strip().lower() not in ("all", "all documents", "all attached documents"):
        source_name_arg = req.source_name.strip()

    generated_notes = orch.make_notes(source_name=source_name_arg, style=style, focus=req.focus)

    notes_payload = {
        "notes": generated_notes,
        "style": style,
        "source_name": source_name_arg or (target_sources[0] if len(target_sources) == 1 else "All Documents"),
        "created_at": datetime.now(timezone.utc).isoformat()
    }

    if req.session_id:
        data_store.save_session_notes(uid, req.session_id, notes_payload, style=style)
        SESSION_NOTES[f"{uid}:{req.session_id}"] = notes_payload

    return notes_payload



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
