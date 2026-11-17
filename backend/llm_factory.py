import os
from typing import List, Any, Optional, Iterator
from langchain_core.runnables import Runnable, RunnableConfig
from langchain_openrouter import ChatOpenRouter
from openrouter.errors import TooManyRequestsResponseError
from dotenv import load_dotenv

load_dotenv()

# Strictly Gemini LLM models
PREFERRED_MODELS = [
    "google/gemini-2.5-flash-lite",
    "google/gemini-2.5-flash",
]


class FallbackLLM(Runnable[Any, Any]):
    """
    A native LangChain Runnable LLM wrapper that defaults to Gemini and automatically 
    falls back to free OpenRouter models if rate limits or quota errors occur.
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
            except Exception as e:
                err_str = str(e)
                # If OpenRouter rejects request due to credit/max_tokens buffer, retry with affordable tokens
                if "fewer max_tokens" in err_str or "can only afford" in err_str:
                    try:
                        import re
                        m = re.search(r"can only afford (\d+)", err_str)
                        reduced = max(512, int(m.group(1)) - 50) if m else 1500
                        print(f"[FallbackLLM] Retrying '{model_name}' with affordable max_tokens={reduced}...")
                        retry_llm = ChatOpenRouter(
                            model=model_name,
                            temperature=self.temperature,
                            max_tokens=reduced,
                            api_key=os.getenv("OPENROUTER_API_KEY", "").strip()
                        )
                        return retry_llm.invoke(input, config=config, **kwargs)
                    except Exception as retry_err:
                        print(f"[FallbackLLM] Retry for '{model_name}' failed: {retry_err}")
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

    def with_structured_output(self, schema: Any) -> "FallbackStructuredLLM":
        """Returns a FallbackStructuredLLM that automatically falls back across models at runtime."""
        return FallbackStructuredLLM(schema=schema, temperature=self.temperature, max_tokens=self.max_tokens)


class FallbackStructuredLLM(Runnable[Any, Any]):
    """
    A LangChain Runnable that wraps with_structured_output with automatic
    runtime fallback across PREFERRED_MODELS if rate limits or errors occur.
    """
    def __init__(self, schema: Any, temperature: float = 0.2, max_tokens: int = 4096):
        super().__init__()
        self.schema = schema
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
        if not os.getenv("OPENROUTER_API_KEY", "").strip():
            raise RuntimeError("OPENROUTER_API_KEY is not set.")
        last_error = None
        for model_name in PREFERRED_MODELS:
            try:
                llm = self._get_llm_instance(model_name).with_structured_output(self.schema)
                res = llm.invoke(input, config=config, **kwargs)
                return res
            except Exception as e:
                err_str = str(e)
                if "fewer max_tokens" in err_str or "can only afford" in err_str:
                    try:
                        import re
                        m = re.search(r"can only afford (\d+)", err_str)
                        reduced = max(512, int(m.group(1)) - 50) if m else 1500
                        print(f"[FallbackStructuredLLM] Retrying '{model_name}' with affordable max_tokens={reduced}...")
                        retry_instance = ChatOpenRouter(
                            model=model_name,
                            temperature=self.temperature,
                            max_tokens=reduced,
                            api_key=os.getenv("OPENROUTER_API_KEY", "").strip()
                        )
                        retry_llm = retry_instance.with_structured_output(self.schema)
                        return retry_llm.invoke(input, config=config, **kwargs)
                    except Exception as retry_err:
                        print(f"[FallbackStructuredLLM] Retry for '{model_name}' failed: {retry_err}")
                print(f"[FallbackStructuredLLM] Model '{model_name}' failed ({e}). Falling back...")
                last_error = e

        raise RuntimeError(f"[FallbackStructuredLLM] All models failed. Last error: {last_error}")


def get_llm(temperature: float = 0.2, max_tokens: int = 4096) -> FallbackLLM:
    return FallbackLLM(temperature=temperature, max_tokens=max_tokens)
