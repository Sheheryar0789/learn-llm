#this guy knows how to retrieve the embedded documents
from langchain_chroma import Chroma
from .ingestor import Ingestor
from pathlib import Path
from .shared_resource import embedding_model
class Retriever:

    def __init__(self, source_name, path=None, persist_directory="./chroma_db"):

        # self.source_name = Path(path).name
        self.source_name = source_name

        self.vector_store = Chroma(
            persist_directory=persist_directory,
            embedding_function=embedding_model,
        )

        existing = self.vector_store.get(
            where={"source_file": self.source_name}
        )
        already_ingested = len(existing['ids']) > 0

        if not already_ingested:
            if path is None:
                raise ValueError(f"No stored data for '{source_name} and no path given to ingest it.'")

            raw_documents = Ingestor.ingest_pdf(path) 

            self.vector_store = Ingestor.chunk_and_store(
                documents=raw_documents, 
                source_name = self.source_name,
                persist_directory=persist_directory
            )

        self._retriever = self.vector_store.as_retriever(
            search_type="mmr",
            search_kwargs={"k":5, "filter" : {"source_file" : self.source_name}}
        )
    
    def retrieve(self, query : str):
        return self._retriever.invoke(query)

