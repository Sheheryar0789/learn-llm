import os
from typing import List, Any, Optional, Iterator
from langchain_core.runnables import Runnable, RunnableConfig
from langchain_openrouter import ChatOpenRouter
from openrouter.errors import TooManyRequestsResponseError
from dotenv import load_dotenv

load_dotenv()

# List of models in order of priority: Primary Gemini -> Free Qwen & fallback models
PREFERRED_MODELS = [
    "google/gemini-2.5-flash-lite",
    "google/gemini-2.5-flash",
    "qwen/qwen3.8-27b:free",
    "liquid/lfm-2.5-2.6b:free",
]


class FallbackLLM(Runnable[Any, Any]):
    """
    A native LangChain Runnable LLM wrapper that defaults to Gemini and automatically 
    falls back to qwen/qwen3.8-27b:free or alternative free OpenRouter models if rate 
    limits or quota errors occur.
    """
    def __init__(self, temperature: float = 0.2, max_tokens: int = 4096):
        super().__init__()
        self.temperature = temperature
        self.max_tokens = max_tokens

    def _get_llm_instance(self, model_name: str) -> ChatOpenRouter:
        key = os.getenv("OPENROUTER_API_KEY", "").strip() or "missing_openrouter_api_key"
        return ChatOpenRouter(
            model=model_name,
            temperature=self.temperature,
            max_tokens=self.max_tokens,
            api_key=key
        )

    def invoke(self, input: Any, config: Optional[RunnableConfig] = None, **kwargs) -> Any:
        """Invokes the model, falling back through PREFERRED_MODELS if an error occurs."""
        if not os.getenv("OPENROUTER_API_KEY", "").strip():
            raise RuntimeError("OPENROUTER_API_KEY is not set. Please add it in your Vercel Environment Variables.")
        last_error = None
        for model_name in PREFERRED_MODELS:
            try:
                llm = self._get_llm_instance(model_name)
                res = llm.invoke(input, config=config, **kwargs)
                return res
            except (TooManyRequestsResponseError, Exception) as e:
                print(f"[FallbackLLM] Model '{model_name}' failed ({e}). Falling back...")
                last_error = e

        raise RuntimeError(f"[FallbackLLM] All models failed. Last error: {last_error}")

    def stream(self, input: Any, config: Optional[RunnableConfig] = None, **kwargs) -> Iterator[Any]:
        """Streams responses with automatic model fallback on failure."""
        for model_name in PREFERRED_MODELS:
            try:
                llm = self._get_llm_instance(model_name)
                generator = llm.stream(input, config=config, **kwargs)
                first_chunk = next(generator, None)
                if first_chunk:
                    yield first_chunk
                for chunk in generator:
                    yield chunk
                return
            except Exception as e:
                print(f"[FallbackLLM Stream] Model '{model_name}' failed ({e}). Falling back...")

    def with_structured_output(self, schema: Any):
        """Wraps model with structured output, supporting fallback."""
        for model_name in PREFERRED_MODELS:
            try:
                llm = self._get_llm_instance(model_name).with_structured_output(schema)
                return llm
            except Exception as e:
                print(f"[FallbackLLM Structured] Model '{model_name}' failed ({e}). Trying next...")
        
        # Fallback default
        return self._get_llm_instance(PREFERRED_MODELS[0]).with_structured_output(schema)


def get_llm(temperature: float = 0.2, max_tokens: int = 4096) -> FallbackLLM:
    return FallbackLLM(temperature=temperature, max_tokens=max_tokens)
