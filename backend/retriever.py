from typing import List, Dict, Any, Optional
from langchain_core.documents import Document
from langchain_community.retrievers import BM25Retriever
from pathlib import Path
from .ingestor import Ingestor
from .shared_resource import get_embedding
from .supabase_client import supabase_manager


class Retriever:
    """
    Serverless-ready Hybrid Retriever combining pgvector (Supabase) Similarity Search
    with BM25 Keyword Search using Reciprocal Rank Fusion (RRF).
    Strictly user-isolated and lightweight on RAM.
    """
    def __init__(self, source_names, user_id: str, path=None, persist_directory=None):
        if not user_id or user_id.strip() == "guest":
            raise ValueError("user_id is required and cannot be guest.")
        self.user_id = user_id.strip()
        self.source_names = source_names if isinstance(source_names, list) else [source_names]

        # Check existing user chunks in Supabase
        existing = supabase_manager.get_document_chunks(self.user_id, self.source_names)
        already_ingested = len(existing) > 0

        if not already_ingested:
            if path is None:
                # If no chunks exist and no path is given, try to verify if file exists in docs
                potential_path = Path("./docs") / self.user_id / (self.source_names[0] if self.source_names else "")
                if potential_path.exists():
                    path = str(potential_path)

            if path and Path(path).exists():
                print(f"[Retriever] Ingesting document '{path}' into Supabase pgvector...")
                raw_documents = Ingestor.ingest_document(path)
                Ingestor.chunk_and_store(
                    documents=raw_documents,
                    source_name=Path(path).name,
                    user_id=self.user_id
                )
            else:
                print(f"[Retriever] Notice: No existing chunks or ingest path found for '{self.source_names}'.")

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
        """Fetches all chunks for a specific document and user from Supabase."""
        raw_chunks = supabase_manager.get_document_chunks(self.user_id, [source_name])
        documents = []
        for r in raw_chunks:
            meta = r.get("metadata") or {}
            meta["source_file"] = r.get("source_file", source_name)
            meta["chunk_index"] = r.get("chunk_index", 0)
            meta["page_number"] = r.get("page_number", 1)
            documents.append(Document(page_content=r.get("content", ""), metadata=meta))
        return documents

    def _reciprocal_rank_fusion(
        self,
        vector_docs: List[Document],
        bm25_docs: List[Document],
        k: int = 60,
        top_n: int = 6
    ) -> List[Document]:
        """Combines Vector and BM25 results using Reciprocal Rank Fusion (RRF)."""
        scores: Dict[str, float] = {}
        doc_map: Dict[str, Document] = {}

        # Rank vector docs
        for rank, doc in enumerate(vector_docs):
            doc_id = doc.page_content.strip()
            doc_map[doc_id] = doc
            scores[doc_id] = scores.get(doc_id, 0.0) + (1.0 / (k + rank + 1))

        # Rank BM25 docs
        for rank, doc in enumerate(bm25_docs):
            doc_id = doc.page_content.strip()
            doc_map[doc_id] = doc
            scores[doc_id] = scores.get(doc_id, 0.0) + (1.0 / (k + rank + 1))

        # Rerank by total RRF score
        reranked = sorted(scores.items(), key=lambda x: x[1], reverse=True)
        return [doc_map[doc_id] for doc_id, _ in reranked[:top_n]]

    def retrieve(self, query: str) -> List[Document]:
        """
        Executes hybrid retrieval:
        1. API-based pgvector cosine search in Supabase.
        2. In-memory BM25 keyword matching.
        3. Reciprocal Rank Fusion (RRF).
        """
        vector_docs = []
        try:
            query_embedding = get_embedding(query)
            if query_embedding:
                matches = supabase_manager.match_chunks_vector(
                    query_embedding=query_embedding,
                    user_id=self.user_id,
                    source_names=self.source_names,
                    match_count=8
                )
                for m in matches:
                    meta = m.get("metadata") or {}
                    meta["source_file"] = m.get("source_file", "")
                    meta["similarity"] = m.get("similarity", 0.0)
                    meta["page_number"] = m.get("page_number", 1)
                    vector_docs.append(Document(page_content=m.get("content", ""), metadata=meta))
        except Exception as e:
            print(f"[Retriever] Vector similarity search error: {e}")

        bm25_docs = []
        if self._bm25_retriever:
            try:
                bm25_docs = self._bm25_retriever.invoke(query)
            except Exception as e:
                print(f"[Retriever] BM25 invoke error: {e}")

        if not bm25_docs:
            return vector_docs[:6]
        if not vector_docs:
            return bm25_docs[:6]

        return self._reciprocal_rank_fusion(vector_docs, bm25_docs, top_n=6)
