#this looks over the part where we get the documents like pdf, youtube transcripts or docs
from langchain_community.document_loaders import PyMuPDFLoader
from youtube_transcript_api import YouTubeTranscriptApi
from youtube_transcript_api.formatters import TextFormatter
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_huggingface import HuggingFaceEmbeddings
from transformers import AutoTokenizer
from langchain_chroma import Chroma
from langchain_core.documents import Document
from pathlib import Path
import hashlib
from .shared_resource import tokenizer, embedding_model, splitter 

class Ingestor:

    @staticmethod
    def ingest_pdf(path):
        pdf_loader = PyMuPDFLoader(path)
        documents = pdf_loader.load()
        return documents
    
    @staticmethod
    def ingest_youtube(url : str):
        ytt_api = YouTubeTranscriptApi()
        video_id = url.split("v=")[-1].split("&")[0]
        transcript = ytt_api.fetch(video_id)
        text = TextFormatter().format_transcript(transcript=transcript)
        return [Document(page_content=text, metadata={})]

    @staticmethod
    def chunk_and_store(documents, source_name, persist_directory="./chroma_db"):
        chunks = splitter.split_documents(documents)

        for chunk in chunks:
            chunk.metadata["source_file"] = source_name

        print(f"{len(documents)} pages -> {len(chunks)} chunks")
        print(f"Sample chunk ({len(tokenizer.encode(chunks[0].page_content))} tokens):\n{chunks[0].page_content[:200]}")

        ids = [
            hashlib.md5(f"{source_name}-{i}".encode()).hexdigest()
            for i in range(len(chunks))
        ]
        vector_store = Chroma.from_documents(
            documents=chunks,
            embedding=embedding_model,
            persist_directory=persist_directory,
            ids=ids,
        )

        print ("document stored into vector database")
        return vector_store

