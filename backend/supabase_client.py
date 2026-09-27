import os
from typing import Optional, Dict, Any, List
from dotenv import load_dotenv

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip()
SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY", "").strip()

_SUPABASE_AVAILABLE = False
Client = None

try:
    from supabase import create_client, Client
    _SUPABASE_AVAILABLE = True
except Exception as _e:
    print(f"[supabase_client] Supabase SDK import notice: {_e}")


class SupabaseManager:
    """
    Manages Supabase Authentication, Database persistence, and Storage for Learn LLM.
    Provides complete error-handling and fallback capability if Supabase is not configured.
    """
    def __init__(self, url: str = None, key: str = None):
        self.url = (url or SUPABASE_URL or "").strip()
        self.key = (key or SUPABASE_ANON_KEY or "").strip()
        self.client: Optional[Any] = None

        if _SUPABASE_AVAILABLE and self.url and self.key and self.url != "https://your-supabase-project.supabase.co":
            try:
                self.client = create_client(self.url, self.key)
            except Exception as e:
                print(f"[SupabaseManager] Initialization error: {e}")
                self.client = None

    def is_configured(self) -> bool:
        """Returns True if Supabase client is properly initialized."""
        return self.client is not None

    # ================= AUTHENTICATION =================

    def sign_up(self, email: str, password: str, full_name: str = "") -> Dict[str, Any]:
        if not self.is_configured():
            return {"success": False, "error": "Supabase is not configured. Please set SUPABASE_URL and SUPABASE_ANON_KEY in .env."}
        try:
            res = self.client.auth.sign_up({
                "email": email,
                "password": password,
                "options": {
                    "data": {
                        "full_name": full_name or email.split("@")[0].capitalize()
                    }
                }
            })
            if res and hasattr(res, "user") and res.user:
                session = getattr(res, "session", None)
                requires_confirmation = (session is None)
                return {
                    "success": True,
                    "requires_confirmation": requires_confirmation,
                    "user": {
                        "id": res.user.id,
                        "email": res.user.email,
                        "full_name": full_name or email.split("@")[0].capitalize()
                    },
                    "session": session
                }
            return {"success": False, "error": "Failed to create account. Please try again."}
        except Exception as e:
            err_msg = str(e)
            if "User already registered" in err_msg or "already_exists" in err_msg:
                err_msg = "An account with this email already exists. Please sign in instead."
            return {"success": False, "error": err_msg}

    def sign_in(self, email: str, password: str) -> Dict[str, Any]:
        if not self.is_configured():
            return {"success": False, "error": "Supabase is not configured. Please set SUPABASE_URL and SUPABASE_ANON_KEY in .env."}
        try:
            res = self.client.auth.sign_in_with_password({
                "email": email,
                "password": password
            })
            if res and hasattr(res, "user") and res.user:
                session = getattr(res, "session", None)
                user_metadata = getattr(res.user, "user_metadata", {}) or {}
                full_name = user_metadata.get("full_name") or email.split("@")[0].capitalize()
                return {
                    "success": True,
                    "user": {
                        "id": res.user.id,
                        "email": res.user.email,
                        "full_name": full_name
                    },
                    "access_token": getattr(session, "access_token", None) if session else None,
                    "session": session
                }
            return {"success": False, "error": "Invalid email or password. Please try again."}
        except Exception as e:
            err_msg = str(e)
            if "Invalid login credentials" in err_msg or "invalid_credentials" in err_msg:
                err_msg = "Invalid email or password. Please check your credentials."
            elif "Email not confirmed" in err_msg:
                return {"success": False, "error": "Email not confirmed. Please check your inbox for verification link.", "requires_confirmation": True}
            return {"success": False, "error": err_msg}

    def sign_out(self) -> Dict[str, Any]:
        if not self.is_configured():
            return {"success": True}
        try:
            self.client.auth.sign_out()
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    def sign_in_with_google(self, redirect_to: str = "http://localhost:5173") -> Dict[str, Any]:
        if not self.is_configured():
            return {"success": False, "error": "Supabase is not configured."}
        try:
            res = self.client.auth.sign_in_with_oauth({
                "provider": "google",
                "options": {
                    "redirect_to": redirect_to
                }
            })
            if hasattr(res, "url") and res.url:
                return {"success": True, "url": res.url}
            return {"success": False, "error": "Could not generate Google login URL."}
        except Exception as e:
            return {"success": False, "error": str(e)}

    def exchange_code_for_session(self, auth_code: str) -> Dict[str, Any]:
        if not self.is_configured():
            return {"success": False, "error": "Supabase is not configured."}
        try:
            res = self.client.auth.exchange_code_for_session({"auth_code": auth_code})
            if res and hasattr(res, "user") and res.user:
                user_metadata = getattr(res.user, "user_metadata", {}) or {}
                full_name = user_metadata.get("full_name") or user_metadata.get("name") or res.user.email.split("@")[0].capitalize()
                avatar_url = user_metadata.get("avatar_url") or user_metadata.get("picture") or ""
                return {
                    "success": True,
                    "user": {
                        "id": res.user.id,
                        "email": res.user.email,
                        "full_name": full_name,
                        "avatar_url": avatar_url
                    },
                    "session": getattr(res, "session", None)
                }
            return {"success": False, "error": "Failed to exchange authorization code."}
        except Exception as e:
            return {"success": False, "error": str(e)}

    # ================= PROFILES =================

    def get_profile(self, user_id: str) -> Optional[Dict[str, Any]]:
        if not self.is_configured() or not user_id:
            return None
        try:
            res = self.client.table("profiles").select("*").eq("id", user_id).execute()
            if hasattr(res, "data") and res.data:
                return res.data[0]
            return None
        except Exception as e:
            print(f"[SupabaseManager] get_profile error: {e}")
            return None

    # ================= SUPABASE STORAGE =================

    def upload_file_to_storage(self, user_id: str, source_name: str, file_bytes: bytes) -> Optional[str]:
        if not self.is_configured() or not user_id:
            return None
        try:
            path = f"{user_id}/{source_name}"
            try:
                self.client.storage.from_("documents").remove([path])
            except Exception:
                pass
            
            import mimetypes
            content_type, _ = mimetypes.guess_type(source_name)
            content_type = content_type or "application/octet-stream"
            
            self.client.storage.from_("documents").upload(
                path=path,
                file=file_bytes,
                file_options={"content-type": content_type, "upsert": "true"}
            )
            return path
        except Exception as e:
            print(f"[SupabaseManager] upload_file_to_storage error: {e}")
            return None

    def delete_file_from_storage(self, user_id: str, source_name: str) -> bool:
        if not self.is_configured() or not user_id:
            return False
        try:
            path = f"{user_id}/{source_name}"
            self.client.storage.from_("documents").remove([path])
            return True
        except Exception as e:
            print(f"[SupabaseManager] delete_file_from_storage error: {e}")
            return False

    # ================= DOCUMENTS =================

    def save_document(self, user_id: str, source_name: str, file_name: str, file_size: int = 0, chunk_count: int = 0, storage_path: str = None) -> bool:
        if not self.is_configured() or not user_id:
            return False
        try:
            data = {
                "user_id": user_id,
                "source_name": source_name,
                "file_name": file_name,
                "file_size": file_size,
                "chunk_count": chunk_count,
                "storage_path": storage_path or f"{user_id}/{source_name}"
            }
            self.client.table("user_documents").upsert(data, on_conflict="user_id, source_name").execute()
            return True
        except Exception as e:
            print(f"[SupabaseManager] save_document error: {e}")
            return False

    def delete_user_document(self, user_id: str, source_name: str) -> bool:
        if not self.is_configured() or not user_id:
            return False
        try:
            self.delete_file_from_storage(user_id, source_name)
            self.delete_document_chunks(user_id, source_name)
            self.client.table("user_documents").delete().eq("user_id", user_id).eq("source_name", source_name).execute()
            self.client.table("user_summaries").delete().eq("user_id", user_id).eq("source_name", source_name).execute()
            self.client.table("user_flashcards").delete().eq("user_id", user_id).eq("source_name", source_name).execute()
            return True
        except Exception as e:
            print(f"[SupabaseManager] delete_user_document error: {e}")
            return False

    def get_user_documents(self, user_id: str) -> List[Dict[str, Any]]:
        if not self.is_configured() or not user_id:
            return []
        try:
            res = self.client.table("user_documents").select("*").eq("user_id", user_id).order("created_at", desc=True).execute()
            return getattr(res, "data", []) or []
        except Exception as e:
            print(f"[SupabaseManager] get_user_documents error: {e}")
            return []

    # ================= PGVECTOR DOCUMENT CHUNKS =================

    def save_document_chunks(self, user_id: str, chunks: List[Dict[str, Any]]) -> bool:
        """Saves or updates document vector chunks in Supabase pgvector table in batches."""
        if not self.is_configured() or not user_id or not chunks:
            return False
        try:
            batch_size = 50
            for i in range(0, len(chunks), batch_size):
                batch = chunks[i:i + batch_size]
                self.client.table("document_chunks").upsert(batch, on_conflict="id").execute()
            return True
        except Exception as e:
            print(f"[SupabaseManager] save_document_chunks error: {e}")
            return False

    def delete_document_chunks(self, user_id: str, source_name: str) -> bool:
        """Deletes all vector chunks for a specific document and user."""
        if not self.is_configured() or not user_id:
            return False
        try:
            self.client.table("document_chunks").delete().eq("user_id", user_id).eq("source_file", source_name).execute()
            return True
        except Exception as e:
            print(f"[SupabaseManager] delete_document_chunks error: {e}")
            return False

    def get_document_chunks(self, user_id: str, source_names: Optional[List[str]] = None) -> List[Dict[str, Any]]:
        """Retrieves raw chunks for BM25 keyword indexing and inspection."""
        if not self.is_configured() or not user_id:
            return []
        try:
            query = self.client.table("document_chunks").select("id, content, source_file, chunk_index, page_number, metadata").eq("user_id", user_id)
            if source_names:
                query = query.in_("source_file", source_names)
            res = query.order("chunk_index", desc=False).execute()
            return getattr(res, "data", []) or []
        except Exception as e:
            print(f"[SupabaseManager] get_document_chunks error: {e}")
            return []

    def match_chunks_vector(
        self,
        query_embedding: List[float],
        user_id: str,
        source_names: Optional[List[str]] = None,
        match_count: int = 8
    ) -> List[Dict[str, Any]]:
        """
        Executes pgvector similarity search via Supabase RPC 'match_document_chunks'.
        Falls back to in-memory cosine ranking if the RPC function hasn't been migrated yet.
        """
        if not self.is_configured() or not user_id or not query_embedding:
            return []

        # 1. Try Supabase RPC match_document_chunks
        try:
            params = {
                "query_embedding": query_embedding,
                "match_count": match_count,
                "filter_user_id": user_id,
                "filter_source_names": source_names if source_names else None
            }
            res = self.client.rpc("match_document_chunks", params).execute()
            if hasattr(res, "data") and res.data:
                return res.data
        except Exception as e:
            print(f"[SupabaseManager] RPC match_document_chunks notice: {e}. Using fast fallback ranking...")

        # 2. Resilient fallback: fetch chunks and compute cosine similarity in Python
        try:
            query = self.client.table("document_chunks").select("id, content, source_file, chunk_index, page_number, metadata, embedding").eq("user_id", user_id)
            if source_names:
                query = query.in_("source_file", source_names)
            res = query.execute()
            rows = getattr(res, "data", []) or []
            if not rows:
                return []

            import math
            def cosine_sim(a: List[float], b: List[float]) -> float:
                if not a or not b or len(a) != len(b):
                    return 0.0
                dot = sum(x * y for x, y in zip(a, b))
                norm_a = math.sqrt(sum(x * x for x in a))
                norm_b = math.sqrt(sum(y * y for y in b))
                if norm_a == 0 or norm_b == 0:
                    return 0.0
                return dot / (norm_a * norm_b)

            scored = []
            for r in rows:
                emb = r.get("embedding")
                if isinstance(emb, str):
                    try:
                        emb = [float(x.strip()) for x in emb.strip("[]()").split(",") if x.strip()]
                    except Exception:
                        emb = []
                score = cosine_sim(query_embedding, emb) if emb else 0.0
                scored.append({
                    "id": r.get("id"),
                    "content": r.get("content", ""),
                    "source_file": r.get("source_file", ""),
                    "chunk_index": r.get("chunk_index", 0),
                    "page_number": r.get("page_number", 1),
                    "metadata": r.get("metadata", {}),
                    "similarity": score
                })

            scored.sort(key=lambda x: x["similarity"], reverse=True)
            return scored[:match_count]
        except Exception as e:
            print(f"[SupabaseManager] Fallback match_chunks_vector error: {e}")
            return []

    # ================= SUMMARIES =================

    def save_summary(self, user_id: str, source_name: str, summary_text: str) -> bool:
        if not self.is_configured() or not user_id:
            return False
        try:
            data = {
                "user_id": user_id,
                "source_name": source_name,
                "summary_text": summary_text
            }
            self.client.table("user_summaries").upsert(data, on_conflict="user_id, source_name").execute()
            return True
        except Exception as e:
            print(f"[SupabaseManager] save_summary error: {e}")
            return False

    def get_user_summaries(self, user_id: str, source_name: str = None) -> List[Dict[str, Any]]:
        if not self.is_configured() or not user_id:
            return []
        try:
            query = self.client.table("user_summaries").select("*").eq("user_id", user_id)
            if source_name:
                query = query.eq("source_name", source_name)
            res = query.execute()
            return getattr(res, "data", []) or []
        except Exception as e:
            print(f"[SupabaseManager] get_user_summaries error: {e}")
            return []

    # ================= FLASHCARDS =================

    def save_flashcards(self, user_id: str, source_name: str, flashcards: List[Dict[str, str]], is_ai_generated: bool = True) -> bool:
        if not self.is_configured() or not user_id or not flashcards:
            return False
        try:
            records = [
                {
                    "user_id": user_id,
                    "source_name": source_name,
                    "question": card.get("question", ""),
                    "answer": card.get("answer", ""),
                    "is_ai_generated": is_ai_generated
                }
                for card in flashcards
            ]
            self.client.table("user_flashcards").insert(records).execute()
            return True
        except Exception as e:
            print(f"[SupabaseManager] save_flashcards error: {e}")
            return False

    def get_user_flashcards(self, user_id: str, source_name: str = None) -> List[Dict[str, Any]]:
        if not self.is_configured() or not user_id:
            return []
        try:
            query = self.client.table("user_flashcards").select("*").eq("user_id", user_id)
            if source_name:
                query = query.eq("source_name", source_name)
            res = query.order("created_at", desc=False).execute()
            return getattr(res, "data", []) or []
        except Exception as e:
            print(f"[SupabaseManager] get_user_flashcards error: {e}")
            return []

    # ================= CHAT HISTORY =================

    def save_chat_message(self, user_id: str, thread_id: str, role: str, content: str, source_names: List[str] = None) -> bool:
        if not self.is_configured() or not user_id:
            return False
        try:
            data = {
                "user_id": user_id,
                "thread_id": thread_id,
                "role": role,
                "content": content,
                "source_names": source_names or []
            }
            self.client.table("user_chat_messages").insert(data).execute()
            return True
        except Exception as e:
            print(f"[SupabaseManager] save_chat_message error: {e}")
            return False

    def get_chat_history(self, user_id: str, thread_id: str) -> List[Dict[str, Any]]:
        if not self.is_configured() or not user_id:
            return []
        try:
            res = self.client.table("user_chat_messages").select("*").eq("user_id", user_id).eq("thread_id", thread_id).order("created_at", desc=False).execute()
            return getattr(res, "data", []) or []
        except Exception as e:
            print(f"[SupabaseManager] get_chat_history error: {e}")
            return []

    def delete_user_chat_history(self, user_id: str, thread_id: str) -> bool:
        if not self.is_configured() or not user_id or not thread_id:
            return False
        try:
            self.client.table("user_chat_messages").delete().eq("user_id", user_id).eq("thread_id", thread_id).execute()
            return True
        except Exception as e:
            print(f"[SupabaseManager] delete_user_chat_history error: {e}")
            return False

    def delete_user_flashcards(self, user_id: str, source_name: str) -> bool:
        if not self.is_configured() or not user_id:
            return False
        try:
            query = self.client.table("user_flashcards").delete().eq("user_id", user_id)
            if source_name:
                query = query.eq("source_name", source_name)
            query.execute()
            return True
        except Exception as e:
            print(f"[SupabaseManager] delete_user_flashcards error: {e}")
            return False

    def delete_user_summary(self, user_id: str, source_name: str) -> bool:
        if not self.is_configured() or not user_id:
            return False
        try:
            self.client.table("user_summaries").delete().eq("user_id", user_id).eq("source_name", source_name).execute()
            return True
        except Exception as e:
            print(f"[SupabaseManager] delete_user_summary error: {e}")
            return False

    def reset_password_for_email(self, email: str, redirect_to: str = "http://localhost:5173") -> Dict[str, Any]:
        if not self.is_configured():
            return {"success": False, "error": "Supabase not configured"}
        try:
            self.client.auth.reset_password_for_email(email.strip(), {"redirect_to": redirect_to})
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}


# Global singleton instance with exception protection
try:
    supabase_manager = SupabaseManager()
except Exception as _e:
    print(f"[supabase_client] Error instantiating SupabaseManager: {_e}")
    supabase_manager = SupabaseManager(url="", key="")
