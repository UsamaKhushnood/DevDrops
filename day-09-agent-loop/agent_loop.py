"""A tiny tool-using AI agent loop — standard library only.

The core idea behind every agent framework, stripped to its essentials:

    model decides -> tool runs -> observation goes back -> repeat
    ...until the model answers, or the step budget runs out.

Bring any model: a callable that receives the message history plus the
tool specs and returns either a tool call or a final answer. A ready-made
adapter for OpenAI-compatible chat APIs (OpenAI, OpenRouter, Groq, local
servers, ...) is included, and `ScriptedModel` makes the loop testable
and demo-able with no API key at all.

    from agent_loop import Agent, ScriptedModel, default_tools

    model = ScriptedModel([
        {"type": "tool_call", "name": "calculator",
         "args": {"expression": "19 * 23"}},
        {"type": "final", "content": "19 * 23 = 437"},
    ])
    result = Agent(model, default_tools()).run("What is 19 * 23?")
    print(result.answer)   # 19 * 23 = 437
"""

from __future__ import annotations

import ast
import json
import operator
import os
import urllib.request
from dataclasses import dataclass, field
from typing import Any, Callable

__all__ = [
    "Agent",
    "AgentResult",
    "OpenAICompatibleModel",
    "ScriptedModel",
    "Tool",
    "calculator",
    "default_tools",
    "word_count",
]


@dataclass
class Tool:
    """A function the model may call, described in plain words."""

    name: str
    description: str
    func: Callable[..., Any]
    parameters: dict | None = None  # JSON-schema-ish; inferred if omitted

    def spec(self) -> dict:
        return {
            "name": self.name,
            "description": self.description,
            "parameters": self.parameters
            or {"type": "object", "properties": {}, "additionalProperties": True},
        }

    def run(self, args: dict) -> str:
        result = self.func(**args)
        return result if isinstance(result, str) else json.dumps(result)


@dataclass
class AgentResult:
    answer: str | None
    status: str  # "finished" | "max_steps"
    steps: int  # tool calls executed
    messages: list[dict] = field(default_factory=list)


# A model is any callable: (messages, tool_specs) -> decision dict, where
# decision is {"type": "tool_call", "name": ..., "args": {...}}
#          or {"type": "final", "content": "..."}
Model = Callable[[list[dict], list[dict]], dict]


class Agent:
    def __init__(
        self,
        model: Model,
        tools: list[Tool],
        *,
        max_steps: int = 8,
        system_prompt: str = (
            "You are a helpful assistant. Use the available tools when they "
            "help, then give a final answer."
        ),
    ):
        if max_steps < 1:
            raise ValueError("max_steps must be at least 1")
        names = [t.name for t in tools]
        if len(names) != len(set(names)):
            raise ValueError(f"duplicate tool names: {names}")
        self.model = model
        self.tools = {t.name: t for t in tools}
        self.max_steps = max_steps
        self.system_prompt = system_prompt

    def run(self, task: str) -> AgentResult:
        messages: list[dict] = [
            {"role": "system", "content": self.system_prompt},
            {"role": "user", "content": task},
        ]
        specs = [t.spec() for t in self.tools.values()]
        steps = 0

        while True:
            decision = self.model(messages, specs)
            kind = decision.get("type")

            if kind == "final":
                answer = str(decision.get("content", ""))
                messages.append({"role": "assistant", "content": answer})
                return AgentResult(answer, "finished", steps, messages)

            if kind != "tool_call":
                raise ValueError(f"model returned unknown decision: {decision!r}")

            if steps >= self.max_steps:
                return AgentResult(None, "max_steps", steps, messages)

            name = decision.get("name", "")
            args = decision.get("args") or {}
            if not isinstance(args, dict):
                args = {}
            messages.append(
                {"role": "assistant", "tool_call": {"name": name, "args": args}}
            )
            observation = self._execute(name, args)
            steps += 1
            messages.append(
                {"role": "tool", "name": name, "content": observation}
            )

    def _execute(self, name: str, args: dict) -> str:
        """Run one tool. Errors become observations, never crashes —
        the model sees what went wrong and can correct itself."""
        tool = self.tools.get(name)
        if tool is None:
            known = ", ".join(sorted(self.tools)) or "(none)"
            return f"Error: unknown tool {name!r}. Available tools: {known}"
        try:
            return tool.run(args)
        except Exception as exc:  # noqa: BLE001 - fed back to the model
            return f"Error: {type(exc).__name__}: {exc}"


