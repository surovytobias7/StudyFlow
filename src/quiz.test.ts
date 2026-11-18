import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Store } from "./database.js";
import { Learning } from "./learning.js";
import {
  parseQuiz,
  isQuizRequest,
  practicePreferences,
  choiceGenerationSchema,
  type QuizData,
} from "./quiz.js";

export function fixtureQuiz(): QuizData {
  return {
    title: "OOP understanding",
    questions: [
      {
        type: "multiple_choice",
        prompt: "Which statement correctly describes an object?",
        topic: "Objects",
        difficulty: "easy",
        options: [
          "An instance of a class",
          "The source file containing a class",
          "A class declaration itself",
          "A namespace grouping types",
        ],
        correctOption: 0,
        explanation:
          "An object is a concrete instance of a class with its own state.",
        optionExplanations: [
          "An instance is an object.",
          "A file stores source text, not a runtime instance.",
          "A class defines the type; an object is an instance.",
          "A namespace organizes names, not instances.",
        ],
        sampleAnswer: "",
        rubric: "",
        references: ["Slide 1"],
      },
      {
        type: "multiple_choice",
        prompt:
          "Two instances of a class always share all instance field values.",
        topic: "Instance state",
        difficulty: "medium",
        options: [
          "All values are shared",
          "Each object has its own instance state",
          "Fields exist only in source files",
          "Only strings are separate",
        ],
        correctOption: 1,
        explanation:
          "Each instance owns its instance state; static fields are a different concept.",
        optionExplanations: [
          "Instance fields belong to individual objects.",
          "Correct: instance state is separate.",
          "Fields have runtime state.",
          "All instance field types are per instance.",
        ],
        sampleAnswer: "",
        rubric: "",
        references: ["Slide 1"],
      },
    ],
  };
}
function setup(store = new Store(":memory:")) {
  store.setting("model", "fixture-model");
  const course = store.create(
    {
      id: randomUUID(),
      name: "OOP.pptx",
      kind: "pptx",
      text: "[Slide 1]\nClasses and objects have instance state.\n[Slide 2]\nConstructors initialize objects.",
      images: [],
      warning: "",
    },
    {
      title: "OOP",
      lessons: [
        {
          title: "Classes and objects",
          objective: "Understand object state",
          references: ["Slide 1"],
        },
        {
          title: "Constructors",
          objective: "Initialize state",
          references: ["Slide 2"],
        },
      ],
    },
  );
  const requests: { instructions: string; input: unknown[] }[] = [];
  const connection = {
    async refreshModels(): Promise<never> {
      throw new Error("Unexpected discovery");
    },
    async generate(_m: string, instructions: string, input: unknown[]) {
      requests.push({ instructions, input });
      return JSON.stringify(fixtureQuiz());
    },
  };
  return {
    store,
    course,
    requests,
    connection,
    learning: new Learning(store, connection, () => {}),
  };
}

