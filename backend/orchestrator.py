from typing import TypedDict, Annotated, List, Optional
from langgraph.graph.message import add_messages
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import MemorySaver
from .flashcard_maker import FlashcardMaker
from .retriever import Retriever
from .summarizer import Summarizer
from .tutor import Tutor
from pathlib import Path


model_name = "inclusionai/ling-3.0-tiny:free"

tutor = Tutor(model=model_name)
summarizer = Summarizer(model=model_name)
flashcard_maker = FlashcardMaker(model=model_name)


class TutorState(TypedDict):
    messages: Annotated[list, add_messages]
    retrieved_chunks: list


class Orchestrator:
    def __init__(self, source_names=None, user_id: str = "guest", path=None):
        self.user_id = user_id or "guest"
        sources = source_names or ([Path(path).name] if path else [])
        
        self.retriever = Retriever(
            source_names=sources,
            user_id=self.user_id,
            path=path
        )
        self.summaries = {}  # populated by summarize_all()

        def retrieve_node(state: TutorState):
            query = state["messages"][-1].content
            docs = self.retriever.retrieve(query)
            return {"retrieved_chunks": docs}

        def generate_node(state: TutorState):
            response = tutor.answer(state["messages"], state["retrieved_chunks"])
            return {"messages": [response]}

        graph = StateGraph(TutorState)
        graph.add_node("retrieve", retrieve_node)
        graph.add_node("generate", generate_node)

        graph.add_edge(START, "retrieve")
        graph.add_edge("retrieve", "generate")
        graph.add_edge("generate", END)

        self.app = graph.compile(checkpointer=MemorySaver())

    def summarize_all(self):
        for source_name in self.retriever.source_names:
            chunks = self.retriever.get_all_chunks(source_name)
            self.summaries[source_name] = summarizer.summarize(chunks)
        return self.summaries

    def make_flashcards(self, source_name: str, n: int = 8):
        summary = self.summaries.get(source_name)
        if summary is None:
            chunks = self.retriever.get_all_chunks(source_name)
            summary = summarizer.summarize(chunks)
        return flashcard_maker.generate_from_summary(summary, n=n)
