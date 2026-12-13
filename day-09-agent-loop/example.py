"""Run the agent loop end-to-end — no API key needed.

A tiny hand-written "model" stands in for an LLM: it asks for the
calculator first, reads the observation, then composes its final
answer from what the tool actually returned. Swap `demo_model` for
OpenAICompatibleModel() (with OPENAI_API_KEY set) to use a real LLM.
"""

from agent_loop import Agent, OpenAICompatibleModel, default_tools
import os


def demo_model(messages, tool_specs):
    observations = [m for m in messages if m["role"] == "tool"]
    if not observations:
        return {"type": "tool_call", "name": "calculator",
                "args": {"expression": "1450 * 0.85 + 300"}}
    if len(observations) == 1:
        return {"type": "tool_call", "name": "word_count",
                "args": {"text": "small tools shipped daily build real skills"}}
    price, count = observations[0]["content"], observations[1]["content"]
    return {"type": "final",
            "content": f"Discounted total: {price}. "
                       f"Tagline stats: {count}."}


def main():
    if os.environ.get("OPENAI_API_KEY"):
        model = OpenAICompatibleModel()
        task = "What is 1450 * 0.85 + 300? Use the calculator tool."
    else:
        model = demo_model
        task = "Work out my discounted total and check my tagline."

    result = Agent(model, default_tools()).run(task)
    for message in result.messages:
        if message["role"] == "assistant" and "tool_call" in message:
            call = message["tool_call"]
            print(f"-> tool call: {call['name']}({call['args']})")
        elif message["role"] == "tool":
            print(f"<- {message['name']} returned: {message['content']}")
    print(f"\n[{result.status}, {result.steps} tool calls] {result.answer}")


if __name__ == "__main__":
    main()
