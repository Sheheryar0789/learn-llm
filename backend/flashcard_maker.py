from pydantic import BaseModel, Field
from langchain_openrouter import ChatOpenRouter
from langchain_core.prompts import ChatPromptTemplate
from typing import cast

class Flashcard(BaseModel):
    question: str = Field(description="A study question testing a single concept from the material")
    answer: str = Field(description="A concise, correct answer to the question")

class FlashcardSet(BaseModel):
    cards: list[Flashcard]

FLASHCARD_PROMPT = """Generate {n} flashcards to help a student study the material below. \
Each flashcard should test one specific concept, fact, or definition — not vague generalities. \
Cover a range of important points across the material, not just the first section.

Material:
{text}
"""

class FlashcardMaker:

    def __init__(self, model):
        self.llm = ChatOpenRouter(model=model, temperature=0.3).with_structured_output(FlashcardSet)
        self.prompt = ChatPromptTemplate.from_template(FLASHCARD_PROMPT)

    def generate(self, chunks, n=8):
        text = "\n\n".join(c.page_content for c in chunks)
        chain = self.prompt | self.llm
        result = cast(FlashcardSet, chain.invoke({"text": text, "n": n}))
        return result.cards
        
    def generate_from_summary(self, summary_text, n=8):
        chain = self.prompt | self.llm
        result = cast(FlashcardSet, chain.invoke({"text": summary_text, "n": n}))
        return result.cards