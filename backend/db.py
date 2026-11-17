from typing import Optional, Dict, Any, List

try:
    from backend.supabase_client import supabase_manager
except Exception as _e:
    print(f"[db.py] Warning: Failed to import supabase_manager: {_e}")
    supabase_manager = None

def is_db_connected() -> bool:
    if supabase_manager:
        return supabase_manager.is_configured()
    return False

def auth_sign_up(email: str, password: str, full_name: str = "") -> Dict[str, Any]:
    if supabase_manager:
        return supabase_manager.sign_up(email, password, full_name)
    return {"success": False, "error": "Database unavailable"}

def auth_sign_in(email: str, password: str) -> Dict[str, Any]:
    if supabase_manager:
        return supabase_manager.sign_in(email, password)
    return {"success": False, "error": "Database unavailable"}

def auth_sign_out() -> Dict[str, Any]:
    if supabase_manager:
        return supabase_manager.sign_out()
    return {"success": True}

def auth_sign_in_google(redirect_to: str = "http://localhost:5173") -> Dict[str, Any]:
    if supabase_manager:
        return supabase_manager.sign_in_with_google(redirect_to)
    return {"success": False, "error": "Database unavailable"}

def auth_exchange_code(auth_code: str) -> Dict[str, Any]:
    if supabase_manager:
        return supabase_manager.exchange_code_for_session(auth_code)
    return {"success": False, "error": "Database unavailable"}

def get_user_profile(user_id: str) -> Optional[Dict[str, Any]]:
    if supabase_manager:
        return supabase_manager.get_profile(user_id)
    return None

def upload_user_file(user_id: str, source_name: str, file_bytes: bytes) -> Optional[str]:
    if supabase_manager and user_id:
        return supabase_manager.upload_file_to_storage(user_id, source_name, file_bytes)
    return None

def delete_user_file(user_id: str, source_name: str) -> bool:
    if supabase_manager and user_id:
        return supabase_manager.delete_file_from_storage(user_id, source_name)
    return False

def sync_document(user_id: str, source_name: str, file_name: str, file_size: int = 0, chunk_count: int = 0, storage_path: str = None):
    if supabase_manager and user_id:
        supabase_manager.save_document(user_id, source_name, file_name, file_size, chunk_count, storage_path)

def purge_user_document(user_id: str, source_name: str) -> bool:
    if supabase_manager and user_id:
        return supabase_manager.delete_user_document(user_id, source_name)
    return False

def sync_summary(user_id: str, source_name: str, summary_text: str):
    if supabase_manager and user_id:
        supabase_manager.save_summary(user_id, source_name, summary_text)

def sync_flashcards(user_id: str, source_name: str, flashcards: List[Dict[str, str]], is_ai_generated: bool = True):
    if supabase_manager and user_id:
        supabase_manager.save_flashcards(user_id, source_name, flashcards, is_ai_generated)

def sync_chat_message(user_id: str, thread_id: str, role: str, content: str, source_names: List[str] = None):
    if supabase_manager and user_id:
        supabase_manager.save_chat_message(user_id, thread_id, role, content, source_names)

def fetch_user_summaries(user_id: str, source_name: str = None) -> List[Dict[str, Any]]:
    if supabase_manager and user_id:
        return supabase_manager.get_user_summaries(user_id, source_name)
    return []

def fetch_user_flashcards(user_id: str, source_name: str = None) -> List[Dict[str, Any]]:
    if supabase_manager and user_id:
        return supabase_manager.get_user_flashcards(user_id, source_name)
    return []

def fetch_user_documents(user_id: str) -> List[Dict[str, Any]]:
    if supabase_manager and user_id:
        return supabase_manager.get_user_documents(user_id)
    return []

def purge_user_summary(user_id: str, source_name: str) -> bool:
    if supabase_manager and user_id:
        return supabase_manager.delete_user_summary(user_id, source_name)
    return False

def purge_user_flashcards(user_id: str, source_name: str = None) -> bool:
    if supabase_manager and user_id:
        return supabase_manager.delete_user_flashcards(user_id, source_name)
    return False

def purge_user_chat_history(user_id: str, thread_id: str) -> bool:
    if supabase_manager and user_id:
        return supabase_manager.delete_user_chat_history(user_id, thread_id)
    return False

def sync_notes(user_id: str, session_id: str, notes_text: str, style: str = "comprehensive"):
    if supabase_manager and user_id and hasattr(supabase_manager, "save_notes"):
        try:
            supabase_manager.save_notes(user_id, session_id, notes_text, style)
        except Exception:
            pass

def fetch_user_notes(user_id: str, session_id: str = None) -> List[Dict[str, Any]]:
    if supabase_manager and user_id and hasattr(supabase_manager, "get_user_notes"):
        try:
            return supabase_manager.get_user_notes(user_id, session_id)
        except Exception:
            return []
    return []

def purge_user_notes(user_id: str, session_id: str = None) -> bool:
    if supabase_manager and user_id and hasattr(supabase_manager, "delete_user_notes"):
        try:
            return supabase_manager.delete_user_notes(user_id, session_id)
        except Exception:
            return False
    return False

def auth_reset_password_for_email(email: str, redirect_to: str = "http://localhost:5173") -> Dict[str, Any]:
    if supabase_manager:
        return supabase_manager.reset_password_for_email(email, redirect_to)
    return {"success": False, "error": "Database unavailable"}

def sync_document_chunks(user_id: str, chunks: List[Dict[str, Any]]) -> bool:
    if supabase_manager and user_id:
        return supabase_manager.save_document_chunks(user_id, chunks)
    return False

def purge_document_chunks(user_id: str, source_name: str) -> bool:
    if supabase_manager and user_id:
        return supabase_manager.delete_document_chunks(user_id, source_name)
    return False

def fetch_document_chunks(user_id: str, source_names: Optional[List[str]] = None) -> List[Dict[str, Any]]:
    if supabase_manager and user_id:
        return supabase_manager.get_document_chunks(user_id, source_names)
    return []

def match_document_chunks(query_embedding: List[float], user_id: str, source_names: Optional[List[str]] = None, match_count: int = 8) -> List[Dict[str, Any]]:
    if supabase_manager and user_id:
        return supabase_manager.match_chunks_vector(query_embedding, user_id, source_names, match_count)
    return []


