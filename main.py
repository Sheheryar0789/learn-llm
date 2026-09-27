from backend.shared_resource import embedding_model # resource from backend
from backend.orchestrator import Orchestrator   # resource from backend
from backend.ingestor import Ingestor
from backend.db import (
    is_db_connected, auth_sign_in, auth_sign_up, auth_sign_out,
    auth_sign_in_google, auth_exchange_code, get_user_profile,
    upload_user_file, sync_document, purge_user_document,
    sync_summary, sync_flashcards, sync_chat_message,
    fetch_user_documents, fetch_user_summaries, fetch_user_flashcards
)
from openrouter.errors import TooManyRequestsResponseError # openrouter error catch
from pathlib import Path #for paths
import streamlit as st # ui engine
import uuid # for giving a unique id
from langchain_chroma import Chroma #vector database

st.set_page_config(page_title="Learning Tutor", page_icon="🎓", layout="wide")

MAX_FILES_PER_SESSION = 10

# ================= SESSION STATE & AUTO RESTORE =================
if "user" not in st.session_state:
    st.session_state.user = None

# 1. Handle OAuth redirect code
if "code" in st.query_params:
    auth_code = st.query_params.get("code")
    if auth_code:
        res = auth_exchange_code(auth_code)
        if res.get("success"):
            st.session_state.user = res["user"]
            st.query_params["user_id"] = res["user"]["id"]
            st.query_params.clear()
            st.query_params["user_id"] = res["user"]["id"]
            st.rerun()

# 2. Auto-restore session from URL query param across page refreshes
if st.session_state.user is None and "user_id" in st.query_params:
    saved_user_id = st.query_params.get("user_id")
    if saved_user_id:
        profile = get_user_profile(saved_user_id)
        if profile:
            st.session_state.user = {
                "id": profile.get("id"),
                "email": profile.get("email"),
                "full_name": profile.get("full_name", profile.get("email", "").split("@")[0])
            }

def get_existing_sources(user_id: str, persist_directory="./chroma_db"):
    """Fetches uploaded sources scoped strictly to the current user."""
    if not user_id or user_id == "guest":
        return []
    sources = set()
    
    # Fetch from Supabase
    docs = fetch_user_documents(user_id)
    for d in docs:
        if "source_name" in d:
            sources.add(d["source_name"])

    # Fetch from Chroma vector store
    try:
        store = Chroma(persist_directory=persist_directory, embedding_function=embedding_model)
        filter_where = {"user_id": user_id}
        all_metadata = store.get(where=filter_where).get("metadatas", [])
        for m in all_metadata:
            if "source_file" in m:
                sources.add(m["source_file"])
    except Exception as e:
        pass

    return sorted(sources)

