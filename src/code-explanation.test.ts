import { test } from "node:test";
import assert from "node:assert/strict";
import {
  codeBlockText,
  codeExplanationRequest,
  maxChatQuestionLength,
  maxExplanationCodeLength,
} from "./code-explanation.js";

test("explanation requests preserve indentation, blank lines and nested fences without letting code end the block", () => {
  const code =
    '\nfunction example() {\n\tconst markdown = `\n```python\nprint("ahoj")\n```\n~~~\n`;\n\n  return markdown;\n}\n';
  for (const sk of [false, true]) {
    const request = codeExplanationRequest(
      code,
      "detailed",
      "  recursion  ",
      sk,
    );
    const start = request.indexOf("\n\n") + 2;
    const fence = request.slice(start, request.indexOf("\n", start));
    assert.match(fence, /^(?:`{4,}|~{4,})$/);
    assert.equal(
      request.slice(start + fence.length + 1, -(fence.length + 1)),
      code,
    );
    assert.match(request, sk ? /podrobná/ : /detailed/);
    assert.match(request, /: recursion\n/);
    assert.ok(request.length <= maxChatQuestionLength);
  }
});

test("maximum ordinary snippet and focus fit the existing IPC message limit", () => {
  for (const sk of [false, true]) {
    const request = codeExplanationRequest(
      "x".repeat(maxExplanationCodeLength),
      "beginner",
      "x".repeat(300),
      sk,
    );
    assert.ok(request.length < maxChatQuestionLength);
  }
});

test("code extraction keeps all highlighted tokens and original whitespace", () => {
  assert.equal(
    codeBlockText({
      children: [
        { value: "\n  " },
        { children: [{ value: "const" }] },
        { value: " x = " },
        { children: [{ children: [{ value: '"<script>"' }] }] },
        { value: ";\n\n" },
      ],
    }),
    '\n  const x = "<script>";\n\n',
  );
});
