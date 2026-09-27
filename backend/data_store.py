import json
import uuid
import re
import hashlib
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional, Any, Tuple

DATA_FILE = Path(__file__).parent / "store.json"

DEFAULT_STORE = {
    "folders": {},   # user_id -> [ {id, name, is_default, created_at} ]
    "sessions": {},  # user_id -> [ {id, title, folder_id, source_names, created_at, updated_at, thread_id, summaries} ]
    "metrics": {},   # user_id -> {flashcards_reviewed: int, flashcards_created: int, quizzes_completed: int}
    "profiles": {},  # user_id -> {full_name: str, avatar_url: str}
    "users": {}      # email -> {id, email, password, full_name, created_at}
}

class DataStore:
    def __init__(self, file_path: Path = DATA_FILE):
        self.file_path = file_path
        self._data = self._load()

    def _load(self) -> Dict[str, Any]:
        if self.file_path.exists():
            try:
                with open(self.file_path, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    for k in DEFAULT_STORE:
                        if k not in data:
                            data[k] = {}
                    return data
            except Exception as e:
                print(f"[DataStore] Error loading data file: {e}")
        return json.loads(json.dumps(DEFAULT_STORE))

    def _save(self):
        try:
            with open(self.file_path, "w", encoding="utf-8") as f:
                json.dump(self._data, f, indent=2, ensure_ascii=False)
        except Exception as e:
            print(f"[DataStore] Error saving data file: {e}")

    # ================= FOLDERS =================

    def get_folders(self, user_id: str) -> List[Dict[str, Any]]:
        if not user_id or user_id == "guest":
            raise ValueError("user_id is required and cannot be guest.")
        user_folders = self._data["folders"].get(user_id, [])
        # Ensure Default folder always exists as the first folder
        has_default = any(f.get("id") == "default" or f.get("name") == "Default" for f in user_folders)
        if not has_default:
            default_folder = {
                "id": "default",
                "name": "Default",
                "is_default": True,
                "created_at": datetime.now(timezone.utc).isoformat()
            }
            user_folders = [default_folder] + user_folders
            self._data["folders"][user_id] = user_folders
            self._save()
        return user_folders

    def create_folder(self, user_id: str, name: str) -> Dict[str, Any]:
        folders = self.get_folders(user_id)
        clean_name = name.strip()
        folder_id = str(uuid.uuid4())
        new_folder = {
            "id": folder_id,
            "name": clean_name,
            "is_default": False,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        folders.append(new_folder)
        self._data["folders"][user_id] = folders
        self._save()
        return new_folder

    def rename_folder(self, user_id: str, folder_id: str, new_name: str) -> Optional[Dict[str, Any]]:
        folders = self.get_folders(user_id)
        for f in folders:
            if f["id"] == folder_id:
                if f.get("is_default"):
                    # Can't rename default system folder
                    return f
                f["name"] = new_name.strip()
                self._save()
                return f
        return None

    def delete_folder(self, user_id: str, folder_id: str) -> Dict[str, Any]:
        """
        Cascade deletes the folder and all sessions contained inside it.
        Default folder cannot be deleted.
        """
        if folder_id == "default":
            raise ValueError("The root 'Default' folder cannot be deleted.")

        folders = self.get_folders(user_id)
        target_folder = next((f for f in folders if f["id"] == folder_id), None)
        if not target_folder:
            return {"success": False, "error": "Folder not found"}

        # Filter out this folder
        self._data["folders"][user_id] = [f for f in folders if f["id"] != folder_id]

        # Cascade-delete all sessions belonging to this folder
        user_sessions = self._data["sessions"].get(user_id, [])
        deleted_sessions = [s for s in user_sessions if s.get("folder_id") == folder_id]
        remaining_sessions = [s for s in user_sessions if s.get("folder_id") != folder_id]
        self._data["sessions"][user_id] = remaining_sessions

        self._save()
        return {
            "success": True,
            "deleted_folder_id": folder_id,
            "deleted_sessions_count": len(deleted_sessions),
            "deleted_session_ids": [s["id"] for s in deleted_sessions]
        }

    # ================= SESSIONS =================

    def get_sessions(self, user_id: str) -> List[Dict[str, Any]]:
        if not user_id or user_id == "guest":
            raise ValueError("user_id is required and cannot be guest.")
        sessions = self._data["sessions"].get(user_id, [])
        folders = {f["id"]: f["name"] for f in self.get_folders(user_id)}
        
        # Enrich sessions with current folder name
        for s in sessions:
            f_id = s.get("folder_id", "default")
            s["folder_name"] = folders.get(f_id, "Default")
            if "source_names" not in s:
                s["source_names"] = [s.get("source_name")] if s.get("source_name") else []
        return sorted(sessions, key=lambda x: x.get("updated_at", x.get("created_at", "")), reverse=True)

    def get_session(self, user_id: str, session_id: str) -> Optional[Dict[str, Any]]:
        if not user_id or user_id == "guest":
            raise ValueError("user_id is required and cannot be guest.")
        sessions = self.get_sessions(user_id)
        return next((s for s in sessions if s["id"] == session_id), None)

    def create_session(
        self,
        user_id: str,
        title: str,
        folder_id: str = "default",
        source_names: List[str] = None,
        summaries: Dict[str, str] = None,
        thread_id: str = None,
        initial_message: str = None
    ) -> Dict[str, Any]:
        """
        Creates a multi-document session attached to a folder.
        """
        if not user_id or user_id == "guest":
            raise ValueError("user_id is required and cannot be guest.")

        now = datetime.now(timezone.utc).isoformat()
        session_id = str(uuid.uuid4())
        sources = list(source_names or [])
        clean_title = title.strip() if title else (sources[0] if sources else "New Study Session")

        # Validate folder_id
        folders = {f["id"] for f in self.get_folders(user_id)}
        if folder_id not in folders:
            folder_id = "default"

        initial_history = []
        if initial_message:
            initial_history.append({"role": "assistant", "content": initial_message, "created_at": now})
        elif summaries:
            merged = "\n\n---\n\n".join([f"## {src}\n{summary}" for src, summary in summaries.items()])
            init_msg = f"Here is the study summary of your uploaded document(s):\n\n{merged}\n\n**Feel free to ask any question grounded in your document(s)!**"
            initial_history.append({"role": "assistant", "content": init_msg, "created_at": now})

        new_session = {
            "id": session_id,
            "title": clean_title,
            "folder_id": folder_id,
            "source_names": sources,
            "summaries": summaries or {},
            "thread_id": thread_id or str(uuid.uuid4()),
            "created_at": now,
            "updated_at": now,
            "chat_history": initial_history
        }

        user_sessions = self._data["sessions"].get(user_id, [])
        user_sessions.insert(0, new_session)
        self._data["sessions"][user_id] = user_sessions
        self._save()

        # Add folder_name
        folders_map = {f["id"]: f["name"] for f in self.get_folders(user_id)}
        new_session["folder_name"] = folders_map.get(folder_id, "Default")
        return new_session

    def add_chat_message(
        self,
        user_id: str,
        thread_id_or_session_id: str,
        role: str,
        content: str,
        citations: Optional[List[Dict[str, Any]]] = None
    ) -> bool:
        if not user_id or user_id == "guest":
            return False
        user_sessions = self._data["sessions"].get(user_id, [])
        for s in user_sessions:
            if s["id"] == thread_id_or_session_id or s.get("thread_id") == thread_id_or_session_id:
                if "chat_history" not in s or not isinstance(s["chat_history"], list):
                    s["chat_history"] = []
                msg = {
                    "role": role,
                    "content": content,
                    "created_at": datetime.now(timezone.utc).isoformat()
                }
                if citations:
                    msg["citations"] = citations
                s["chat_history"].append(msg)
                s["updated_at"] = datetime.now(timezone.utc).isoformat()
                self._save()
                return True
        return False

    def update_session(
        self,
        user_id: str,
        session_id: str,
        title: Optional[str] = None,
        folder_id: Optional[str] = None,
        summaries: Optional[Dict[str, str]] = None,
        source_names: Optional[List[str]] = None
    ) -> Optional[Dict[str, Any]]:
        if not user_id or user_id == "guest":
            return None
        user_sessions = self._data["sessions"].get(user_id, [])
        for s in user_sessions:
            if s["id"] == session_id:
                if title is not None and title.strip():
                    s["title"] = title.strip()
                if folder_id is not None:
                    # Validate folder
                    folders = {f["id"] for f in self.get_folders(user_id)}
                    if folder_id in folders:
                        s["folder_id"] = folder_id
                if summaries is not None:
                    s["summaries"] = summaries
                if source_names is not None:
                    s["source_names"] = source_names
                s["updated_at"] = datetime.now(timezone.utc).isoformat()
                self._save()

                folders_map = {f["id"]: f["name"] for f in self.get_folders(user_id)}
                s["folder_name"] = folders_map.get(s.get("folder_id", "default"), "Default")
                return s
        return None

    def delete_session(self, user_id: str, session_id: str) -> bool:
        if not user_id or user_id == "guest":
            raise ValueError("user_id is required and cannot be guest.")
        user_sessions = self._data["sessions"].get(user_id, [])
        initial_len = len(user_sessions)
        self._data["sessions"][user_id] = [s for s in user_sessions if s["id"] != session_id]
        if len(self._data["sessions"][user_id]) < initial_len:
            self._save()
            return True
        return False

    # ================= METRICS =================

    def get_metrics(self, user_id: str) -> Dict[str, int]:
        if not user_id or user_id == "guest":
            raise ValueError("user_id is required and cannot be guest.")
        user_metrics = self._data["metrics"].get(user_id, {})
        sessions = self.get_sessions(user_id)
        folders = self.get_folders(user_id)
        cards_created = user_metrics.get("flashcards_created", 0)
        cards_reviewed = user_metrics.get("flashcards_reviewed", 0)
        # Display the higher of created or reviewed so dashboard always reflects user cards
        effective_cards = max(cards_created, cards_reviewed)
        return {
            "total_sessions": len(sessions),
            "total_folders": len(folders),
            "flashcards_reviewed": effective_cards,
            "flashcards_created": cards_created,
            "quizzes_completed": user_metrics.get("quizzes_completed", 0)
        }

    def increment_metric(self, user_id: str, event_type: str, amount: int = 1) -> Dict[str, int]:
        if not user_id or user_id == "guest":
            raise ValueError("user_id is required and cannot be guest.")
        if user_id not in self._data["metrics"]:
            self._data["metrics"][user_id] = {
                "flashcards_reviewed": 0,
                "flashcards_created": 0,
                "quizzes_completed": 0
            }
        user_metrics = self._data["metrics"][user_id]
        if event_type in ["flashcard_reviewed", "flashcards_reviewed"]:
            user_metrics["flashcards_reviewed"] = user_metrics.get("flashcards_reviewed", 0) + amount
        elif event_type in ["flashcard_created", "flashcards_created", "cards_created"]:
            user_metrics["flashcards_created"] = user_metrics.get("flashcards_created", 0) + amount
        elif event_type in ["quiz_completed", "quizzes_completed"]:
            user_metrics["quizzes_completed"] = user_metrics.get("quizzes_completed", 0) + amount
        self._save()
        return self.get_metrics(user_id)

    # ================= PROFILES =================

    def get_profile(self, user_id: str) -> Dict[str, Any]:
        if not user_id or user_id == "guest":
            raise ValueError("user_id is required and cannot be guest.")
        profile = self._data["profiles"].get(user_id, {})
        return {
            "user_id": user_id,
            "full_name": profile.get("full_name", "Student"),
            "avatar_url": profile.get("avatar_url", "")
        }

    def update_profile(self, user_id: str, full_name: Optional[str] = None, avatar_url: Optional[str] = None) -> Dict[str, Any]:
        if not user_id or user_id == "guest":
            raise ValueError("user_id is required and cannot be guest.")
        if user_id not in self._data["profiles"]:
            self._data["profiles"][user_id] = {"full_name": "Student", "avatar_url": ""}
        p = self._data["profiles"][user_id]
        if full_name is not None and full_name.strip():
            p["full_name"] = full_name.strip()
        if avatar_url is not None:
            p["avatar_url"] = avatar_url
        self._save()
        return self.get_profile(user_id)

    # ================= USER AUTH & SECURITY =================

    @staticmethod
    def validate_email_format(email: str) -> bool:
        if not email or not isinstance(email, str):
            return False
        clean = email.strip()
        pattern = r"^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$"
        return bool(re.match(pattern, clean))

    @staticmethod
    def validate_password_strength(password: str) -> Tuple[bool, str]:
        if not password or not isinstance(password, str):
            return False, "Password cannot be empty."
        if len(password) < 8:
            return False, "Password must be at least 8 characters long."
        if not re.search(r"[A-Z]", password):
            return False, "Password must contain at least one uppercase letter (A-Z)."
        if not re.search(r"[a-z]", password):
            return False, "Password must contain at least one lowercase letter (a-z)."
        if not re.search(r"[0-9]", password):
            return False, "Password must contain at least one numeric digit (0-9)."
        if not re.search(r"[!@#$%^&*(),.?\":{}|<>\-_=+~`\[\]/\\]", password):
            return False, "Password must contain at least one special character (!@#$%^&*...)."
        return True, ""

    @staticmethod
    def _hash_password(password: str, salt: Optional[str] = None) -> Tuple[str, str]:
        if not salt:
            salt = uuid.uuid4().hex[:16]
        hashed = hashlib.sha256(f"{salt}:{password}".encode("utf-8")).hexdigest()
        return hashed, salt

    @staticmethod
    def _verify_password(stored_password: str, salt: Optional[str], password_attempt: str) -> bool:
        if not stored_password:
            return False
        if salt:
            hashed = hashlib.sha256(f"{salt}:{password_attempt}".encode("utf-8")).hexdigest()
            return hashed == stored_password
        # Legacy plain-text fallback check for pre-existing records
        return stored_password == password_attempt

    def register_user(self, email: str, password: str, full_name: str = "") -> Dict[str, Any]:
        email_clean = email.strip().lower()
        if not self.validate_email_format(email_clean):
            return {
                "success": False,
                "error": "Please provide a valid email address (e.g. name@example.com)."
            }
        
        is_strong, pass_err = self.validate_password_strength(password)
        if not is_strong:
            return {"success": False, "error": pass_err}

        if email_clean in self._data.get("users", {}):
            return {"success": False, "error": "An account with this email address already exists. Please sign in."}

        user_id = str(uuid.uuid4())
        name = full_name.strip() if full_name and full_name.strip() else email_clean.split("@")[0].capitalize()
        hashed_pw, salt = self._hash_password(password)

        user_record = {
            "id": user_id,
            "email": email_clean,
            "password_hash": hashed_pw,
            "salt": salt,
            "full_name": name,
            "avatar_url": "",
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        if "users" not in self._data:
            self._data["users"] = {}
        self._data["users"][email_clean] = user_record
        
        # User profile
        self.update_profile(user_id, full_name=name)
        
        # Strict user isolation: Initialize only a clean default folder with 0 sessions
        self._data.setdefault("folders", {})[user_id] = [{
            "id": "default",
            "name": "Default",
            "is_default": True,
            "created_at": datetime.now(timezone.utc).isoformat()
        }]
        self._data.setdefault("sessions", {})[user_id] = []
        self._data.setdefault("metrics", {})[user_id] = {
            "flashcards_reviewed": 0,
            "flashcards_created": 0,
            "quizzes_completed": 0
        }
        self._save()

        return {
            "success": True,
            "user": {
                "id": user_id,
                "email": email_clean,
                "full_name": name,
                "avatar_url": ""
            }
        }

    def authenticate_user(self, email: str, password: str) -> Dict[str, Any]:
        email_clean = email.strip().lower()
        if not self.validate_email_format(email_clean):
            return {"success": False, "error": "Invalid email address format."}
        if not password:
            return {"success": False, "error": "Password is required."}

        users = self._data.get("users", {})
        if email_clean not in users:
            return {"success": False, "error": "No account found with this email. Please check your credentials or create an account."}
        
        user_record = users[email_clean]
        stored_hash = user_record.get("password_hash") or user_record.get("password")
        salt = user_record.get("salt")

        if not self._verify_password(stored_hash, salt, password):
            return {"success": False, "error": "Incorrect password. Please verify your credentials and try again."}

        user_id = user_record["id"]
        # Guarantee workspace structures are isolated and exist
        self.get_folders(user_id)
        if user_id not in self._data.get("sessions", {}):
            self._data.setdefault("sessions", {})[user_id] = []
            self._save()

        return {
            "success": True,
            "user": {
                "id": user_id,
                "email": user_record["email"],
                "full_name": user_record.get("full_name", email_clean.split("@")[0]),
                "avatar_url": user_record.get("avatar_url", "")
            }
        }


# Global singleton instance
data_store = DataStore()
