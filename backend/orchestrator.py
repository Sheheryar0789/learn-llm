from typing import TypedDict, Annotated, List, Optional, Dict, Any
from langgraph.graph.message import add_messages
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import MemorySaver
from .flashcard_maker import FlashcardMaker
from .notes_maker import NotesMaker
from .retriever import Retriever
from .summarizer import Summarizer
from .tutor import Tutor
from pathlib import Path


tutor = Tutor()
summarizer = Summarizer()
flashcard_maker = FlashcardMaker()
notes_maker = NotesMaker()


class TutorState(TypedDict):
    messages: Annotated[list, add_messages]
    retrieved_chunks: list
    citations: Optional[list]


class Orchestrator:
    def __init__(self, source_names=None, user_id: str = None, path=None):
        if not user_id or user_id.strip() == "guest":
            raise ValueError("user_id is required and cannot be guest.")
        self.user_id = user_id.strip()
        sources = source_names or ([Path(path).name] if path else [])
        
        self.retriever = Retriever(
            source_names=sources,
            user_id=self.user_id,
            path=path
        )
        self.summaries = {}  # populated by summarize_all()

        def retrieve_node(state: TutorState):
            query = state["messages"][-1].content if hasattr(state["messages"][-1], "content") else str(state["messages"][-1])
            docs = self.retriever.retrieve(query)
            return {"retrieved_chunks": docs}

        def generate_node(state: TutorState):
            query = state["messages"][-1].content if hasattr(state["messages"][-1], "content") else str(state["messages"][-1])
            res = tutor.answer(state["messages"], state["retrieved_chunks"], query=query)
            return {"messages": [res["content"]], "citations": res.get("citations", [])}

        graph = StateGraph(TutorState)
        graph.add_node("retrieve", retrieve_node)
        graph.add_node("generate", generate_node)

        graph.add_edge(START, "retrieve")
        graph.add_edge("retrieve", "generate")
        graph.add_edge("generate", END)

        self.app = graph.compile(checkpointer=MemorySaver())

    def ask(
        self,
        message: str,
        personality: str = "direct",
        search_scope: str = "strict",
        chat_history: list = None
    ) -> Dict[str, Any]:
        """Direct invocation helper for tutor QA with personality and search scope controls."""
        docs = self.retriever.retrieve(message)
        msgs = list(chat_history or [])
        msgs.append(("user", message))
        return tutor.answer(
            messages=msgs,
            retrieved_chunks=docs,
            personality=personality,
            search_scope=search_scope,
            query=message
        )

    def summarize_all(self, style: str = "detailed"):
        for source_name in self.retriever.source_names:
            chunks = self.retriever.get_all_chunks(source_name)
            self.summaries[source_name] = summarizer.summarize(chunks, style=style)
        return self.summaries

    def make_flashcards(self, source_name: str = None, n: int = 10):
        if source_name and source_name in self.summaries:
            summary = self.summaries[source_name]
        elif source_name:
            chunks = self.retriever.get_all_chunks(source_name)
            summary = summarizer.summarize(chunks, style="concise")
        else:
            # Combine summaries from all sources in session
            combined = "\n\n".join(self.summaries.values())
            if not combined:
                all_chunks = []
                for s in self.retriever.source_names:
                    all_chunks.extend(self.retriever.get_all_chunks(s))
                summary = summarizer.summarize(all_chunks[:15], style="concise")
            else:
                summary = combined
        return flashcard_maker.generate_from_summary(summary, n=n)

    def make_notes(self, source_name: str = None, style: str = "comprehensive", focus: str = None) -> str:
        # Normalize source_name - treat 'all' and 'All Documents' as session-wide synthesis
        target_doc = None
        if source_name and str(source_name).strip().lower() not in ("all", "all documents", "all attached documents"):
            target_doc = str(source_name).strip()

        if target_doc:
            if target_doc in self.summaries and self.summaries[target_doc]:
                return notes_maker.generate(self.summaries[target_doc], style=style, focus=focus)
            chunks = self.retriever.get_all_chunks(target_doc)
            if chunks:
                return notes_maker.generate(chunks[:30], style=style, focus=focus)
            # If target doc has no individual chunks, check if session has other summaries
            if self.summaries and any(self.summaries.values()):
                combined = "\n\n---\n\n".join([f"## {s}\n{text}" for s, text in self.summaries.items() if text])
                return notes_maker.generate(combined, style=style, focus=focus)
            return f"No study content found for document '{target_doc}'."

        # Multi-document session synthesis: prefer existing summaries for highest information density
        if self.summaries and any(self.summaries.values()):
            combined = "\n\n---\n\n".join([f"## {s}\n{text}" for s, text in self.summaries.items() if text])
            return notes_maker.generate(combined, style=style, focus=focus)

        # Fallback to retrieved chunks across sources
        all_chunks = []
        for s in self.retriever.source_names:
            all_chunks.extend(self.retriever.get_all_chunks(s))

        if all_chunks:
            return notes_maker.generate(all_chunks[:30], style=style, focus=focus)
        return "No study material found in this session."

