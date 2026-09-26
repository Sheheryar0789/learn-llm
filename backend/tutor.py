from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from backend.llm_factory import FallbackLLM, get_llm
import os
from dotenv import load_dotenv

load_dotenv()

SYSTEM_PROMPT = """You are an expert tutor helping a student learn from their study material.
Answer using ONLY the context below.

Rules:
- If the context doesn't answer the question, say so instead of guessing.
- Cite the source/page when possible.
- Don't provide the answer right away. Guide the student so they learn step-by-step.
- If the student explicitly asks for the direct answer, give it clearly.
- Do NOT use emojis or flashy icons in your responses. Maintain a clean, academic tone.

Context:
{context}
"""

class Tutor:
    def __init__(self, model: str = None, temperature: float = 0.4) -> None:
        self.llm = get_llm(temperature=temperature, max_tokens=1536)
        self.prompt = ChatPromptTemplate.from_messages([
            ("system", SYSTEM_PROMPT),
            MessagesPlaceholder("messages")
        ])

    def _format_context(self, docs):
        parts = []
        for d in docs:
            source = d.metadata.get("source_file", "unknown")
            page = d.metadata.get("page", "?")
            parts.append(f"[{source}, page {page}]\n{d.page_content}")
        return "\n\n".join(parts)

    def answer(self, messages, retrieved_chunks):
        context = self._format_context(retrieved_chunks)
        chain = self.prompt | self.llm
        response = chain.invoke({"messages": messages, "context": context})
        return response

    def stream_answer(self, messages, retrieve_chunks):
        context = self._format_context(retrieve_chunks)
        chain = self.prompt | self.llm
        return chain.stream({"messages": messages, "context": context})
