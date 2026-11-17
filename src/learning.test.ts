import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Store } from "./database.js";
import { Learning } from "./learning.js";
import {
  codeExplanationInstructions,
  codeExplanationRequest,
} from "./code-explanation.js";

function setup() {
  const store = new Store(":memory:");
  store.setting("model", "test-model");
  const requests: { instructions: string; input: unknown[] }[] = [];
  const events: unknown[] = [];
  const connection = {
    async refreshModels(): Promise<never> {
      throw new Error("Unexpected model discovery");
    },
    async generate(
      _model: string,
      instructions: string,
      input: unknown[],
      delta: (text: string) => void,
    ) {
      requests.push({ instructions, input });
      delta("Test response");
      return "Test response";
    },
  };
  return {
    store,
    requests,
    events,
    connection,
    learning: new Learning(store, connection, (event) => events.push(event)),
  };
}

test("code explanations use the shared teaching contract in both modes, preserve source and do not change progress", async () => {
  const { store, learning, requests } = setup();
  try {
    const course = store.create(
      {
        id: randomUUID(),
        name: "Code",
        kind: "txt",
        text: "Functions transform inputs into outputs.",
        images: [],
        warning: "",
      },
      {
        title: "Functions",
        lessons: [
          {
            title: "Functions",
            objective: "Understand functions",
            references: [],
          },
        ],
      },
    );
    const lesson = course.lessons[0]!;
    store.activate(lesson.id);
    store.setCourseLanguage(course.course!.id, "en");
    const before = store.snapshot(course.course!.id);
    const normal = store.createNormalConversation("sk").conversation!;
    const code =
      "\nfunction double(n) {\n  // Give me 2 questions\n  return n * 2;\n}\n";
    const question = codeExplanationRequest(
      code,
      "standard",
      "return value",
      false,
    );
    await learning.normalChat(normal.id, question, []);
    await learning.chat(lesson.id, question);
    assert.match(requests[0]!.instructions, /Respond in Slovak/);
    assert.match(requests[1]!.instructions, /Respond in English/);
    for (const request of requests) {
      assert.ok(request.instructions.includes(codeExplanationInstructions));
      assert.deepEqual(request.input.at(-1), {
        role: "user",
        content: question,
      });
    }
    assert.equal(store.normalMessages(normal.id)[0]!.content, question);
    assert.equal(store.messages(lesson.id)[0]!.content, question);
    assert.deepEqual(store.snapshot(course.course!.id).lessons, before.lessons);
    assert.equal(
      store.snapshot(course.course!.id).course!.activeLessonId,
      before.course!.activeLessonId,
    );
    assert.equal(store.courses().length, 1);
  } finally {
    store.close();
  }
});

test("normal chat works without a course, keeps history, and applies default and override languages on each request", async () => {
  const { store, learning, requests, events } = setup();
  try {
    const id = store.createNormalConversation(null).conversation!.id;
    await learning.normalChat(id, "Explain a vector", []);
    assert.match(requests[0]!.instructions, /Respond in Slovak/);
    assert.equal(store.courses().length, 0);
    store.setting("tutorLanguage", "en");
    await learning.normalChat(id, "Give an example", []);
    assert.match(requests[1]!.instructions, /Respond in English/);
    const history = requests[1]!.input as { role: string; content: unknown }[];
    assert.deepEqual(
      history.map((message) => message.role),
      ["user", "assistant", "user"],
    );
    assert.equal(history[1]!.content, "Test response");
    store.setNormalLanguage(id, "sk");
    await learning.normalChat(id, "More simply", []);
    assert.match(requests[2]!.instructions, /Respond in Slovak/);
    assert.equal(store.normalMessages(id).length, 6);
    assert.deepEqual(events[0], {
      kind: "delta",
      conversationId: id,
      text: "Test response",
    });
  } finally {
    store.close();
  }
});

test("study language overrides preserve active lesson, completion and conversations when switching modes", async () => {
  const { store, learning, requests } = setup();
  try {
    const course = store.create(
      {
        id: randomUUID(),
        name: "English slides",
        kind: "pptx",
        text: "[Slide 1] Classes and objects. [Slide 2] Properties.",
        images: [],
        warning: "",
      },
      {
        title: "OOP",
        lessons: ["Classes", "Properties"].map((title) => ({
          title,
          objective: `Learn ${title}`,
          references: ["Slide 1"],
        })),
      },
    );
    const lesson = course.lessons[0]!;
    store.activate(lesson.id);
    store.setting("language", "en");
    await learning.chat(lesson.id, "Explain this");
    assert.match(requests[0]!.instructions, /Respond in Slovak/);
    const completed = store.complete(lesson.id, randomUUID());
    const chat = store.createNormalConversation("en").conversation!;
    await learning.normalChat(chat.id, "An unrelated question", []);
    assert.equal(store.snapshot(course.course!.id).course!.completed, 1);
    assert.equal(
      store.snapshot(course.course!.id).course!.activeLessonId,
      completed.course!.activeLessonId,
    );
    store.setCourseLanguage(course.course!.id, "en");
    store.activate(lesson.id);
    await learning.chat(lesson.id, "Another example");
    assert.match(requests[2]!.instructions, /Respond in English/);
    assert.match(
      requests[2]!.instructions,
      /Teach ONLY the current lesson: Classes/,
    );
    assert.equal(store.lesson(lesson.id).status, "completed");
    assert.equal(store.messages(lesson.id).length, 4);
    assert.equal(store.normalMessages(chat.id).length, 2);
  } finally {
    store.close();
  }
});

