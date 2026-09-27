from typing import List
from langchain_community.document_loaders import PyMuPDFLoader
from youtube_transcript_api import YouTubeTranscriptApi
from youtube_transcript_api.formatters import TextFormatter
from langchain_chroma import Chroma
from langchain_core.documents import Document
from pathlib import Path
import hashlib
from .shared_resource import tokenizer, embedding_model, splitter


class Ingestor:

    @staticmethod
    def ingest_pdf(path: str) -> List[Document]:
        pdf_loader = PyMuPDFLoader(path)
        documents = pdf_loader.load()
        return documents

    @staticmethod
    def ingest_docx(path: str) -> List[Document]:
        import docx
        doc = docx.Document(path)
        full_text = []
        for para in doc.paragraphs:
            if para.text.strip():
                full_text.append(para.text)
        for table in doc.tables:
            for row in table.rows:
                row_text = [cell.text.strip() for cell in row.cells if cell.text.strip()]
                if row_text:
                    full_text.append(" | ".join(row_text))
        text = "\n\n".join(full_text) if full_text else "Empty document."
        return [Document(page_content=text, metadata={"source": path, "page": 1})]

    @staticmethod
    def ingest_pptx(path: str) -> List[Document]:
        import pptx
        prs = pptx.Presentation(path)
        documents = []
        for slide_num, slide in enumerate(prs.slides, start=1):
            slide_texts = []
            for shape in slide.shapes:
                if shape.has_text_frame:
                    for paragraph in shape.text_frame.paragraphs:
                        text = paragraph.text.strip()
                        if text:
                            slide_texts.append(text)
            if slide_texts:
                documents.append(
                    Document(
                        page_content="\n".join(slide_texts),
                        metadata={"source": path, "page": slide_num}
                    )
                )
        if not documents:
            documents.append(Document(page_content="Empty presentation.", metadata={"source": path, "page": 1}))
        return documents

    @staticmethod
    def ingest_txt(path: str) -> List[Document]:
        with open(path, "r", encoding="utf-8", errors="ignore") as f:
            text = f.read()
        if not text.strip():
            text = "Empty text document."
        return [Document(page_content=text, metadata={"source": path, "page": 1})]

    @classmethod
    def ingest_document(cls, path: str) -> List[Document]:
        suffix = Path(path).suffix.lower()
        if suffix == ".pdf":
            return cls.ingest_pdf(path)
        elif suffix in [".docx", ".doc"]:
            return cls.ingest_docx(path)
        elif suffix in [".pptx", ".ppt"]:
            return cls.ingest_pptx(path)
        elif suffix in [".txt", ".md", ".csv", ".json"]:
            return cls.ingest_txt(path)
        else:
            try:
                return cls.ingest_txt(path)
            except Exception:
                return cls.ingest_pdf(path)

    @staticmethod
    def ingest_youtube(url: str) -> List[Document]:
        ytt_api = YouTubeTranscriptApi()
        video_id = url.split("v=")[-1].split("&")[0]
        transcript = ytt_api.fetch(video_id)
        text = TextFormatter().format_transcript(transcript=transcript)
        return [Document(page_content=text, metadata={"source": url})]

    @staticmethod
    def delete_document_chunks(source_name: str, user_id: str, persist_directory: str = "./chroma_db"):
        """
        Deletes any previously stored chunks for a specific document & user to prevent stale/duplicate vectors.
        """
        if not user_id or user_id.strip() == "guest":
            raise ValueError("user_id is required and cannot be guest.")
        try:
            vector_store = Chroma(
                persist_directory=persist_directory,
                embedding_function=embedding_model,
            )
            # Find and delete matching vector IDs
            existing = vector_store.get(
                where={"$and": [{"source_file": source_name}, {"user_id": user_id}]}
            )
            if existing and existing.get("ids"):
                vector_store.delete(ids=existing["ids"])
                print(f"[Ingestor] Deleted {len(existing['ids'])} existing chunks for '{source_name}' (user: {user_id})")
        except Exception as e:
            print(f"[Ingestor] Notice during chunk deletion check: {e}")

    @staticmethod
    def chunk_and_store(documents: List[Document], source_name: str, user_id: str, persist_directory: str = "./chroma_db"):
        if not user_id or user_id.strip() == "guest":
            raise ValueError("user_id is required and cannot be guest.")

        # Purge existing chunks for this user & source first
        Ingestor.delete_document_chunks(source_name, user_id=user_id, persist_directory=persist_directory)

        chunks = splitter.split_documents(documents)

        for i, chunk in enumerate(chunks):
            chunk.metadata["source_file"] = source_name
            chunk.metadata["user_id"] = user_id
            chunk.metadata["chunk_index"] = i
            if "page" in chunk.metadata:
                chunk.metadata["page_number"] = chunk.metadata["page"]

        print(f"[Ingestor] {len(documents)} pages -> {len(chunks)} chunks for '{source_name}' (User: {user_id})")

        ids = [
            hashlib.md5(f"{user_id}-{source_name}-{i}".encode()).hexdigest()
            for i in range(len(chunks))
        ]

        vector_store = Chroma.from_documents(
            documents=chunks,
            embedding=embedding_model,
            persist_directory=persist_directory,
            ids=ids,
        )

        print("[Ingestor] Document successfully embedded & stored in Chroma.")
        return vector_store, len(chunks)
