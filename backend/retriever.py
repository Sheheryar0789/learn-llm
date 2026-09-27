from typing import List, Dict, Any
from langchain_core.documents import Document
from langchain_chroma import Chroma
from langchain_community.retrievers import BM25Retriever
from .ingestor import Ingestor
from pathlib import Path
from .shared_resource import embedding_model


class Retriever:
    """
    Hybrid Retriever combining Vector (MMR) Similarity Search with BM25 Keyword Search
    using Reciprocal Rank Fusion (RRF). Strictly user-isolated.
    """
    def __init__(self, source_names, user_id: str, path=None, persist_directory="./chroma_db"):
        if not user_id or user_id.strip() == "guest":
            raise ValueError("user_id is required and cannot be guest.")
        self.user_id = user_id.strip()
        self.source_names = source_names if isinstance(source_names, list) else [source_names]
        self.persist_directory = persist_directory

        self.vector_store = Chroma(
            persist_directory=persist_directory,
            embedding_function=embedding_model,
        )

        # Check existing user chunks
        filter_where = {"$and": [{"user_id": self.user_id}, {"source_file": {"$in": self.source_names}}]}
        existing = self.vector_store.get(where=filter_where)
        already_ingested = len(existing.get('ids', [])) > 0

        if not already_ingested:
            if path is None:
                raise ValueError(f"No stored data for '{source_names}' for user '{user_id}' and no path given.")

            raw_documents = Ingestor.ingest_document(path)
            self.vector_store, _ = Ingestor.chunk_and_store(
                documents=raw_documents,
                source_name=Path(path).name,
                user_id=self.user_id,
                persist_directory=persist_directory
            )

        # Initialize vector retriever
        self._vector_retriever = self.vector_store.as_retriever(
            search_type="mmr",
            search_kwargs={"k": 8, "filter": filter_where}
        )

        # Initialize BM25 keyword retriever over user chunks
        self._bm25_retriever = None
        self._build_bm25_retriever()

    def _build_bm25_retriever(self):
        """Builds in-memory BM25 index for the selected user documents."""
        try:
            chunks = []
            for src in self.source_names:
                chunks.extend(self.get_all_chunks(src))
            if chunks:
                self._bm25_retriever = BM25Retriever.from_documents(chunks)
                self._bm25_retriever.k = 8
        except Exception as e:
            print(f"[Retriever] BM25 build notice: {e}")
            self._bm25_retriever = None

    def get_all_chunks(self, source_name: str) -> List[Document]:
        """Fetches all chunks for a specific document and user."""
        result = self.vector_store.get(
            where={"$and": [{"user_id": self.user_id}, {"source_file": source_name}]},
            include=["documents", "metadatas"]
        )
        if not result or not result.get("documents"):
            return []
        return [
            Document(page_content=doc, metadata=meta)
            for doc, meta in zip(result["documents"], result["metadatas"])
        ]

    def _reciprocal_rank_fusion(self, vector_docs: List[Document], bm25_docs: List[Document], k: int = 60, top_n: int = 6) -> List[Document]:
        """Combines Vector and BM25 results using Reciprocal Rank Fusion (RRF)."""
        scores: Dict[str, float] = {}
        doc_map: Dict[str, Document] = {}

        # Rank vector docs
        for rank, doc in enumerate(vector_docs):
            doc_id = doc.page_content
            doc_map[doc_id] = doc
            scores[doc_id] = scores.get(doc_id, 0.0) + (1.0 / (k + rank + 1))

        # Rank BM25 docs
        for rank, doc in enumerate(bm25_docs):
            doc_id = doc.page_content
            doc_map[doc_id] = doc
            scores[doc_id] = scores.get(doc_id, 0.0) + (1.0 / (k + rank + 1))

        # Rerank by total RRF score
        reranked = sorted(scores.items(), key=lambda x: x[1], reverse=True)
        return [doc_map[doc_id] for doc_id, _ in reranked[:top_n]]

    def retrieve(self, query: str) -> List[Document]:
        """Executes hybrid retrieval (Vector MMR + BM25 keyword matching with RRF fusion)."""
        vector_docs = self._vector_retriever.invoke(query)
        bm25_docs = []
        if self._bm25_retriever:
            try:
                bm25_docs = self._bm25_retriever.invoke(query)
            except Exception as e:
                print(f"[Retriever] BM25 invoke error: {e}")

        if not bm25_docs:
            return vector_docs[:6]

        return self._reciprocal_rank_fusion(vector_docs, bm25_docs, top_n=6)
