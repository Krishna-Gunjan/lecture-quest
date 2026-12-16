"""A small client for a local Ollama server: chat with a JSON-schema-constrained reply,
validated with pydantic and retried with the validation error when it does not fit.
This module never starts, stops or configures Ollama; it only talks to it."""
from __future__ import annotations

import copy
import json
import logging
import os
from typing import Any, TypeVar

import httpx
from pydantic import BaseModel, ValidationError

log = logging.getLogger(__name__)
T = TypeVar("T", bound=BaseModel)

HOST = os.environ.get("OLLAMA_HOST", "http://localhost:11434").rstrip("/")
if not HOST.startswith("http"):
    HOST = "http://" + HOST


class OllamaUnavailable(RuntimeError):
    pass


def inline_refs(schema: dict[str, Any]) -> dict[str, Any]:
    """Replace every local $ref with its definition, so grammar converters need no resolver."""
    defs = schema.get("$defs", {})

    def walk(node: Any) -> Any:
        if isinstance(node, dict):
            if "$ref" in node:
                name = node["$ref"].split("/")[-1]
                return walk(copy.deepcopy(defs[name]))
            return {k: walk(v) for k, v in node.items() if k != "$defs"}
        if isinstance(node, list):
            return [walk(v) for v in node]
        return node

    return walk(schema)


def check(model: str) -> None:
    try:
        r = httpx.get(f"{HOST}/api/tags", timeout=5)
        r.raise_for_status()
    except httpx.HTTPError as e:
        raise OllamaUnavailable(
            f"Ollama is not answering at {HOST} ({type(e).__name__}). Start the Ollama app, then retry."
        ) from e
    names = {m["name"] for m in r.json().get("models", [])}
    if model not in names and f"{model}:latest" not in names:
        raise OllamaUnavailable(f"Ollama has no model {model!r}; it has: {', '.join(sorted(names)) or 'none'}")


def chat_json(model: str, system: str, user: str, out: type[T], *, retries: int = 2, think: bool = False,
              num_ctx: int = 12288, num_predict: int | None = None, temperature: float = 0.2,
              timeout: float = 600) -> T:
    """think=True lets a thinking model reason before it writes the JSON (slower, more careful);
    the reasoning comes back separately and is not parsed."""
    schema = inline_refs(out.model_json_schema())
    messages = [{"role": "system", "content": system}, {"role": "user", "content": user}]
    last_err = ""
    for attempt in range(retries + 1):
        body = {
            "model": model, "messages": messages, "format": schema, "stream": False, "think": think,
            "options": {"temperature": temperature, "num_ctx": num_ctx,
                        **({"num_predict": num_predict} if num_predict else {})},
        }
        r = httpx.post(f"{HOST}/api/chat", json=body, timeout=timeout)
        r.raise_for_status()
        content = r.json()["message"]["content"]
        try:
            return out.model_validate_json(content)
        except ValidationError as e:
            last_err = str(e)[:1500]
            log.warning("Ollama reply did not fit the schema (attempt %d): %s", attempt + 1, last_err[:200])
            messages = messages[:2] + [
                {"role": "assistant", "content": content},
                {"role": "user", "content": f"That JSON did not validate:\n{last_err}\nReturn the corrected JSON only."},
            ]
    raise ValueError(f"Ollama could not produce valid {out.__name__}: {last_err}")


def dumps(obj: Any) -> str:
    return json.dumps(obj, ensure_ascii=False, indent=1)
