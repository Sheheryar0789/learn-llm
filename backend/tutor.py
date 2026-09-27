from typing import List, Dict, Any, Optional
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from backend.llm_factory import FallbackLLM, get_llm
from backend.web_search import search_web
import os
from dotenv import load_dotenv

load_dotenv()

PERSONALITY_INSTRUCTIONS = {
    "direct": """STYLE GUIDELINE (Direct):
- Be factual, concise, and straight to the answer without preamble or conversational filler.
- State findings clearly with bold emphasis on key facts and terms.
- Provide a direct, well-formulated answer first.
- If the available document context is incomplete or ambiguous, state what is known from the context, and ask targeted clarifying follow-up questions at the end.""",

    "teacher": """STYLE GUIDELINE (Teacher):
- Provide structured, comprehensive, and engaging academic explanations.
- Use intuitive real-world analogies, conceptual breakdowns, and step-by-step reasoning to illuminate complex ideas.
- Provide a thorough, well-formulated answer first.
- If the available document context is incomplete or ambiguous, provide the best grounded explanation possible from the context and conclude with targeted clarifying follow-up questions to prompt deeper inquiry.""",

    "socratic": """STYLE GUIDELINE (Socratic):
- Act as a thoughtful Socratic mentor.
- Provide an initial grounded answer and framework based on available context, then use guided hints, probing queries, and targeted follow-up questions to help the student synthesize the concept themselves.
- If context is missing or partial, clearly explain what the documents state and ask clarifying questions at the end to guide their analytical thinking."""
}

STRICT_GROUNDING = """GROUNDING SCOPE (Strict Document Only):
- Answer ONLY using facts present in the provided Document Context.
- Do NOT perform unnecessary web searches or speculate beyond the provided materials.
- If the document context does not contain the answer, explicitly state: "This information is not covered in your uploaded document(s)."
- Cite source document titles and page numbers (e.g. [ch2.pptx, p. 4]). NEVER output URLs, hyperlinks, or external links."""

HYBRID_GROUNDING = """GROUNDING SCOPE (Document Grounded):
- Prioritize the provided Document Context as the primary authority.
- Only if the document context contains zero relevant facts for the query may external context be referenced.
- When referencing any source, provide ONLY the source title or document name and page number. NEVER output URLs or web hyperlinks."""


class Tutor:
    def __init__(self, model: str = None, temperature: float = 0.3) -> None:
        self.temperature = temperature
        self._llm = None

    @property
    def llm(self):
        if self._llm is None:
            self._llm = get_llm(temperature=self.temperature, max_tokens=4096)
        return self._llm

    def _format_context(self, docs):
        parts = []
        for d in docs:
            source = d.metadata.get("source_file", "unknown")
            page = d.metadata.get("page", d.metadata.get("page_number", "?"))
            parts.append(f"[{source}, page {page}]\n{d.page_content}")
        return "\n\n".join(parts)

    def _build_system_prompt(self, personality: str = "direct", search_scope: str = "strict") -> str:
        persona = PERSONALITY_INSTRUCTIONS.get(personality.lower(), PERSONALITY_INSTRUCTIONS["direct"])
        grounding = HYBRID_GROUNDING if search_scope.lower() == "hybrid" else STRICT_GROUNDING

        return f"""You are Sensei, an expert academic tutor and study assistant.
Maintain a clean, professional academic tone. Do NOT use flashy emojis or excessive decoration.

{grounding}

{persona}

CRITICAL RULES:
1. Provide a direct, well-formulated, grounded answer first.
2. Structure your explanations clearly with clean markdown headings (## or ###), bold key terminology (**term**), and bulleted lists where appropriate for maximum visual clarity.
3. When referencing sources, provide only the source title and page number (e.g. [ch2.pptx, p. 4]). NEVER include external URL links.
4. If context is missing or only partially answers the query, provide the grounded answer based on available context, and ask 1 to 2 targeted clarifying follow-up questions at the very end to guide the student.
5. Finish your explanations completely with proper closing punctuation. Do NOT cut off mid-thought.

Context:
{{context}}
"""

    def answer(
        self,
        messages: list,
        retrieved_chunks: list,
        personality: str = "direct",
        search_scope: str = "strict",
        query: str = ""
    ) -> Dict[str, Any]:
        """
        Generates grounded tutor answer with title-only citations, preventing unnecessary web searches.
        """
        doc_context = self._format_context(retrieved_chunks)
        web_context_text = ""

        # Only perform external search if strictly requested and document context is completely empty
        if search_scope.lower() == "hybrid" and not retrieved_chunks:
            search_query = query
            if not search_query and messages:
                last_msg = messages[-1]
                search_query = getattr(last_msg, "content", str(last_msg))

            if search_query:
                web_results = search_web(search_query, max_results=2)
                if web_results:
                    web_parts = []
                    for idx, res in enumerate(web_results, 1):
                        web_parts.append(f"[Source: {res.get('title', f'Reference {idx}')}]\n{res.get('snippet', '')}")
                    web_context_text = "\n\n--- External Reference Context ---\n" + "\n\n".join(web_parts)

        combined_context = doc_context
        if web_context_text:
            combined_context += "\n\n" + web_context_text

        system_text = self._build_system_prompt(personality=personality, search_scope=search_scope)
        prompt = ChatPromptTemplate.from_messages([
            ("system", system_text),
            MessagesPlaceholder("messages")
        ])

        chain = prompt | self.llm
        response = chain.invoke({"messages": messages, "context": combined_context})
        response_text = getattr(response, "content", str(response))

        # Build clean, high-relevance source citations: title & page only, NO links or URLs
        citations = []
        seen_sources = set()
        for d in retrieved_chunks:
            source = d.metadata.get("source_file", "Document")
            page = d.metadata.get("page", d.metadata.get("page_number", ""))
            key = f"{source}:{page}"
            if key not in seen_sources:
                seen_sources.add(key)
                citations.append({
                    "type": "document",
                    "source_file": source,
                    "page": str(page) if page else "1",
                    "label": f"{source} (p. {page})" if page else source
                })
            if len(citations) >= 3:
                break

        return {
            "content": response_text,
            "citations": citations
        }