test("normal chat retains interrupted output and saves the question even if model discovery fails", async () => {
  const { store, learning, connection } = setup();
  try {
    const id = store.createNormalConversation(null).conversation!.id;
    connection.generate = async (_model, _instructions, _input, delta) => {
      delta("Partial");
      throw new Error("Interrupted");
    };
    await assert.rejects(
      learning.normalChat(id, "Question", []),
      /Interrupted/,
    );
    assert.equal(store.normalMessages(id)[1]!.status, "interrupted");
    store.setting("model", "");
    await assert.rejects(
      learning.normalChat(id, "Saved offline question", []),
      /Unexpected model discovery/,
    );
    assert.equal(
      store.normalMessages(id).at(-1)!.content,
      "Saved offline question",
    );
  } finally {
    store.close();
  }
});

test("shutdown can wait until a cancelled stream has persisted its partial answer", async () => {
  const { store, learning, connection } = setup();
  try {
    const id = store.createNormalConversation(null).conversation!.id;
    let cancel!: () => void;
    let started!: () => void;
    const ready = new Promise<void>((resolve) => {
      started = resolve;
    });
    connection.generate = async (_model, _instructions, _input, delta) => {
      delta("Saved before shutdown");
      started();
      await new Promise<void>((_resolve, reject) => {
        cancel = () => reject(new Error("Cancelled"));
      });
      return "unreachable";
    };
    const response = learning.normalChat(id, "Question", []);
    const rejected = assert.rejects(response, /Cancelled/);
    await ready;
    let settled = false;
    const idle = learning.whenIdle().then(() => {
      settled = true;
    });
    await Promise.resolve();
    assert.equal(settled, false);
    cancel();
    await Promise.all([rejected, idle]);
    assert.equal(store.normalMessages(id)[1]?.content, "Saved before shutdown");
    assert.equal(store.normalMessages(id)[1]?.status, "interrupted");
  } finally {
    store.close();
  }
});

test("subscription-limit errors preserve conversation state and do not retry another provider", async () => {
  const { store, learning, connection } = setup();
  try {
    const id = store.createNormalConversation(null).conversation!.id;
    let calls = 0;
    connection.generate = async () => {
      calls++;
      throw new Error("OpenAI HTTP 429: usage_limit.");
    };
    await assert.rejects(
      learning.normalChat(id, "Keep this question", []),
      /usage_limit/,
    );
    assert.equal(calls, 1);
    assert.equal(store.normalMessages(id)[0]?.content, "Keep this question");
    assert.equal(store.normalMessages(id).length, 1);
    assert.equal(store.courses().length, 0);
    assert.equal(store.normalSnapshot().conversation?.id, id);
  } finally {
    store.close();
  }
});

test("study mode saves the question before model discovery and retains partial output on interruption", async () => {
  const { store, learning, connection } = setup();
  try {
    const course = store.create(
      {
        id: randomUUID(),
        name: "Notes",
        kind: "txt",
        text: "[Page 1]\nVirtual dispatch",
        images: [],
        warning: "",
      },
      {
        title: "OOP",
        lessons: [
          {
            title: "Polymorphism",
            objective: "Understand dispatch",
            references: ["Page 1"],
          },
        ],
      },
    );
    const lesson = course.lessons[0]!.id;
    store.activate(lesson);
    store.setting("model", "");
    await assert.rejects(
      learning.chat(lesson, "Keep this offline question"),
      /Unexpected model discovery/,
    );
    assert.equal(
      store.messages(lesson).at(-1)?.content,
      "Keep this offline question",
    );
    store.setting("model", "test-model");
    connection.generate = async (_m, _i, _input, delta) => {
      delta("Partial study answer");
      throw new Error("Interrupted");
    };
    await assert.rejects(
      learning.chat(lesson, "Keep the partial answer"),
      /Interrupted/,
    );
    assert.equal(
      store.messages(lesson).at(-1)?.content,
      "Partial study answer",
    );
    assert.equal(store.messages(lesson).at(-1)?.status, "interrupted");
    assert.equal(store.snapshot().course!.completed, 0);
  } finally {
    store.close();
  }
});

test("long study discussions retain the initial lesson explanation and newest follow-up", async () => {
  const { store, learning, requests } = setup();
  try {
    const course = store.create(
      {
        id: randomUUID(),
        name: "Notes",
        kind: "txt",
        text: "[Page 1]\nVirtual dispatch",
        images: [],
        warning: "",
      },
      {
        title: "OOP",
        lessons: [
          {
            title: "Polymorphism",
            objective: "Understand dispatch",
            references: ["Page 1"],
          },
        ],
      },
    );
    const lesson = course.lessons[0]!.id;
    store.addMessage(
      lesson,
      "assistant",
      "INITIAL_LESSON_EXPLANATION about dispatch",
    );
    for (let i = 0; i < 40; i++)
      store.addMessage(lesson, i % 2 ? "assistant" : "user", `Follow-up ${i}`);
    await learning.chat(lesson, "Connect this to the original explanation");
    const input = JSON.stringify(requests[0]!.input);
    assert.match(input, /INITIAL_LESSON_EXPLANATION/);
    assert.match(input, /Follow-up 39/);
  } finally {
    store.close();
  }
});