# ================= SIDEBAR AUTHENTICATION & MODEL STATUS =================
with st.sidebar:
    st.title("👤 User Account")
    
    db_status = is_db_connected()
    if db_status:
        st.caption("🟢 Supabase Connected")
    else:
        st.caption("🔴 Authentication Required (Configure Supabase in `.env`)")

    st.caption("🤖 Model: **Gemini 2.5 Flash** (Primary) ➔ **Qwen 3.8-27B** (Auto Fallback)")
    st.divider()

    if st.session_state.user:
        st.success(f"Welcome, **{st.session_state.user.get('full_name', 'User')}**!")
        st.text(f"Email: {st.session_state.user.get('email')}")
        if st.button("Log Out"):
            auth_sign_out()
            st.session_state.user = None
            st.query_params.clear()
            if "orch" in st.session_state:
                del st.session_state["orch"]
            st.rerun()
    else:
        if db_status:
            # Google OAuth Quick Button
            g_res = auth_sign_in_google(redirect_to="http://localhost:8501")
            if g_res.get("success") and g_res.get("url"):
                st.link_button("🌐 Continue with Google", g_res["url"], use_container_width=True)
                st.divider()

            auth_tab1, auth_tab2 = st.tabs(["Log In", "Sign Up"])
            
            with auth_tab1:
                with st.form("login_form"):
                    email = st.text_input("Email", key="login_email")
                    password = st.text_input("Password", type="password", key="login_pass")
                    login_btn = st.form_submit_button("Log In")
                    if login_btn:
                        res = auth_sign_in(email, password)
                        if res.get("success"):
                            st.session_state.user = res["user"]
                            st.query_params["user_id"] = res["user"]["id"]
                            st.success("Logged in successfully!")
                            st.rerun()
                        else:
                            st.error(res.get("error", "Login failed."))
            
            with auth_tab2:
                with st.form("signup_form"):
                    full_name = st.text_input("Full Name", key="signup_name")
                    email = st.text_input("Email", key="signup_email")
                    password = st.text_input("Password", type="password", key="signup_pass")
                    signup_btn = st.form_submit_button("Sign Up")
                    if signup_btn:
                        res = auth_sign_up(email, password, full_name)
                        if res.get("success"):
                            st.session_state.user = res["user"]
                            st.query_params["user_id"] = res["user"]["id"]
                            st.success("Account created successfully!")
                            st.rerun()
                        else:
                            st.error(res.get("error", "Sign up failed."))
        else:
            st.info("To enable authentication & cloud backup, add `SUPABASE_URL` and `SUPABASE_ANON_KEY` to your `.env` file and run `supabase/schema.sql` in your Supabase project.")

st.title("🎓 Learning Tutor — Study Assistant")

if not st.session_state.user:
    st.info("🔒 Please sign in or create an account in the sidebar to access your documents and start a study session.")
    st.stop()

current_user_id = st.session_state.user["id"]

# ================= DOCUMENT SELECTION / UPLOAD =================
if "orch" not in st.session_state:

    existing_sources = get_existing_sources(user_id=current_user_id)
    choice = st.radio("Start from:", ["Upload a new PDF", "Use an existing document"])

    if choice == "Use an existing document" and existing_sources:
        selected = st.multiselect(
            f"Choose document(s) (Max {MAX_FILES_PER_SESSION})",
            existing_sources,
            max_selections=MAX_FILES_PER_SESSION
        )

        if st.button("Start session") and selected:
            orch = Orchestrator(source_names=selected, user_id=current_user_id)
            try:
                with st.spinner("Summarizing documents..."):
                    orch.summarize_all()
                    
                    # Sync summaries to Supabase if logged in
                    if st.session_state.user:
                        for src, sum_text in orch.summaries.items():
                            sync_summary(current_user_id, src, sum_text)

            except Exception as e:
                st.error(f"Error during summarization: {e}")
                st.stop()
                
            st.session_state.orch = orch
            st.session_state.chat_history = []
            st.session_state.thread_id = str(uuid.uuid4())
            st.rerun()

    elif choice == "Upload a new PDF":
        uploaded_files = st.file_uploader(
            f"Upload PDF document(s) (Up to {MAX_FILES_PER_SESSION} files per session)",
            type="pdf",
            accept_multiple_files=True
        )
        if uploaded_files:
            if len(uploaded_files) > MAX_FILES_PER_SESSION:
                st.error(f"Upload limit exceeded: You can only upload up to {MAX_FILES_PER_SESSION} files per session.")
            else:
                source_names = []
                save_paths = []

                for uploaded_file in uploaded_files:
                    source_name = uploaded_file.name
                    file_bytes = uploaded_file.getbuffer()
                    save_path = Path("./docs") / source_name
                    save_path.parent.mkdir(exist_ok=True)
                    
                    with open(save_path, "wb") as f:
                        f.write(file_bytes)
                    
                    # Upload to Supabase Storage & clean old records if logged in
                    if st.session_state.user:
                        purge_user_document(current_user_id, source_name)
                        storage_path = upload_user_file(current_user_id, source_name, bytes(file_bytes))
                    
                    # Clean previous vector store chunks for this document
                    Ingestor.delete_document_chunks(source_name, user_id=current_user_id)

                    source_names.append(source_name)
                    save_paths.append(save_path)

                if st.button("Start session"):
                    with st.spinner("Ingesting & indexing documents..."):
                        # Ingest each document with user_id scoping
                        for p in save_paths:
                            Orchestrator(path=p, user_id=current_user_id)
                        
                        orch = Orchestrator(source_names=source_names, user_id=current_user_id)

                    try:
                        with st.spinner("Generating detailed study summaries..."):
                            orch.summarize_all()

                            # Sync summaries & doc metadata to Supabase if logged in
                            if st.session_state.user:
                                for src, sum_text in orch.summaries.items():
                                    sync_summary(current_user_id, src, sum_text)
                                    sync_document(current_user_id, src, src, chunk_count=len(orch.retriever.get_all_chunks(src)))

                    except Exception as e:
                        st.error(f"Error during summarization: {e}")
                        st.stop()

                    st.session_state.orch = orch
                    st.session_state.chat_history = []
                    st.session_state.thread_id = str(uuid.uuid4())
                    st.rerun()

