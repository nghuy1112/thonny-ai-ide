import assert from "node:assert/strict";
import { test } from "node:test";
import { extractPythonNotes, parseSolution, runAssistant } from "../assistant";
import { resolveAiModels } from "../src/aiConfig";

test("Python prompts include comments and standalone triple quotes in file order", () => {
  const source = [
    "#!/usr/bin/env python3",
    "# -*- coding: utf-8 -*-",
    '"""Read the input.',
    'Print the answer."""',
    'literal = "# this is part of a string"',
    "value = '''this is an assigned string'''",
    "print(value)  # use C++17",
  ].join("\n");
  assert.equal(extractPythonNotes(source), "Read the input.\nPrint the answer.\nuse C++17");
});

test("Python result drops comments, retains # inside strings and rejects broken syntax", () => {
  const model = "gemini-3.6-flash";
  const text = JSON.stringify({ language: "Python 3", code: '# heading\nprint("#")  # trailing' });
  assert.equal(parseSolution(text, model).text, 'print("#")');
  assert.throws(() => parseSolution(JSON.stringify({ language: "Python", code: "def solve(" }), model));
});

test("quota switches keys in the requested order and forwards the same image through both providers", async t => {
  const slots = ["GEMINI_API_KEY", "GEMINI_API_KEY_2", "OPENAI_API_KEY", "GEMINI_API_KEY_3"];
  const original = slots.map(slot => process.env[slot]);
  t.after(() => slots.forEach((slot, index) => {
    if (original[index] === undefined) delete process.env[slot];
    else process.env[slot] = original[index];
  }));
  slots.forEach((slot, index) => { process.env[slot] = `test-slot-${index + 1}`; });
  const attempts: string[] = [];
  const image = { mimeType: "image/png", data: "aW1hZ2U=" };
  t.mock.method(globalThis, "fetch", async (url: string, request: RequestInit) => {
    const headers = new Headers(request.headers);
    const identifier = headers.get("x-goog-api-key") ?? headers.get("Authorization")?.replace("Bearer ", "");
    attempts.push(identifier ?? "");
    const body = JSON.parse(String(request.body));
    if (url.endsWith("/responses")) {
      assert.equal(body.input[0].content[1].image_url, `data:${image.mimeType};base64,${image.data}`);
      return Response.json({ error: { code: "credit_balance_exhausted" } }, { status: 429 });
    }
    assert.deepEqual(body.contents[0].parts[1].inlineData, image);
    if (identifier !== "test-slot-4") return Response.json({}, { status: 429 });
    const text = JSON.stringify({ language: "Python", code: "print(1)" });
    return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }] });
  });

  const result = await runAssistant({ action: "chat", images: [image], models: resolveAiModels() }, new AbortController().signal);
  assert.equal(result.text, "print(1)");
  assert.deepEqual(attempts, ["test-slot-1", "test-slot-2", "test-slot-3", "test-slot-4"]);
});
