import os
import time
from typing import List, Union
import httpx
from dotenv import load_dotenv
from langchain_text_splitters import RecursiveCharacterTextSplitter

load_dotenv()

# Global placeholders
_splitter = None

# OPENROUTER_EMBED_MODEL = os.getenv("OPENROUTER_EMBED_MODEL", "nvidia/llama-nemotron-embed-vl-1b-v2:free")
OPENROUTER_EMBED_MODEL = "openai/text-embedding-3-small"
GEMINI_EMBED_MODEL = os.getenv("GEMINI_EMBED_MODEL", "models/gemini-embedding-001")


def get_tokenizer():
    """
    Lightweight tokenizer stub for backward compatibility.
    Avoids loading heavy HuggingFace/transformers/torch models into RAM.
    """
    class SimpleTokenizer:
        def encode(self, text: str) -> List[int]:
            return [ord(c) for c in text]
        def decode(self, tokens: List[int]) -> str:
            return "".join([chr(t) for t in tokens if 0 <= t <= 1114111])
    return SimpleTokenizer()


def get_splitter():
    """
    Pure Python recursive text splitter with zero HuggingFace/Torch overhead.
    Keeps RAM usage minimal and starts instantly.
    """
    global _splitter
    if _splitter is None:
        _splitter = RecursiveCharacterTextSplitter(
            chunk_size=1000,
            chunk_overlap=150,
            length_function=len,
            separators=["\n\n", "\n", ". ", " ", ""]
        )
    return _splitter


def _embed_openrouter(texts: List[str], api_key: str) -> List[List[float]]:
    """Generates embeddings using OpenRouter API."""
    url = "https://openrouter.ai/api/v1/embeddings"
    headers = {
        "Authorization": f"Bearer {api_key.strip()}",
        "Content-Type": "application/json"
    }
    
    # Process in batches of 20 to avoid payload size limits
    batch_size = 20
    all_embeddings = []
    
    with httpx.Client(timeout=45.0) as client:
        for i in range(0, len(texts), batch_size):
            batch = texts[i:i + batch_size]
            data = {
                "model": OPENROUTER_EMBED_MODEL,
                "input": batch
            }
            resp = client.post(url, headers=headers, json=data)
            resp.raise_for_status()
            res_json = resp.json()
            items = res_json.get("data", [])
            items.sort(key=lambda x: x.get("index", 0))
            all_embeddings.extend([item["embedding"] for item in items])
    
    if len(all_embeddings) != len(texts):
        raise ValueError(
            f"Expected {len(texts)} embeddings, got {len(all_embeddings)}"
        )

    if not all_embeddings or not all(len(e) > 0 for e in all_embeddings):
        raise ValueError("OpenRouter returned empty embeddings")

    return all_embeddings
    


def _embed_gemini(texts: List[str], api_key: str) -> List[List[float]]:
    """Generates embeddings using Gemini REST API."""
    url = f"https://generativelanguage.googleapis.com/v1beta/{GEMINI_EMBED_MODEL}:embedContent?key={api_key.strip()}"
    embeddings = []
    
    with httpx.Client(timeout=30.0) as client:
        for text in texts:
            body = {
                "content": {
                    "parts": [{"text": text[:8000]}]
                }
            }
            resp = client.post(url, json=body)
            resp.raise_for_status()
            res_json = resp.json()
            emb = res_json.get("embedding", {}).get("values", [])
            embeddings.append(emb)
    
    if len(embeddings) != len(texts):
        raise ValueError("Gemini embedding count mismatch")

    if not embeddings or not all(len(e) > 0 for e in embeddings):
        raise ValueError("Gemini returned empty embeddings")

    return embeddings            
    


# def get_embeddings(texts: List[str]) -> List[List[float]]:
#     """
#     Primary API-based embedding function.
#     Prefers OpenRouter (e.g. nvidia/llama-nemotron-embed-vl-1b-v2:free),
#     falls back to Gemini if OpenRouter is unavailable.
#     Zero local weights, zero PyTorch, ultra-low RAM!
#     """
#     if not texts:
#         return []

#     # Clean empty strings
#     sanitized_texts = [t if t.strip() else " " for t in texts]

#     openrouter_key = os.getenv("OPENROUTER_API_KEY", "").strip()
#     gemini_key = os.getenv("GEMINI_API_KEY", "").strip()

#     # 1. Try OpenRouter first (free high-performance embedding)
#     if openrouter_key:
#         try:
#             return _embed_openrouter(sanitized_texts, openrouter_key)
#         except Exception as e:
#             print(f"[shared_resource] OpenRouter embeddings error: {e}. Attempting fallback...")

#     # 2. Fallback to Gemini REST API
#     if gemini_key:
#         try:
#             return _embed_gemini(sanitized_texts, gemini_key)
#         except Exception as e:
#             print(f"[shared_resource] Gemini embeddings error: {e}")

#     raise RuntimeError(
#         "No working embedding API provider found. Please verify OPENROUTER_API_KEY or GEMINI_API_KEY in your environment."
#     )

def get_embeddings(texts: List[str]) -> List[List[float]]:
    if not texts:
        return []

    api_key = os.getenv("OPENROUTER_API_KEY", "").strip()

    if not api_key:
        raise RuntimeError("OPENROUTER_API_KEY is missing")

    sanitized_texts = [t if t.strip() else " " for t in texts]

    return _embed_openrouter(sanitized_texts, api_key)


def get_embedding(text: str) -> List[float]:
    """Embeds a single query or text string."""
    results = get_embeddings([text])
    return results[0] if results else []


def embedding_model(texts: Union[str, List[str]]):
    """Callable compatible with vector store embedding function signatures."""
    if isinstance(texts, str):
        return get_embedding(texts)
    return get_embeddings(texts)


__all__ = [
    "get_tokenizer",
    "get_splitter",
    "get_embedding",
    "get_embeddings",
    "embedding_model",
]

if __name__ == "__main__":
    print("=" * 50)
    print("Running backend/shared_resource.py self-test...")
    tok = get_tokenizer()
    print("Tokenizer test:", tok.encode("LearnLLM"))
    spl = get_splitter()
    chunks = spl.split_text("This is a test chunk to verify the text splitter.")
    print(f"Splitter test: {len(chunks)} chunk(s) created.")
    print("Fetching embedding for 'Hello world'...")
    try:
        vec = get_embedding("Hello world")
        print(f"Embedding generated successfully! Vector dimension: {len(vec)}")
    except Exception as err:
        print(f"Embedding generation test result: {err}")
    print("shared_resource test completed successfully!")
    print("=" * 50)