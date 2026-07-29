from typing import TypedDict, Annotated, NotRequired
from langgraph.graph.message import add_messages
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import MemorySaver
from .retriever import Retriever
from .tutor import Tutor

tutor = Tutor(model="inclusionai/ling-3.0-flash:free")
class TutorState(TypedDict):
    messages : Annotated[list, add_messages]
    retrieved_chunks : list


class Orchestrator:
    def __init__(self, source_name=None,path=None):
        
        retriever = Retriever(path=path, source_name=source_name)

        def retrieve_node(state: TutorState):
            query = state["messages"][-1].content
            docs = retriever.retrieve(query)
            return {"retrieved_chunks":docs}

        def generate_node(state: TutorState):
            response = tutor.answer(state["messages"], state["retrieved_chunks"])
            return {"messages" : [response]}


        graph = StateGraph(TutorState)
        graph.add_node("retrieve", retrieve_node)
        graph.add_node("generate", generate_node)

        graph.add_edge(START, "retrieve")
        graph.add_edge("retrieve", "generate")
        graph.add_edge("generate", END)

        self.app = graph.compile(checkpointer=MemorySaver())


