from langchain_core.prompts import ChatPromptTemplate
from concurrent.futures import ThreadPoolExecutor
from typing import List, Any, Optional
from backend.llm_factory import get_llm

MAP_PROMPT_DETAILED = """You are an expert academic summarizer and educator. Summarize the following section of study material into a high-density, concise summary that does NOT skip any details.

CRITICAL REQUIREMENTS:
- BE CONCISE: Eliminate all conversational filler, preamble, and wordy prose. Maximize information density per sentence.
- DO NOT SKIP DETAILS: Retain EVERY specific fact, technical concept, mechanism, definition, equation, numerical value, date, theorem, and named entity.
- Structure using clear subheadings (### Concept Title) and informative, high-density bullet points or compact sentences.
- Bold key terms (**Term**) with their exact, succinct explanation.
- Ensure the output ends with complete sentences without abrupt cutoff.

Section text:
{text}
"""

REDUCE_PROMPT_DETAILED = """You are synthesizing a master academic study summary from section summaries of a textbook or research paper.
Do NOT use flashy emojis or icons anywhere in your output. Maintain a clean, professional academic tone.
Ensure the synthesis finishes completely without being cut off mid-thought or mid-sentence.

CRITICAL CORE OBJECTIVE:
Generate a summary that is STRICTLY CONCISE yet DOES NOT SKIP ANY DETAILS. It must be tightly written, compact, and packed with high information density across all document sections.

Organize the synthesized summary into the following Markdown sections:

# Executive Overview & Core Thesis
Write 1 to 2 dense, high-impact paragraphs defining the document's central subject matter, background context, main hypotheses, and overarching significance with zero fluff.

# Comprehensive Concept Breakdown
For each major topic or module in the document:
Create a dedicated header (## Topic Name). Provide high-density, informative bullet points that detail mechanisms, process steps, cause-and-effect relationships, and evidence. Bold all key terms (**Key Term**) and define them succinctly. Cover all sub-points and nuances thoroughly—do NOT omit any topic, step, or detail.

# Technical Facts, Data & Formulas
Provide a compact, exhaustive breakdown of all specific quantitative metrics, dates, experimental values, equations, laws, and structural definitions found in the document.

# Essential Key Concepts & Terminology
Provide a complete glossary defining every critical term and theoretical concept:
- **Term**: Precise, complete 1-sentence definition capturing its full academic meaning without wordiness.

Section Summaries:
{text}
"""

MAP_PROMPT_CONCISE = """You are an expert tutor preparing high-yield study revision summaries.
Summarize the following section into concise, high-yield bullet points that do NOT skip details.

CRITICAL REQUIREMENTS:
- BE CONCISE: Write punchy, direct bullet points with zero fluff.
- DO NOT SKIP DETAILS: Preserve all critical definitions, exact terminology, formulas, numerical values, and mechanisms.
- Cover all key points from this section systematically without omitting subtopics.
- Ensure complete sentences without abrupt truncation.

Section text:
{text}
"""

REDUCE_PROMPT_CONCISE = """You are creating a high-yield study summary cheat sheet.
Do NOT use emojis or icons. Maintain a clean, academic tone.
Ensure complete output without truncation.

CRITICAL CORE OBJECTIVE:
Generate a summary that is CONCISE and DOES NOT SKIP DETAILS. Maximize information density so students get full conceptual coverage in a compact format.

Organize into:

# Core Takeaways
- Dense, high-yield bullet points capturing the core thesis and critical takeaways across all sections without fluff.

# Key Topics & Concepts
- For each topic, group key concepts with bold titles (## Topic Name) and high-density, direct explanations covering all mechanisms and sub-points.

# Critical Facts & Formulas
- Quantitative values, equations, theorems, laws, and essential testing metrics.

# Key Terminology
- **Term**: Precise, compact definition for every essential term.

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