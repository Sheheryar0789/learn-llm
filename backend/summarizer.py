from langchain_openrouter import ChatOpenRouter
from langchain_core.prompts import ChatPromptTemplate

MAP_PROMPT = """Summarize the following section of study material into concise, \
information-dense notes. Preserve specific facts, definitions, numbers, and key terms — \
do not generalize them away. Use bullet points.

Section:
{text}
"""

REDUCE_PROMPT = """You are creating study notes from the section summaries below, all from \
the same document. Organize them into a single coherent set of notes with clear headings, \
preserving every distinct fact and key term from the sections. Do not compress further than \
necessary — completeness matters more than brevity. End with a short list of key terms the \
student should know.

Section summaries:
{text}
"""

class Summarizer:
    def __init__(self, model, batch_size=4):
        self.llm = ChatOpenRouter(model=model, temperature=0.2)
        self.map_prompt = ChatPromptTemplate.from_template(MAP_PROMPT)
        self.reduce_prompt = ChatPromptTemplate.from_template(REDUCE_PROMPT)
        self.batch_size = batch_size

    def _batch_chunks(self, chunks):
        return [
            chunks[i:i + self.batch_size]
            for i in range(0, len(chunks), self.batch_size)
        ]

    def _map(self, batch):
        text = "\n\n".join(c.page_content for c in batch)
        chain = self.map_prompt | self.llm
        return chain.invoke({"text": text}).content

    def _reduce(self, partial_summaries):
        text = "\n\n".join(partial_summaries)
        chain = self.reduce_prompt | self.llm
        return chain.invoke({"text": text}).content

    def summarize(self, chunks):
        if not chunks:
            return "No content found for this document."

        batches = self._batch_chunks(chunks)

        if len(batches) == 1:
            # short document — skip map-reduce, summarize directly
            return self._map(batches[0])

        partial_summaries = [self._map(b) for b in batches]
        return self._reduce(partial_summaries)