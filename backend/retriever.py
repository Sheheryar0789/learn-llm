#this guy knows how to retrieve the embedded documents
from langchain_core.documents import Document
from langchain_chroma import Chroma
from .ingestor import Ingestor
from pathlib import Path
from .shared_resource import embedding_model



class Retriever:

    def __init__(self, source_names, path=None, persist_directory="./chroma_db"):

        # self.source_name = Path(path).name
        self.source_names = source_names if isinstance(source_names, list) else [source_names]

        self.vector_store = Chroma(
            persist_directory=persist_directory,
            embedding_function=embedding_model,
        )

        existing = self.vector_store.get(
        where= {"source_file": {"$in": self.source_names}}
        )
        already_ingested = len(existing['ids']) > 0

        if not already_ingested:
            if path is None:
                raise ValueError(f"No stored data for '{source_names}' and no path given to ingest it.")

            raw_documents = Ingestor.ingest_pdf(path) 

            self.vector_store = Ingestor.chunk_and_store(
            documents=raw_documents,
            source_name=Path(path).name,   # fixed: single filename string
            persist_directory=persist_directory
            )

        self._retriever = self.vector_store.as_retriever(
            search_type="mmr",
            search_kwargs={"k": 5, "filter": {"source_file": {"$in": self.source_names}}}
        )

    def get_all_chunks(self, source_name):
        result = self.vector_store.get(
            where={"source_file": source_name},
            include=["documents", "metadatas"]
        )
        return [
            Document(page_content=doc, metadata=meta)
            for doc, meta in zip(result["documents"], result["metadatas"])
        ]
    
    def retrieve(self, query : str):
        return self._retriever.invoke(query)