# ================= ACTIVE SESSION TABS =================
else:
    tab_summary, tab_chat, tab_flashcards = st.tabs(["Summary", "Ask the Tutor", "Flashcards"])

    with tab_summary:
        for source_name, summary in st.session_state.orch.summaries.items():
            st.subheader(source_name)
            st.markdown(summary)

    with tab_chat:
        for role, content in st.session_state.chat_history:
            with st.chat_message(role):
                st.write(content)

        user_input = st.chat_input("Ask a question about your document")
        if user_input:
            if user_input.strip().lower() == "/new":
                del st.session_state["orch"]
                del st.session_state["chat_history"]
                del st.session_state["thread_id"]
                if "flashcards" in st.session_state:
                    del st.session_state["flashcards"]
                st.rerun()
            else:
                st.session_state.chat_history.append(("user", user_input))
                if st.session_state.user:
                    sync_chat_message(
                        current_user_id,
                        st.session_state.thread_id,
                        "user",
                        user_input,
                        st.session_state.orch.retriever.source_names
                    )

                with st.chat_message("user"):
                    st.write(user_input)

                config = {"configurable": {"thread_id": st.session_state.thread_id}}

                with st.chat_message("assistant"):
                    def token_generator():
                        for msg_chunk, metadata in st.session_state.orch.app.stream(
                            {"messages": [("user", user_input)], "retrieved_chunks": []},
                            config=config,
                            stream_mode="messages"
                        ):
                            if msg_chunk.content and metadata.get("langgraph_node") == 'generate':
                                yield msg_chunk.content

                    response_text = st.write_stream(token_generator)

                st.session_state.chat_history.append(("assistant", response_text))
                if st.session_state.user:
                    sync_chat_message(
                        current_user_id,
                        st.session_state.thread_id,
                        "assistant",
                        response_text,
                        st.session_state.orch.retriever.source_names
                    )

    with tab_flashcards:
        doc_choice = st.selectbox(
            "Choose a document",
            st.session_state.orch.retriever.source_names,
            key="flashcard_doc_choice"
        )
        n_cards = st.slider("Number of flashcards", min_value=3, max_value=15, value=8)

        if st.button("Generate flashcards"):
            with st.spinner("Generating flashcards..."):
                cards = st.session_state.orch.make_flashcards(doc_choice, n=n_cards)
                st.session_state.flashcards = cards  # persist across reruns

                # Sync flashcards to Supabase if logged in
                if st.session_state.user:
                    cards_dict = [{"question": c.question, "answer": c.answer} for c in cards]
                    sync_flashcards(current_user_id, doc_choice, cards_dict, is_ai_generated=True)

        if "flashcards" in st.session_state:
            for i, card in enumerate(st.session_state.flashcards, 1):
                with st.expander(f"Q{i}: {card.question}"):
                    st.write(card.answer)