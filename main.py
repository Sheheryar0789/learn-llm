from backend.shared_resource import embedding_model
from backend.orchestrator import Orchestrator
from langchain_core.runnables import RunnableConfig
from openrouter.errors import TooManyRequestsResponseError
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
            orch = Orchestrator(source_names=selected)  # no path needed
            try:
                with st.spinner("Summarizing documents..."):
                    orch.summarize_all()
            except TooManyRequestsResponseError:
                st.error(
                    "You've hit OpenRouter's free-tier daily request limit. "
                    "Try again tomorrow, switch to a different model, or add credits "
                    "to your OpenRouter account to unlock a higher limit."
                )
                st.stop()
                
            st.session_state.orch = orch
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
                    orch = Orchestrator(source_names=source_names)
                try:
                    with st.spinner("Summarizing documents..."):
                        orch.summarize_all()
                except TooManyRequestsResponseError:
                    st.error(
                        "You've hit OpenRouter's free-tier daily request limit. "
                        "Try again tomorrow, switch to a different model, or add credits "
                        "to your OpenRouter account to unlock a higher limit."
                    )
                    st.stop()

                st.session_state.orch = orch
                st.session_state.chat_history = []
                st.session_state.thread_id = str(uuid.uuid4())
                st.rerun()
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

        if "flashcards" in st.session_state:
            for i, card in enumerate(st.session_state.flashcards, 1):
                with st.expander(f"Q{i}: {card.question}"):
                    st.write(card.answer)