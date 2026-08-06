from backend.shared_resource import embedding_model
from backend.orchestrator import Orchestrator
from langchain_core.runnables import RunnableConfig
from pathlib import Path
import streamlit as st
import uuid
from langchain_chroma import Chroma

def get_existing_sources(persist_directory="./chroma_db"):
    store = Chroma(persist_directory=persist_directory, embedding_function=embedding_model)
    all_metadata = store.get()["metadatas"]
    return sorted(set(m["source_file"] for m in all_metadata if "source_file" in m))

st.title("Learning Tutor")

if "orch" not in st.session_state:

    existing_sources = get_existing_sources() #helper
    choice = st.radio("Start from:", ["Upload a new PDF", "Use an existing document"])

    if choice == "Use an existing document" and existing_sources:
        selected = st.multiselect("choose a documents", existing_sources)

        if st.button("Start session") and selected:
            st.session_state.orch = Orchestrator(source_names=selected)  # no path needed
            with st.spinner("Summarizing documents..."):
                    st.session_state.orch.summarize_all()
            st.session_state.chat_history = []
            st.session_state.thread_id = str(uuid.uuid4())
            st.rerun()

    elif choice == "Upload a new PDF":
        uploaded_files = st.file_uploader("Upload a pdf", type="pdf", accept_multiple_files=True)
        if uploaded_files:
            source_names = []
            save_paths = []

            for uploaded_file in uploaded_files:
                save_path = Path("./docs") / uploaded_file.name
                save_path.parent.mkdir(exist_ok=True)
                with open(save_path, "wb") as f:
                    f.write(uploaded_file.getbuffer())
                source_names.append(uploaded_file.name)
                save_paths.append(save_path)

            if st.button("Start session"):
                with st.spinner("Ingesting documents..."):
                    # ingest each one individually first, then reconnect with all source_names
                    for p in save_paths:
                        Orchestrator(path=p)  # triggers ingestion as a side effect
                    st.session_state.orch = Orchestrator(source_names=source_names)

                with st.spinner("Summarizing documents..."):
                    st.session_state.orch.summarize_all()
                st.session_state.chat_history = []
                st.session_state.thread_id = str(uuid.uuid4())
                st.rerun()
else:
    
    tab_summary, tab_chat = st.tabs(["Summary", "Ask the Tutor"])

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
                st.rerun()
            else:
                st.session_state.chat_history.append(("user", user_input))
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
