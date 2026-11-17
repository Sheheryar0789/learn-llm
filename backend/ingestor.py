from typing import List
import fitz  # PyMuPDF direct high-speed loader without torch/community overhead
from youtube_transcript_api import YouTubeTranscriptApi
from youtube_transcript_api.formatters import TextFormatter
from langchain_core.documents import Document
from pathlib import Path
import hashlib
from .shared_resource import get_splitter, get_embeddings
from .supabase_client import supabase_manager


class Ingestor:

    @staticmethod
    def ingest_pdf(path: str) -> List[Document]:
        doc = fitz.open(path)
        documents = []
        for page_idx, page in enumerate(doc):
            text = page.get_text() or ""
            documents.append(
                Document(
                    page_content=text,
                    metadata={"source": path, "page": page_idx + 1}
                )
            )
        doc.close()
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
        import re
        ytt_api = YouTubeTranscriptApi()
        match = re.search(r"(?:v=|\/embed\/|\/shorts\/|youtu\.be\/)([0-9A-Za-z_-]{11})", url)
        video_id = match.group(1) if match else url.split("v=")[-1].split("&")[0].strip()
        transcript = ytt_api.fetch(video_id)
        text = TextFormatter().format_transcript(transcript=transcript)
        return [Document(page_content=text, metadata={"source": url})]

    @staticmethod
    def delete_document_chunks(source_name: str, user_id: str, persist_directory: str = None):
        """
        Deletes any previously stored chunks for a specific document & user in Supabase pgvector.
        """
        if not user_id or user_id.strip() == "guest":
            raise ValueError("user_id is required and cannot be guest.")
        try:
            supabase_manager.delete_document_chunks(user_id=user_id, source_name=source_name)
            print(f"[Ingestor] Deleted pgvector chunks for '{source_name}' (user: {user_id})")
        except Exception as e:
            print(f"[Ingestor] Notice during chunk deletion: {e}")

    @staticmethod
    def chunk_and_store(documents: List[Document], source_name: str, user_id: str, persist_directory: str = None):
        """
        Splits documents with lightweight splitter, generates API embeddings,
        and saves chunks into Supabase pgvector table. Zero local Chroma dependency!
        """
        if not user_id or user_id.strip() == "guest":
            raise ValueError("user_id is required and cannot be guest.")

        # Purge existing chunks for this user & source first
        Ingestor.delete_document_chunks(source_name, user_id=user_id)

        chunks = get_splitter().split_documents(documents)

        for i, chunk in enumerate(chunks):
            chunk.metadata["source_file"] = source_name
            chunk.metadata["user_id"] = user_id
            chunk.metadata["chunk_index"] = i
            if "page" in chunk.metadata:
                chunk.metadata["page_number"] = chunk.metadata["page"]

        print(f"[Ingestor] {len(documents)} pages -> {len(chunks)} chunks for '{source_name}' (User: {user_id})")

        texts = [chunk.page_content for chunk in chunks]
        embeddings = get_embeddings(texts)

        records = []
        for i, (chunk, emb) in enumerate(zip(chunks, embeddings)):
            chunk_id = hashlib.md5(f"{user_id}-{source_name}-{i}".encode()).hexdigest()
            records.append({
                "id": chunk_id,
                "user_id": user_id,
                "source_file": source_name,
                "chunk_index": i,
                "page_number": chunk.metadata.get("page_number", 1),
                "content": chunk.page_content,
                "metadata": chunk.metadata,
                "embedding": emb
            })

        success = supabase_manager.save_document_chunks(user_id=user_id, chunks=records)
        if success:
            print(f"[Ingestor] Successfully saved {len(records)} chunks into Supabase pgvector.")
        else:
            print(f"[Ingestor] Warning: could not persist chunks to Supabase pgvector.")

        return None, len(chunks)

