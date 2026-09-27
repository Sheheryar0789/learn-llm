from langchain_core.prompts import ChatPromptTemplate
from concurrent.futures import ThreadPoolExecutor
from typing import List, Any, Optional
from backend.llm_factory import get_llm

MAP_PROMPT_DETAILED = """You are an expert academic research assistant and educator. Summarize the following section of study material into exhaustive, highly detailed analytical study notes.

CRITICAL REQUIREMENTS:
- Provide rich, full-paragraph prose explanations covering context, mechanisms, significance, and rationale.
- Preserve EVERY specific fact, technical term, equation, numerical value, date, theorem, author reference, and named entity.
- Do NOT output superficial bullet lists. Write full, well-structured academic sentences.
- Ensure the output ends with complete sentences without abrupt cutoff.
- Use clear bold section subheadings (e.g., ### Concept Title) to group related ideas.

Section text:
{text}
"""

REDUCE_PROMPT_DETAILED = """You are synthesizing a master academic study guide from section summaries of a textbook or research paper.
Do NOT use flashy emojis or icons anywhere in your output. Maintain a clean, professional academic tone.
Ensure the synthesis finishes completely without being cut off mid-thought or mid-sentence.

Generate an exhaustive, deep-dive study guide organized cleanly into the following Markdown sections:

# Executive Overview & Core Thesis
Write 2 to 3 detailed, high-level paragraphs explaining the document's central subject matter, background context, main hypotheses, and overarching significance.

# Comprehensive Analytical Breakdown
For each major topic or module in the document, create a dedicated bold header (## Topic Name). Provide thorough, in-depth prose paragraphs detailing mechanisms, process steps, cause-and-effect relationships, and evidence presented. Avoid bare bullet points — use detailed paragraphs with bold emphasis on key terms.

# Technical Facts, Data & Formulas
Provide a comprehensive breakdown of all specific quantitative metrics, dates, experimental values, equations, laws, and structural definitions found in the document.

# Essential Key Concepts & Terminology
Define every critical term and theoretical model with a detailed 1-2 sentence explanation that encapsulates its full academic meaning for exam preparation.

Section Summaries:
{text}
"""

MAP_PROMPT_CONCISE = """You are an expert tutor preparing high-yield exam revision notes.
Summarize the following section into direct, high-yield bullet points and key takeaways.

CRITICAL REQUIREMENTS:
- Focus on high-yield exam takeaways, critical definitions, formulas, and facts.
- Use concise, punchy bullet points.
- Preserve exact terminology and metrics.
- Ensure complete sentences without abrupt truncation.

Section text:
{text}
"""

REDUCE_PROMPT_CONCISE = """You are creating a high-yield study summary cheat sheet.
Do NOT use emojis or icons. Maintain a clean, academic tone.
Ensure complete output without truncation.

Generate a clean, high-yield revision summary organized into:

# Core Takeaways
- 4 to 6 high-yield bullet points summarizing the most critical facts and thesis.

# Key Topics & Concepts
- Group key concepts with bold titles and direct 1-line explanations.

# Critical Facts & Formulas
- Quantitative values, equations, theorems, and definitions essential for testing.

Section Summaries:
{text}
"""


class Summarizer:
    def __init__(self, model: str = None, batch_size: int = 4, max_workers: int = 4):
        self._llm = None
        self.map_prompt_detailed = ChatPromptTemplate.from_template(MAP_PROMPT_DETAILED)
        self.reduce_prompt_detailed = ChatPromptTemplate.from_template(REDUCE_PROMPT_DETAILED)
        self.map_prompt_concise = ChatPromptTemplate.from_template(MAP_PROMPT_CONCISE)
        self.reduce_prompt_concise = ChatPromptTemplate.from_template(REDUCE_PROMPT_CONCISE)
        self.batch_size = batch_size
        self.max_workers = max_workers

    @property
    def llm(self):
        if self._llm is None:
            self._llm = get_llm(temperature=0.1, max_tokens=4096)
        return self._llm

    def _batch_chunks(self, chunks: List[Any]) -> List[List[Any]]:
        return [
            chunks[i:i + self.batch_size]
            for i in range(0, len(chunks), self.batch_size)
        ]

    def _map_single_batch(self, batch: List[Any], style: str = "detailed") -> str:
        text = "\n\n".join(getattr(c, "page_content", str(c)) for c in batch)
        prompt = self.map_prompt_concise if style == "concise" else self.map_prompt_detailed
        chain = prompt | self.llm
        res = chain.invoke({"text": text})
        return getattr(res, "content", str(res))

    def summarize(self, chunks: List[Any], style: str = "detailed") -> str:
        if not chunks:
            return "No content found for this document."

        batches = self._batch_chunks(chunks)

        if len(batches) == 1:
            # Short document — map single batch directly
            return self._map_single_batch(batches[0], style=style)

        # Parallel map execution across batches
        with ThreadPoolExecutor(max_workers=min(self.max_workers, len(batches))) as executor:
            partial_summaries = list(executor.map(lambda b: self._map_single_batch(b, style=style), batches))

        # Reduce phase
        combined_summaries = "\n\n---\n\n".join(partial_summaries)
        reduce_prompt = self.reduce_prompt_concise if style == "concise" else self.reduce_prompt_detailed
        reduce_chain = reduce_prompt | self.llm
        result = reduce_chain.invoke({"text": combined_summaries})
        return getattr(result, "content", str(result))