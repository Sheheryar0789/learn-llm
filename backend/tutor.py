#tutor has to generate learning content from the RAG so it needs a prompt, a model, 
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from langchain_openrouter import ChatOpenRouter
import os
from dotenv import load_dotenv

load_dotenv()

SYSTEM_PROMPT = """You are a expert tutor helping a student learn from their study material.
Answer using ONLY the context below.

Rules:
- If the context doesn't answer the question, say so instead of guessing.
- Cite the source/page when possible.
- Don't provide answer right away. let the student come to it.
- If the student explicitly asks for the direct answer, give it

Context:
{context}
"""

class Tutor():
    def __init__(self, model : str, temperature = 0.5) -> None:
        self.llm = ChatOpenRouter(
            model=model,
            temperature=temperature
        )
        self.prompt = ChatPromptTemplate.from_messages([
            ("system", SYSTEM_PROMPT),
            MessagesPlaceholder("messages")
        ])

    def _format_context(self, docs):
        parts=[]
        for d in docs:
            source = d.metadata.get("source_file", "unknown")
            page = d.metadata.get("page", "?")
            parts.append(f"[{source}, page {page}]\n{d.page_content}")
        return "\n\n".join(parts)

    def answer(self, messages, retrieved_chunks):
        context = self._format_context(retrieved_chunks)
        chain = self.prompt | self.llm
        response = chain.invoke({"messages": messages, "context" : context})
        return response

    def stream_answer(self, messages, retrieve_chunks):
        context = self._format_context(retrieve_chunks)
        chain = self.prompt | self.llm
        return chain.stream({"messages": messages, "context": context})
