from typing import List, Any, Optional
from langchain_core.prompts import ChatPromptTemplate
from backend.llm_factory import get_llm

NOTES_PROMPT_COMPREHENSIVE = """You are an expert academic educator and study coach.
Create structured, in-depth study and revision notes based on the provided material.

CRITICAL REQUIREMENTS:
- Structure the notes logically with clear hierarchy, section headings (## and ###), and clean formatting.
- Include the following organized sections:
  # 🎯 Learning Objectives & Key Takeaways
  # 📚 Core Concepts & Deep Explanations (mechanisms, rationale, step-by-step workflows)
  # ⚙️ Technical Rules, Formulas & Specifications (equations, laws, exact definitions, numbers)
  # 💡 Practical Examples & Applied Scenarios (concrete illustrations)
  # ⚠️ High-Yield Exam Review & Pitfalls (key distinctions, common errors to avoid)
- Bold key terminology (**Term**) with precise explanations.
- Ensure the notes are organized, high-density, and actionable for active recall and revision.
- Complete all sections fully without cutting off mid-sentence.
{focus_instruction}

Study Material:
{text}
"""

NOTES_PROMPT_CORNELL = """You are an expert educator creating Cornell-style study notes.
Transform the provided material into a complete, structured Cornell Note system.

CRITICAL REQUIREMENTS:
Organize the output into the standard Cornell format:

# 📋 Topic & Objectives
Brief statement of the topic, key question, and learning goals.

# 📝 Cornell Notes System

For each major topic or concept:
### [Topic Title]

**[CUE COLUMN / RECALL QUESTIONS]**
- Recall Question 1
- Key term or prompt
- Potential exam question

**[NOTES COLUMN / DETAILED NOTES]**
- Concise, high-density bullet points explaining the core mechanism
- Exact formulas, definitions, rules, and facts
- Cause-and-effect relationships

---

# 📌 Summary (Bottom Synthesis)
A concise, 3 to 4 sentence synthesis answering the core recall questions and crystallizing the entire topic.

{focus_instruction}

Study Material:
{text}
"""

NOTES_PROMPT_OUTLINE = """You are an expert educator. Generate a hierarchical outline study note from the provided material.

CRITICAL REQUIREMENTS:
- Use clean hierarchical outline notation with markdown headings and nested bullet levels (# -> ## -> ### -> - -> *).
- Group every major theme, subtheme, supporting detail, and technical fact logically.
- Highlight key terms in **bold**.
- Keep bullet points dense with information and actionable for quick revision.
- Finish completely without abrupt cutoffs.
{focus_instruction}

Study Material:
{text}
"""

NOTES_PROMPT_REVISION = """You are an expert tutor creating a high-impact revision cheat sheet and study guide.

CRITICAL REQUIREMENTS:
- Focus on high-yield exam points, formulas, critical definitions, rules, and common mistakes to avoid.
- Organize into:
  # ⚡ Quick-Fire Definitions
  # 🧠 Core Principles & Mechanisms
  # 📐 Must-Know Formulas & Values
  # 🚫 Exam Traps & Key Distinctions
- Keep it punchy, dense, and ideal for rapid pre-exam review.
- Complete all thoughts without truncation.
{focus_instruction}

Study Material:
{text}
"""


class NotesMaker:
    """
    Dedicated notes generator supporting Comprehensive, Cornell,
    Hierarchical Outline, and Quick Revision styles.
    """
    def __init__(self, model: str = None):
        self._llm = None
        self.prompts = {
            "comprehensive": ChatPromptTemplate.from_template(NOTES_PROMPT_COMPREHENSIVE),
            "cornell": ChatPromptTemplate.from_template(NOTES_PROMPT_CORNELL),
            "outline": ChatPromptTemplate.from_template(NOTES_PROMPT_OUTLINE),
            "revision": ChatPromptTemplate.from_template(NOTES_PROMPT_REVISION),
        }

    @property
    def llm(self):
        if self._llm is None:
            self._llm = get_llm(temperature=0.2, max_tokens=2048)
        return self._llm

    def generate(self, content: Any, style: str = "comprehensive", focus: Optional[str] = None) -> str:
        """
        Generates structured study notes from document chunks or raw text.
        """
        if isinstance(content, list):
            text = "\n\n".join(getattr(c, "page_content", str(c)) for c in content)
        else:
            text = str(content)

        if not text.strip():
            return "No study material found to generate notes."

        # Keep within safe token limits for reliable generation
        if len(text) > 16000:
            text = text[:16000]

        style_key = (style or "comprehensive").lower().strip()
        prompt_template = self.prompts.get(style_key, self.prompts["comprehensive"])

        focus_instruction = f"\nSPECIAL STUDY FOCUS: Prioritize and emphasize: {focus.strip()}\n" if focus and focus.strip() else ""

        chain = prompt_template | self.llm
        result = chain.invoke({
            "text": text,
            "focus_instruction": focus_instruction
        })
        return getattr(result, "content", str(result))
