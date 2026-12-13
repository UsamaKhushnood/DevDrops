# Agent Loop — a tiny tool-using AI agent

Day 9 of [DevDrops](../): the core loop behind every AI agent framework,
stripped to ~250 lines of standard-library Python. No dependencies.

```
model decides → tool runs → observation goes back → repeat
…until the model answers, or the step budget runs out.
```

## Why

Frameworks hide this loop; building it once by hand makes tool calling,
observations, error recovery and step limits obvious. The model is just
a callable, so the same loop runs against a real LLM, a local server, or
a scripted fake in tests.

## Quick start (no API key)

```bash
python3 example.py
```

```
-> tool call: calculator({'expression': '1450 * 0.85 + 300'})
<- calculator returned: 1532.5
-> tool call: word_count({'text': 'small tools shipped daily build real skills'})
<- word_count returned: {"words": 7, "characters": 43}

[finished, 2 tool calls] Discounted total: 1532.5. Tagline stats: {"words": 7, "characters": 43}.
```

## Use a real LLM

Any OpenAI-compatible endpoint works (OpenAI, OpenRouter, Groq, Ollama's
OpenAI layer, LM Studio…):

```bash
export OPENAI_API_KEY=sk-...
export OPENAI_BASE_URL=https://openrouter.ai/api/v1   # optional
export OPENAI_MODEL=openai/gpt-4o-mini                # optional
python3 example.py
```

Or in code:

```python
from agent_loop import Agent, OpenAICompatibleModel, Tool, default_tools

agent = Agent(OpenAICompatibleModel(), default_tools(), max_steps=8)
result = agent.run("What is 19 * 23, and how many words are in this sentence?")
print(result.status, result.answer)
```

## Add your own tool

```python
def get_price(sku: str) -> dict:
    return {"sku": sku, "price": 4999}

tools = default_tools() + [
    Tool("get_price", "Look up a product price by SKU.", get_price,
         {"type": "object",
          "properties": {"sku": {"type": "string"}},
          "required": ["sku"]}),
]
```

## Design notes

- **Errors are observations, not crashes.** An unknown tool name or a
  tool exception is fed back to the model as text, so it can correct
  itself — the same recovery pattern production agents use.
- **Step budget.** `max_steps` caps tool calls; a model stuck in a loop
  ends with `status="max_steps"` instead of running forever.
- **Safe calculator.** The built-in calculator walks an AST whitelist —
  no `eval`, so expressions like `__import__('os')` are rejected.
- **Testable.** `ScriptedModel` replays fixed decisions, so the whole
  loop is unit-tested with no network and no key. The OpenAI adapter is
  tested against a fake transport, including history translation.

## Tests

```bash
python3 -m unittest test_agent_loop -v   # 14 tests
```

## Files

| File | What |
|---|---|
| `agent_loop.py` | The loop, `Tool`, `ScriptedModel`, OpenAI-compatible adapter, built-in tools |
| `example.py` | Runnable demo (scripted model, or a real LLM if a key is set) |
| `test_agent_loop.py` | 14 unit tests, no network |