class ScriptedModel:
    """Replays a fixed list of decisions. For tests and key-free demos."""

    def __init__(self, decisions: list[dict]):
        self._decisions = list(decisions)
        self.calls: list[list[dict]] = []  # message history per call

    def __call__(self, messages: list[dict], tool_specs: list[dict]) -> dict:
        self.calls.append([dict(m) for m in messages])
        if not self._decisions:
            return {"type": "final", "content": "(script exhausted)"}
        return self._decisions.pop(0)


class OpenAICompatibleModel:
    """Adapter for any OpenAI-compatible /chat/completions endpoint.

    Works with OpenAI, OpenRouter, Groq, Together, Ollama's OpenAI layer,
    LM Studio, etc. Defaults read OPENAI_API_KEY / OPENAI_BASE_URL /
    OPENAI_MODEL from the environment.
    """

    def __init__(
        self,
        model: str | None = None,
        *,
        api_key: str | None = None,
        base_url: str | None = None,
        timeout: float = 60.0,
        opener: Callable = urllib.request.urlopen,
    ):
        self.model = model or os.environ.get("OPENAI_MODEL", "gpt-4o-mini")
        self.api_key = api_key if api_key is not None else os.environ.get(
            "OPENAI_API_KEY", ""
        )
        self.base_url = (
            base_url or os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1")
        ).rstrip("/")
        self.timeout = timeout
        self._opener = opener

    def __call__(self, messages: list[dict], tool_specs: list[dict]) -> dict:
        payload: dict[str, Any] = {
            "model": self.model,
            "messages": [self._wire_message(m) for m in messages],
        }
        if tool_specs:
            payload["tools"] = [
                {"type": "function", "function": spec} for spec in tool_specs
            ]
        request = urllib.request.Request(
            f"{self.base_url}/chat/completions",
            data=json.dumps(payload).encode(),
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {self.api_key}",
            },
            method="POST",
        )
        with self._opener(request, timeout=self.timeout) as response:
            data = json.loads(response.read().decode())

        message = data["choices"][0]["message"]
        tool_calls = message.get("tool_calls") or []
        if tool_calls:
            fn = tool_calls[0]["function"]
            try:
                args = json.loads(fn.get("arguments") or "{}")
            except json.JSONDecodeError:
                args = {}
            return {"type": "tool_call", "name": fn["name"], "args": args}
        return {"type": "final", "content": message.get("content") or ""}

    @staticmethod
    def _wire_message(message: dict) -> dict:
        """Translate internal history into chat-completions shape."""
        if "tool_call" in message:
            call = message["tool_call"]
            return {
                "role": "assistant",
                "content": None,
                "tool_calls": [
                    {
                        "id": f"call_{call['name']}",
                        "type": "function",
                        "function": {
                            "name": call["name"],
                            "arguments": json.dumps(call["args"]),
                        },
                    }
                ],
            }
        if message["role"] == "tool":
            return {
                "role": "tool",
                "tool_call_id": f"call_{message['name']}",
                "content": message["content"],
            }
        return {"role": message["role"], "content": message["content"]}


# --------------------------------------------------------------------------
# Built-in demo tools
# --------------------------------------------------------------------------

_OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
    ast.USub: operator.neg,
    ast.UAdd: operator.pos,
}


def calculator(expression: str) -> float:
    """Evaluate an arithmetic expression safely (no eval, AST whitelist)."""

    def evaluate(node: ast.AST) -> float:
        if isinstance(node, ast.Expression):
            return evaluate(node.body)
        if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
            return node.value
        if isinstance(node, ast.BinOp) and type(node.op) in _OPS:
            return _OPS[type(node.op)](evaluate(node.left), evaluate(node.right))
        if isinstance(node, ast.UnaryOp) and type(node.op) in _OPS:
            return _OPS[type(node.op)](evaluate(node.operand))
        raise ValueError(f"unsupported expression: {expression!r}")

    return evaluate(ast.parse(expression, mode="eval"))


def word_count(text: str) -> dict:
    words = text.split()
    return {"words": len(words), "characters": len(text)}


def default_tools() -> list[Tool]:
    return [
        Tool(
            "calculator",
            "Evaluate an arithmetic expression like '19 * 23 + 4'.",
            calculator,
            {
                "type": "object",
                "properties": {"expression": {"type": "string"}},
                "required": ["expression"],
            },
        ),
        Tool(
            "word_count",
            "Count the words and characters in a piece of text.",
            word_count,
            {
                "type": "object",
                "properties": {"text": {"type": "string"}},
                "required": ["text"],
            },
        ),
    ]