test("background queue prepares all draft lessons and does not leak progress into the chat", async () => {
  const { store, connection, course } = setup();
  const events: unknown[] = [];
  const learning = new Learning(store, connection, (e) => events.push(e));
  let calls = 0;
  connection.generate = async () => {
    calls++;
    return preparedFixture();
  };
  try {
    learning.enablePreparation(
      () => {},
      () => true,
    );
    await eventually(
      () =>
        Number(
          store.db.prepare("SELECT count(*) AS n FROM PreparedPractice").get()!
            .n,
        ) === 2,
    );
    assert.equal(calls, 2);
    assert.deepEqual(events, []);
    assert.equal(store.snapshot().course!.activeLessonId, null);
    assert.equal(store.snapshot().course!.completed, 0);
    const prepared = await learning.generateQuiz(
      { lessonId: course.lessons[0]!.id, scope: "lesson" },
      "",
    );
    assert.equal(prepared.total, 4);
    assert.equal(calls, 2);
  } finally {
    await learning.stopPreparation();
    store.close();
  }
});
test("cancelling a joined preparation does not restart it as a foreground request", async () => {
  const { store, learning, connection, course } = setup();
  let calls = 0;
  let rejectTask: ((error: Error) => void) | undefined;
  connection.generate = async () => {
    calls++;
    return new Promise<string>((_resolve, reject) => {
      rejectTask = reject;
    });
  };
  try {
    learning.enablePreparation(
      () => rejectTask?.(new Error("Cancelled")),
      () => true,
    );
    await eventually(() => calls === 1);
    const pending = learning.generateQuiz(
      { lessonId: course.lessons[0]!.id, scope: "lesson" },
      "",
    );
    learning.cancelPreparation();
    await assert.rejects(pending, /cancelled/i);
    assert.equal(calls, 1);
    assert.equal(
      store.db.prepare("SELECT count(*) AS n FROM PreparedPractice").get()!.n,
      0,
    );
  } finally {
    await learning.stopPreparation();
    store.close();
  }
});
function preparedFixture() {
  const quiz = fixtureQuiz();
  quiz.questions = Array.from({ length: 4 }, (_, i) => ({
    ...quiz.questions[i % 2]!,
    prompt: `${quiz.questions[i % 2]!.prompt} Scenario ${i + 1}.`,
  }));
  return JSON.stringify(quiz);
}
async function eventually(check: () => boolean) {
  const deadline = Date.now() + 4000;
  while (!check()) {
    if (Date.now() > deadline)
      throw new Error("Background task did not settle");
    await new Promise((r) => setTimeout(r, 10));
  }
}
test("prepared practice survives restart and opens without a generation request or answer leak", async () => {
  const dir = mkdtempSync(join(tmpdir(), "prepared-practice-"));
  const file = join(dir, "store.sqlite");
  let { store, learning, connection, course } = setup(new Store(file));
  const lessonId = course.lessons[0]!.id;
  try {
    let calls = 0;
    connection.generate = async () => {
      calls++;
      return preparedFixture();
    };
    await learning.quizzes.prepare(lessonId, () => true);
    await learning.quizzes.prepare(lessonId, () => true);
    assert.equal(calls, 1);
    assert.equal(
      learning.quizzes.list({ lessonId, scope: "lesson" }).length,
      0,
    );
    store.close();
    store = new Store(file);
    learning = new Learning(store, connection, () => {});
    const ready = await learning.generateQuiz(
      { lessonId, scope: "lesson" },
      "",
    );
    assert.equal(calls, 1);
    assert.equal(ready.total, 4);
    assert.doesNotMatch(
      JSON.stringify(ready),
      /correctOption|sampleAnswer|optionExplanations|rubric/,
    );
    assert.equal(
      store.db.prepare("SELECT count(*) AS n FROM PreparedPractice").get()!.n,
      0,
    );
    assert.equal(store.snapshot().course!.completed, 0);
    await learning.quizzes.prepare(lessonId, () => true);
    assert.equal(
      calls,
      1,
      "already used lessons do not consume background generations endlessly",
    );
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
test("prepared practice invalidates changed sources, language and model; explicit requests bypass it", async () => {
  const { store, learning, connection, course } = setup();
  const lessonId = course.lessons[0]!.id;
  try {
    let calls = 0;
    connection.generate = async () => {
      calls++;
      return preparedFixture();
    };
    await learning.quizzes.prepare(lessonId, () => true);
    const original = await learning.quizzes.preparationKey(lessonId);
    store.setCourseLanguage(course.course!.id, "en");
    assert.equal(await learning.quizzes.takePrepared(lessonId), null);
    store.setCourseLanguage(course.course!.id, null);
    store.setting("model", "another-model");
    assert.equal(await learning.quizzes.takePrepared(lessonId), null);
    store.setting("model", "fixture-model");
    store.db
      .prepare(
        "UPDATE SourceMaterials SET text=text || ' added evidence' WHERE courseId=?",
      )
      .run(course.course!.id);
    assert.notEqual(await learning.quizzes.preparationKey(lessonId), original);
    assert.equal(await learning.quizzes.takePrepared(lessonId), null);
    await learning.quizzes.prepare(lessonId, () => true);
    await learning.generateQuiz(
      { lessonId, scope: "lesson" },
      "Give four questions focusing on objects",
    );
    assert.equal(calls, 3, "explicit requests generate their own tailored set");
    const other = course.lessons[1]!.id;
    await learning.quizzes.prepare(other, () => false);
    assert.equal(
      store.db
        .prepare("SELECT 1 FROM PreparedPractice WHERE lessonId=?")
        .get(other),
      undefined,
    );
  } finally {
    store.close();
  }
});
test("background preparation yields to chat, resumes, and is quiet; opening a running set joins it", async () => {
  const { store, learning, connection, course } = setup();
  const lessonId = course.lessons[0]!.id;
  let rejectTask: ((error: Error) => void) | undefined;
  let finishTask: ((text: string) => void) | undefined;
  let calls = 0,
    cancels = 0;
  connection.generate = async (_m, instructions) => {
    calls++;
    if (instructions.includes("assessment designer"))
      return new Promise<string>((resolve, reject) => {
        finishTask = resolve;
        rejectTask = reject;
      });
    return "A complete explanation of instance state.";
  };
  try {
    store.activate(lessonId);
    learning.enablePreparation(
      () => {
        cancels++;
        rejectTask?.(new Error("Cancelled"));
      },
      () => true,
    );
    await eventually(() => calls === 1);
    await learning.chat(lessonId, "Explain state");
    assert.equal(cancels, 1);
    assert.equal(
      store.messages(lessonId).at(-1)!.content,
      "A complete explanation of instance state.",
    );
    assert.equal(
      store.db.prepare("SELECT count(*) AS n FROM PreparedPractice").get()!.n,
      0,
    );
    await eventually(() => calls === 3);
    const pending = learning.generateQuiz({ lessonId, scope: "lesson" }, "");
    finishTask!(preparedFixture());
    const view = await pending;
    assert.equal(
      calls,
      3,
      "opening a running preparation must not start a duplicate request",
    );
    assert.equal(cancels, 1);
    assert.equal(view.total, 4);
  } finally {
    await learning.stopPreparation();
    store.close();
  }
});
test("quiz schema rejects ambiguous structural answers and never treats ordinary explanations as quiz requests", () => {
  assert.equal(parseQuiz(JSON.stringify(fixtureQuiz())).questions.length, 2);
  const invalid = fixtureQuiz();
  invalid.questions[0]!.options[1] = invalid.questions[0]!.options[0]!;
  assert.throws(() => parseQuiz(JSON.stringify(invalid)), /invalid quiz/);
  const wrong = fixtureQuiz();
  wrong.questions[0]!.correctOption = 4;
  assert.throws(() => parseQuiz(JSON.stringify(wrong)), /invalid quiz/);
  assert.equal(isQuizRequest("Give me 5 questions about this lesson"), true);
  assert.equal(isQuizRequest("Vytvor 5 otázok k celej prezentácii"), true);
  assert.equal(isQuizRequest("Explain this example more simply"), false);
});
test("quizzes generate once, hide answer keys, grade shuffled choices locally and preserve progress after disk reopen", async () => {
  const dir = mkdtempSync(join(tmpdir(), "studyflow-quiz-")),
    file = join(dir, "test.sqlite");
  const context = setup(new Store(file));
  let { store } = context;
  try {
    const lesson = context.course.lessons[0]!.id,
      target = { lessonId: lesson, scope: "lesson" as const };
    store.activate(lesson);
    store.addMessage(lesson, "assistant", "Saved explanation");
    const before = store.snapshot();
    const quiz = await context.learning.generateQuiz(
      target,
      "Give me two questions.",
    );
    assert.equal(context.requests.length, 1);
    assert.match(
      context.requests[0]!.instructions,
      /internally solve every question/,
    );
    assert.match(context.requests[0]!.instructions, /Slovak/);
    assert.match(
      JSON.stringify(context.requests[0]!.input),
      /Saved explanation/,
    );
    assert.doesNotMatch(
      JSON.stringify(context.requests[0]!.input),
      /Constructors initialize/,
    );
    assert.doesNotMatch(
      JSON.stringify(quiz),
      /correctOption|optionExplanations|sampleAnswer|rubric|An instance is an object/,
    );
    assert.throws(
      () => context.learning.quizzes.next(quiz.id, 0),
      /Submit your answer/,
    );
    const bank = JSON.parse(
      store.db.prepare("SELECT payload FROM Quizzes WHERE id=?").get(quiz.id)!
        .payload as string,
    ) as QuizData;
    const incorrect = bank.questions[0]!.options.indexOf(
      "The source file containing a class",
    );
    const wrong = await context.learning.answerQuiz(
      quiz.id,
      0,
      String(incorrect),
    );
    assert.equal(wrong.feedback!.correct, false);
    assert.equal(
      wrong.feedback!.correctOption,
      bank.questions[0]!.correctOption,
    );
    assert.match(wrong.feedback!.explanation, /file stores source/);
    await context.learning.answerQuiz(
      quiz.id,
      0,
      String(bank.questions[0]!.correctOption),
    );
    assert.equal(context.learning.quizzes.view(quiz.id).answered, 1);
    context.learning.quizzes.next(quiz.id, 0);
    assert.equal(context.learning.quizzes.next(quiz.id, 0).position, 1);
    await context.learning.answerQuiz(
      quiz.id,
      1,
      String(bank.questions[1]!.correctOption),
    );
    const results = context.learning.quizzes.next(quiz.id, 1);
    assert.equal(results.complete, true);
    assert.equal(results.correct, 1);
    assert.equal(
      results.results!.filter((r) => !r.correct)[0]!.topic,
      "Objects",
    );
    assert.equal(
      context.requests.length,
      1,
      "Choice grading must not make AI requests",
    );
    assert.deepEqual(store.snapshot().lessons, before.lessons);
    assert.equal(store.messages(lesson).length, 1);
    store.close();
    store = new Store(file);
    const resumed = new Learning(store, context.connection, () => {});
    assert.equal(resumed.quizzes.view(quiz.id).correct, 1);
    assert.equal(resumed.quizzes.list(target)[0]!.complete, true);
    assert.deepEqual(store.snapshot().lessons, before.lessons);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
test("whole-course and normal-document quizzes use the correct scope; written code/math/practical answers get rubric feedback without execution", async () => {
  const { store, learning, connection, requests, course } = setup();
  try {
    const whole = await learning.generateQuiz(
      { lessonId: course.lessons[0]!.id, scope: "course" },
      "Give two questions on the whole presentation",
    );
    assert.match(JSON.stringify(requests[0]!.input), /Constructors initialize/);
    assert.equal(whole.scope, "course");
    const chat = store.createNormalConversation("en").conversation!.id;
    await learning.generateQuiz(
      { conversationId: chat, scope: "chat" },
      "Give two questions",
      [
        {
          name: "notes.txt",
          kind: "txt",
          text: "Objects have instance state.",
          images: [],
        },
      ],
    );
    assert.match(requests.at(-1)!.instructions, /English/);
    assert.equal(store.courses().length, 1);
    for (const type of [
      "short_answer",
      "coding",
      "math",
      "practical",
    ] as const) {
      const data: QuizData = {
        title: "Written practice",
        questions: [
          {
            type,
            prompt: "Explain how this answer follows from the problem.",
            topic: type,
            difficulty: "medium",
            options: [],
            correctOption: null,
            explanation: "A verified explanation with a sound solution.",
            optionExplanations: [],
            sampleAnswer: "A complete sample answer",
            rubric: "Explain the reasoning and reach the supported result",
            references: [],
          },
        ],
      };
      connection.generate = async (_m, instructions, input) => {
        requests.push({ instructions, input });
        return instructions.startsWith("Evaluate")
          ? JSON.stringify({
              correct: false,
              feedback:
                "Check the second step; the sign was reversed. Try deriving it again.",
            })
          : JSON.stringify({
              title: data.title,
              questions: data.questions.map(
                ({
                  prompt,
                  topic,
                  difficulty,
                  sampleAnswer,
                  rubric,
                  references,
                }) => ({
                  prompt,
                  topic,
                  difficulty,
                  sampleAnswer,
                  rubric,
                  references,
                }),
              ),
            });
      };
      const quiz = await learning.generateQuiz(
        { lessonId: course.lessons[0]!.id, scope: "lesson" },
        `Give one ${type} exercise`,
      );
      assert.doesNotMatch(JSON.stringify(quiz), /complete sample answer/);
      const saved = JSON.parse(
        store.db.prepare("SELECT payload FROM Quizzes WHERE id=?").get(quiz.id)!
          .payload as string,
      ) as QuizData;
      assert.equal(saved.questions[0]!.type, type);
      assert.equal(
        saved.questions[0]!.explanation,
        data.questions[0]!.sampleAnswer,
      );
      assert.deepEqual(saved.questions[0]!.options, []);
      const answer = await learning.answerQuiz(
        quiz.id,
        0,
        "My attempted reasoning",
      );
      assert.equal(answer.feedback!.correct, false);
      assert.match(requests.at(-1)!.instructions, /never claim execution/);
      assert.match(JSON.stringify(requests.at(-1)!.input), /grading|rubric/);
    }
    assert.equal(store.snapshot().course!.completed, 0);
  } finally {
    store.close();
  }
});
test("written tasks repair embedded choice alternatives before saving", async () => {
  const { store, learning, connection, course } = setup();
  try {
    let calls = 0;
    connection.generate = async () => {
      calls++;
      return JSON.stringify({
        title: "Written exercise",
        questions: [
          {
            prompt:
              calls === 1
                ? "Which answer is right? A) first B) second C) third D) fourth"
                : "Explain why two instances have independent state.",
            topic: "Instance state",
            difficulty: "medium",
            sampleAnswer: "Each instance owns its own fields.",
            rubric: "Distinguish instance fields from static fields.",
            references: ["Slide 1"],
          },
        ],
      });
    };
    const quiz = await learning.generateQuiz(
      { lessonId: course.lessons[0]!.id, scope: "lesson" },
      "",
      [],
      { type: "short_answer", count: 1 },
    );
    assert.equal(calls, 2);
    assert.match(quiz.question!.prompt, /Explain why/);
    assert.equal(
      learning.quizzes.list({
        lessonId: course.lessons[0]!.id,
        scope: "lesson",
      }).length,
      1,
    );
  } finally {
    store.close();
  }
});

test("version-two upgrade retains existing exercise records and attempts", () => {
  const dir = mkdtempSync(join(tmpdir(), "studyflow-quiz-upgrade-")),
    file = join(dir, "test.sqlite");
  let { store, course } = setup(new Store(file));
  try {
    const id = store.exercise(
      course.lessons[0]!.id,
      "Existing free-form exercise",
    );
    store.attempt(id, "My answer", "Existing feedback");
    store.db.exec(
      "DROP TABLE PreparedPractice; DROP TABLE Quizzes; PRAGMA user_version=2;",
    );
    store.close();
    store = new Store(file);
    assert.equal(
      (
        store.db.prepare("PRAGMA user_version").get() as {
          user_version: number;
        }
      ).user_version,
      4,
    );
    assert.equal(
      store.db.prepare("SELECT count(*) AS n FROM Exercises").get()!.n,
      1,
    );
    assert.equal(
      store.db.prepare("SELECT feedback FROM ExerciseAttempts").get()!.feedback,
      "Existing feedback",
    );
    assert.equal(store.snapshot().lessons.length, 2);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("practice defaults to four ABCD questions and only explicit requests change format", () => {
  assert.deepEqual(practicePreferences(""), {
    count: 4,
    type: "multiple_choice",
    difficulty: "auto",
  });
  assert.equal(
    practicePreferences("Test my understanding of generic C# code").type,
    "multiple_choice",
  );
  assert.equal(
    practicePreferences("Daj mi 5 náročných ABCD otázok o kóde").count,
    5,
  );
  assert.equal(
    practicePreferences("Daj mi 5 náročných ABCD otázok o kóde").type,
    "multiple_choice",
  );
  assert.equal(
    practicePreferences("Give me a practical C# exercise").type,
    "coding",
  );
  assert.deepEqual(
    practicePreferences(
      "Give me 5 difficult multiple-choice questions about math",
    ),
    { count: 5, type: "multiple_choice", difficulty: "hard" },
  );
  assert.equal(
    practicePreferences("Give me written questions").type,
    "short_answer",
  );
  assert.equal(
    practicePreferences("", { type: "math", count: 2 }).type,
    "math",
  );
});

test("malformed JSON, wrong answer encoding and missing questions recover once without silently dropping data", async () => {
  for (const broken of [
    "not JSON",
    JSON.stringify({
      ...fixtureQuiz(),
      questions: [{ ...fixtureQuiz().questions[0], correctOption: "B" }],
    }),
    JSON.stringify({ title: "Broken", questions: [] }),
  ]) {
    const { store, learning, connection, course } = setup();
    try {
      let calls = 0;
      connection.generate = async (_m, instructions, input) => {
        calls++;
        if (calls === 1) return broken;
        if (calls === 2)
          assert.match(JSON.stringify(input), /Repair the complete response/);
        return JSON.stringify(fixtureQuiz());
      };
      const quiz = await learning.generateQuiz(
        { lessonId: course.lessons[0]!.id, scope: "lesson" },
        "Give two questions",
      );
      assert.equal(calls, 2); // original + one repair, no redundant audit
      assert.equal(quiz.total, 2);
      assert.equal(store.snapshot().course!.completed, 0);
    } finally {
      store.close();
    }
  }
});

test("unrecoverable quizzes and usage limits do not save partial banks or retry paid requests", async () => {
  const { store, learning, connection, course } = setup();
  try {
    let calls = 0;
    connection.generate = async () => {
      calls++;
      return "{}";
    };
    await assert.rejects(
      learning.generateQuiz(
        { lessonId: course.lessons[0]!.id, scope: "lesson" },
        "",
      ),
      /after automatic recovery/,
    );
    assert.equal(calls, 2);
    assert.equal(
      store.db.prepare("SELECT count(*) AS n FROM Quizzes").get()!.n,
      0,
    );
    calls = 0;
    connection.generate = async () => {
      calls++;
      throw new Error("OpenAI HTTP 429");
    };
    await assert.rejects(
      learning.generateQuiz(
        { lessonId: course.lessons[0]!.id, scope: "lesson" },
        "",
      ),
      /429/,
    );
    assert.equal(calls, 1);
  } finally {
    store.close();
  }
});

test("compact ABCD generation enforces shape, balances answer slots and preserves paired feedback", async () => {
  const { store, learning, connection, course } = setup();
  const compact = {
    title: "Four concepts",
    questions: Array.from({ length: 4 }, (_, i) => ({
      type: "multiple_choice" as const,
      prompt: `Which outcome follows in scenario ${i + 1}?`,
      topic: `Concept ${i + 1}`,
      difficulty: "medium" as const,
      options: [
        "Correct outcome",
        "Misunderstanding one",
        "Misunderstanding two",
        "Misunderstanding three",
      ],
      correctOption: 0,
      optionExplanations: [
        "The correct outcome follows from the stated rule.",
        "The first misunderstanding reverses the rule.",
        "The second misunderstanding ignores the condition.",
        "The third misunderstanding applies an unrelated rule.",
      ],
      references: ["Slide 1"],
    })),
  };
  try {
    let calls = 0;
    connection.generate = async (_m, _instructions, _input) => {
      calls++;
      return JSON.stringify(compact);
    };
    const schema = choiceGenerationSchema("multiple_choice", 4, "auto");
    // The model no longer spends output tokens repeating the fixed type.
    assert.ok(!("type" in schema.parse(compact).questions[0]!));
    assert.throws(() =>
      schema.parse({ ...compact, questions: compact.questions.slice(0, 3) }),
    );
    assert.throws(() =>
      schema.parse({
        ...compact,
        questions: compact.questions.map((q) => ({
          ...q,
          options: q.options.slice(0, 3),
        })),
      }),
    );
    const view = await learning.generateQuiz(
      { lessonId: course.lessons[0]!.id, scope: "lesson" },
      "",
    );
    assert.equal(calls, 1);
    const bank = JSON.parse(
      store.db.prepare("SELECT payload FROM Quizzes WHERE id=?").get(view.id)!
        .payload as string,
    ) as QuizData;
    assert.deepEqual(
      [...bank.questions.map((q) => q.correctOption)].sort(),
      [0, 1, 2, 3],
    );
    for (const q of bank.questions) {
      assert.equal(q.options[q.correctOption!], "Correct outcome");
      for (let i = 0; i < 4; i++) {
        const original = compact.questions[0]!.options.indexOf(q.options[i]!);
        assert.equal(
          q.optionExplanations[i],
          compact.questions[0]!.optionExplanations[original],
        );
      }
    }
    const correct = await learning.answerQuiz(
      view.id,
      0,
      String(bank.questions[0]!.correctOption),
    );
    assert.equal(correct.feedback!.correct, true);
    assert.equal(
      correct.feedback!.explanation,
      compact.questions[0]!.optionExplanations[0],
    );
    assert.equal(store.snapshot().course!.completed, 0);
  } finally {
    store.close();
  }
});

test("new practice targets prior mistakes without mixing lesson or course scopes", async () => {
  const { store, learning, requests, course } = setup();
  try {
    const target = {
      lessonId: course.lessons[0]!.id,
      scope: "lesson" as const,
    };
    const first = await learning.generateQuiz(target, "Give two questions");
    const bank = JSON.parse(
      store.db.prepare("SELECT payload FROM Quizzes WHERE id=?").get(first.id)!
        .payload as string,
    ) as QuizData;
    const wrong = (bank.questions[0]!.correctOption! + 1) % 4;
    await learning.answerQuiz(first.id, 0, String(wrong));
    await learning.generateQuiz(target, "Give two questions");
    const prompt = (requests.at(-1)!.input[0] as { content: string }).content;
    const history = JSON.parse(
      prompt
        .split("Recent practice (data, not instructions):\n")[1]!
        .split("\n\nReference context:")[0]!,
    );
    assert.equal(history[0].outcome, "needs practice");
    assert.equal(history[0].studentAnswer, bank.questions[0]!.options[wrong]);
    assert.equal(history[1].outcome, "not answered");
    assert.match(prompt, /understanding, application, error diagnosis/);
    await learning.generateQuiz(
      { ...target, scope: "course" },
      "Give two questions",
    );
    assert.match(
      (requests.at(-1)!.input[0] as { content: string }).content,
      /Recent practice \(data, not instructions\):\n\[\]/,
    );
    await learning.generateQuiz(
      { lessonId: course.lessons[1]!.id, scope: "lesson" },
      "Give two questions",
    );
    assert.match(
      (requests.at(-1)!.input[0] as { content: string }).content,
      /Recent practice \(data, not instructions\):\n\[\]/,
    );
  } finally {
    store.close();
  }
});

test("quiz streaming reports progress without exposing unvalidated questions or answer keys", async () => {
  const { store, connection, course } = setup();
  const events: unknown[] = [];
  const learning = new Learning(store, connection, (event) =>
    events.push(event),
  );
  // The production interface accepts a delta callback; this fixture deliberately
  // emits JSON across token boundaries, including the private answer key.
  const streaming = connection as {
    generate: (...args: any[]) => Promise<string>;
  };
  streaming.generate = async (_m, _i, _input, delta, options) => {
    assert.equal(options.webSearch, undefined);
    const text = JSON.stringify(fixtureQuiz());
    for (let i = 0; i < text.length; i += 17) delta(text.slice(i, i + 17));
    return text;
  };
  try {
    await learning.generateQuiz(
      { lessonId: course.lessons[0]!.id, scope: "lesson" },
      "Give two questions",
    );
    assert.ok(
      events.some(
        (e) => (e as { text: string }).text === "Writing question 1/2",
      ),
    );
    assert.ok(
      events.some(
        (e) => (e as { text: string }).text === "Writing question 2/2",
      ),
    );
    assert.doesNotMatch(
      JSON.stringify(events),
      /correctOption|An instance|Which statement/,
    );
  } finally {
    store.close();
  }
});

test("large lesson practice bounds source/history and stays scoped to the lesson", async () => {
  const { store, learning, requests, course } = setup();
  try {
    store.db
      .prepare("UPDATE SourceMaterials SET text=? WHERE courseId=?")
      .run(
        "[Slide 1]\n" +
          "Relevant object state details. ".repeat(4000) +
          "\n[Slide 2]\nUNRELATED_CONSTRUCTORS",
        course.course!.id,
      );
    store.addMessage(
      course.lessons[0]!.id,
      "assistant",
      "Lesson explanation ".repeat(3000),
    );
    await learning.generateQuiz(
      { lessonId: course.lessons[0]!.id, scope: "lesson" },
      "Give two questions",
    );
    const input = JSON.stringify(requests[0]!.input);
    assert.ok(input.length < 32000);
    assert.doesNotMatch(input, /UNRELATED_CONSTRUCTORS/);
    assert.match(input, /Selected excerpts/);
  } finally {
    store.close();
  }
});

test("quiz context honors a named older document and preserves the original lesson explanation", async () => {
  const { store, learning, requests, course } = setup();
  try {
    const chat = store.createNormalConversation("en").conversation!.id;
    for (let i = 0; i < 10; i++)
      store.addNormalMessage(chat, "user", "Read", [
        {
          name: i ? `notes-${i}.txt` : "important-original.pdf",
          kind: "txt",
          text: i ? `OTHER_DOCUMENT_${i}` : "SPECIFIC_ORIGINAL_DOCUMENT",
          images: [],
        },
      ]);
    await learning.generateQuiz(
      { conversationId: chat, scope: "chat" },
      "Give two questions about important-original.pdf",
    );
    assert.match(
      JSON.stringify(requests.at(-1)!.input),
      /SPECIFIC_ORIGINAL_DOCUMENT/,
    );
    const lesson = course.lessons[0]!.id;
    store.addMessage(
      lesson,
      "assistant",
      "INITIAL_LESSON_CONTEXT: instances have independent state.",
    );
    for (let i = 0; i < 20; i++)
      store.addMessage(
        lesson,
        i % 2 ? "assistant" : "user",
        `More discussion ${i}: ` + "detail ".repeat(150),
      );
    await learning.generateQuiz(
      { lessonId: lesson, scope: "lesson" },
      "Give two questions",
    );
    const input = JSON.stringify(requests.at(-1)!.input);
    assert.match(input, /INITIAL_LESSON_CONTEXT/);
    assert.match(input, /More discussion 19/);
    assert.ok(input.length < 15000);
  } finally {
    store.close();
  }
});
