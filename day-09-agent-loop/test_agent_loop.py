"""Tests for agent_loop. Run: python3 -m unittest test_agent_loop -v"""

import io
import json
import unittest

from agent_loop import (
    Agent,
    OpenAICompatibleModel,
    ScriptedModel,
    Tool,
    calculator,
    default_tools,
    word_count,
)


def scripted(*decisions):
    return ScriptedModel(list(decisions))


class LoopTests(unittest.TestCase):
    def test_final_answer_without_tools(self):
        model = scripted({"type": "final", "content": "hello"})
        result = Agent(model, default_tools()).run("hi")
        self.assertEqual(result.status, "finished")
        self.assertEqual(result.answer, "hello")
        self.assertEqual(result.steps, 0)

    def test_tool_call_then_final(self):
        model = scripted(
            {"type": "tool_call", "name": "calculator",
             "args": {"expression": "19 * 23"}},
            {"type": "final", "content": "437"},
        )
        result = Agent(model, default_tools()).run("19*23?")
        self.assertEqual(result.answer, "437")
        self.assertEqual(result.steps, 1)
        tool_msgs = [m for m in result.messages if m["role"] == "tool"]
        self.assertEqual(tool_msgs[0]["content"], "437")

    def test_observation_is_fed_back_to_model(self):
        seen = []

        def model(messages, specs):
            seen.append([m.get("content") for m in messages])
            if len(seen) == 1:
                return {"type": "tool_call", "name": "word_count",
                        "args": {"text": "one two three"}}
            return {"type": "final", "content": "done"}

        Agent(model, default_tools()).run("count")
        self.assertIn('{"words": 3, "characters": 13}', seen[1])

    def test_unknown_tool_becomes_observation_not_crash(self):
        model = scripted(
            {"type": "tool_call", "name": "nope", "args": {}},
            {"type": "final", "content": "recovered"},
        )
        result = Agent(model, default_tools()).run("x")
        self.assertEqual(result.answer, "recovered")
        tool_msg = [m for m in result.messages if m["role"] == "tool"][0]
        self.assertIn("unknown tool 'nope'", tool_msg["content"])
        self.assertIn("calculator", tool_msg["content"])

    def test_tool_exception_becomes_observation(self):
        model = scripted(
            {"type": "tool_call", "name": "calculator",
             "args": {"expression": "1 / 0"}},
            {"type": "final", "content": "cannot divide by zero"},
        )
        result = Agent(model, default_tools()).run("x")
        tool_msg = [m for m in result.messages if m["role"] == "tool"][0]
        self.assertIn("ZeroDivisionError", tool_msg["content"])
        self.assertEqual(result.status, "finished")

    def test_max_steps_stops_runaway_model(self):
        def always_tool(messages, specs):
            return {"type": "tool_call", "name": "calculator",
                    "args": {"expression": "1 + 1"}}

        result = Agent(always_tool, default_tools(), max_steps=3).run("loop")
        self.assertEqual(result.status, "max_steps")
        self.assertIsNone(result.answer)
        self.assertEqual(result.steps, 3)

    def test_bad_decision_raises(self):
        model = scripted({"type": "shrug"})
        with self.assertRaises(ValueError):
            Agent(model, default_tools()).run("x")

    def test_duplicate_tool_names_rejected(self):
        tools = [Tool("a", "one", lambda: 1), Tool("a", "two", lambda: 2)]
        with self.assertRaises(ValueError):
            Agent(scripted(), tools)

    def test_custom_tool(self):
        shout = Tool("shout", "Uppercase text", lambda text: text.upper())
        model = scripted(
            {"type": "tool_call", "name": "shout", "args": {"text": "hey"}},
            {"type": "final", "content": "HEY"},
        )
        result = Agent(model, [shout]).run("shout hey")
        tool_msg = [m for m in result.messages if m["role"] == "tool"][0]
        self.assertEqual(tool_msg["content"], "HEY")


class BuiltinToolTests(unittest.TestCase):
    def test_calculator_arithmetic(self):
        self.assertEqual(calculator("2 + 3 * 4"), 14)
        self.assertEqual(calculator("(2 + 3) * 4"), 20)
        self.assertEqual(calculator("-5 + 2 ** 3"), 3)
        self.assertEqual(calculator("7 // 2"), 3)
        self.assertEqual(calculator("7 % 2"), 1)

    def test_calculator_rejects_code(self):
        for bad in ["__import__('os')", "open('x')", "x + 1", "[1,2][0]"]:
            with self.assertRaises(ValueError, msg=bad):
                calculator(bad)

    def test_word_count(self):
        self.assertEqual(word_count("one two  three"),
                         {"words": 3, "characters": 14})
        self.assertEqual(word_count(""), {"words": 0, "characters": 0})


class FakeResponse(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()


class OpenAIAdapterTests(unittest.TestCase):
    def make_model(self, reply):
        captured = {}

        def opener(request, timeout=None):
            captured["url"] = request.full_url
            captured["auth"] = request.headers.get("Authorization")
            captured["payload"] = json.loads(request.data.decode())
            return FakeResponse(json.dumps(reply).encode())

        model = OpenAICompatibleModel(
            "test-model", api_key="sk-test",
            base_url="https://example.test/v1/", opener=opener,
        )
        return model, captured

    def test_parses_tool_call_reply(self):
        reply = {"choices": [{"message": {"content": None, "tool_calls": [
            {"id": "c1", "type": "function", "function": {
                "name": "calculator",
                "arguments": '{"expression": "2 + 2"}'}}]}}]}
        model, captured = self.make_model(reply)
        decision = model(
            [{"role": "user", "content": "2+2?"}],
            [t.spec() for t in default_tools()],
        )
        self.assertEqual(decision, {"type": "tool_call", "name": "calculator",
                                    "args": {"expression": "2 + 2"}})
        self.assertEqual(captured["url"],
                         "https://example.test/v1/chat/completions")
        self.assertEqual(captured["auth"], "Bearer sk-test")
        self.assertEqual(captured["payload"]["tools"][0]["type"], "function")

    def test_parses_final_reply_and_sends_history(self):
        reply = {"choices": [{"message": {"content": "It is 4."}}]}
        model, captured = self.make_model(reply)
        history = [
            {"role": "user", "content": "2+2?"},
            {"role": "assistant",
             "tool_call": {"name": "calculator",
                           "args": {"expression": "2 + 2"}}},
            {"role": "tool", "name": "calculator", "content": "4"},
        ]
        decision = model(history, [])
        self.assertEqual(decision, {"type": "final", "content": "It is 4."})
        wire = captured["payload"]["messages"]
        self.assertEqual(wire[1]["tool_calls"][0]["function"]["name"],
                         "calculator")
        self.assertEqual(wire[2]["role"], "tool")
        self.assertEqual(wire[2]["tool_call_id"], "call_calculator")
        self.assertNotIn("tools", captured["payload"])


if __name__ == "__main__":
    unittest.main()
