import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Store } from "./database.js";
import { Learning } from "./learning.js";
import { studyMaterials } from "./study-materials.js";
import { documentExcerpt } from "./document-context.js";
import {
  codeExplanationRequest,
  maxChatQuestionLength,
} from "./code-explanation.js";
import type { Material } from "./domain.js";
import type { GenerationOptions } from "./search.js";

function material(name: string, text: string): Material {
  return {
    id: randomUUID(),
    name,
    kind: name.split(".").at(-1)!,
    text,
    images: [],
    warning: "",
  };
}

test("two documents keep distinct page references, legacy first-file references and scoped code companions", () => {
  const materials = [
    material(
      "theory.pdf",
      "[Page 1]\nFirst document introduction\n[Page 2]\nVirtual methods theory",
    ),
    material(
      "examples.pdf",
      "[Page 1]\nSecond document introduction\n[Page 2]\nOverride example",
    ),
  ];
  const selected = studyMaterials(materials, { instructions: "" }, [
    "File 2: Page 1",
  ]);
  assert.equal(selected.length, 1);
  assert.equal(selected[0]!.name, "examples.pdf");
  assert.match(selected[0]!.text, /Second document introduction/);
  assert.doesNotMatch(selected[0]!.text, /Override|First document/);
  const legacy = studyMaterials(materials, { instructions: "" }, ["Page 2"]);
  assert.equal(legacy.length, 1);
  assert.match(legacy[0]!.text, /Virtual methods theory/);
  const full = studyMaterials(materials);
  assert.match(
    documentExcerpt(full[1]!, "Explain page 2", 4000),
    /Override example/,
  );
  assert.doesNotMatch(
    documentExcerpt(full[1]!, "Explain page 2", 4000),
    /introduction/,
  );
  materials[1] = material(
    "Program.cs",
    "class Program { static void Main() {} }",
  );
  const scoped = studyMaterials(materials, {
    instructions: "",
    from: 2,
    to: 2,
  });
  assert.equal(scoped.length, 2);
  assert.doesNotMatch(scoped[0]!.text, /introduction/);
  assert.match(scoped[1]!.text, /static void Main/);
});

test("an entire C# file over the old snippet limit gets valid file references and a verified learning path", async () => {
  const store = new Store(":memory:");
  store.setting("model", "fixture");
  const code = `class Program {\n${"  // explanation example\n".repeat(650)}  static void Main() {}\n}`;
  const calls: { input: unknown[]; options?: GenerationOptions }[] = [];
  const plan = {
    title: "Program flow",
    lessons: [
      {
        title: "Program flow",
        objective: "Understand the program in logical blocks",
        references: ["File 1"],
        conceptIds: ["1.1"],
      },
    ],
  };
  const connection = {
    async refreshModels(): Promise<never> {
      throw new Error("Unexpected discovery");
    },
    async generate(
      _model: string,
      _instructions: string,
      input: unknown[],
      _delta: unknown,
      options?: GenerationOptions,
    ) {
      calls.push({ input, options });
      if (options?.jsonSchema?.name === "source_inventory")
        return JSON.stringify({
          topics: [
            {
              concept: "Program flow",
              details: "Main is the entry point",
              references: ["File 1"],
            },
          ],
        });
      return JSON.stringify(plan);
    },
  };
  try {
    assert.ok(code.length > 12000);
    assert.ok(
      codeExplanationRequest(code, "beginner", "", true, "Program.cs").length <
        maxChatQuestionLength,
    );
    const result = await new Learning(store, connection, () => {}).plan(
      material("Program.cs", code),
    );
    assert.equal(calls.length, 3);
    assert.match(JSON.stringify(calls[0]!.options), /File 1/);
    assert.ok(
      JSON.stringify(calls[0]!.input).includes(
        JSON.stringify(code).slice(1, -1),
      ),
    );
    assert.deepEqual(result.lessons[0]!.references, ["File 1"]);
    assert.equal(store.materials(result.course!.id)[0]!.text, code);
  } finally {
    store.close();
  }
});

test("two C# files form one lesson, survive restart, and both reach tutoring and practice", async () => {
  const directory = mkdtempSync(join(tmpdir(), "studyflow-two-files-"));
  const database = join(directory, "test.sqlite");
  let store = new Store(database);
  store.setting("model", "fixture");
  const calls: { instructions: string; input: unknown[] }[] = [];
  const plan = {
    title: "Classes working together",
    lessons: [
      {
        title: "Creating a student",
        objective: "Trace Program.Main and the Student constructor together",
        references: ["File 1", "File 2"],
        conceptIds: ["1.1", "1.2"],
      },
    ],
  };
  const connection = {
    async refreshModels(): Promise<never> {
      throw new Error("Unexpected discovery");
    },
    async generate(
      _model: string,
      instructions: string,
      input: unknown[],
      delta: (text: string) => void,
      options?: GenerationOptions,
    ) {
      calls.push({ instructions, input });
      if (options?.jsonSchema?.name === "source_inventory") {
        assert.match(JSON.stringify(input), /Program.cs/);
        assert.match(JSON.stringify(input), /Student.cs/);
        return JSON.stringify({
          topics: [
            {
              concept: "Entry point",
              details: "Related program responsibilities",
              references: ["File 1"],
            },
            {
              concept: "Student state",
              details: "State initialized by the entry point",
              references: ["File 2"],
            },
          ],
        });
      }
      if (options?.jsonSchema?.name === "learning_path")
        return JSON.stringify(plan);
      if (
        instructions.includes("assessment designer") ||
        instructions.startsWith("Independently audit")
      ) {
        const quiz = JSON.parse(readFileSync("fixtures/quiz.json", "utf8"));
        quiz.questions = quiz.questions.slice(0, 2);
        return JSON.stringify(quiz);
      }
      delta("Manual explanation of both files");
      return "Manual explanation of both files";
    },
  };
  try {
    let learning = new Learning(store, connection, () => {});
    const originals = [
      material(
        "Program.cs",
        "class Program { static void Main() { var s = new Student(42); } }",
      ),
      material(
        "Student.cs",
        "class Student { public int Age; public Student(int age) { Age = age; } }",
      ),
    ];
    const created = await learning.plan(originals);
    assert.equal(created.lessons.length, 1);
    assert.equal(created.sources.length, 2);
    assert.match(JSON.stringify(calls[2]!.input), /Entry point/);
    assert.match(JSON.stringify(calls[2]!.input), /Student state/);
    const id = created.lessons[0]!.id;
    store.activate(id);
    store.close();
    store = new Store(database);
    learning = new Learning(store, connection, () => {});
    const saved = store.materials(created.course!.id);
    originals.forEach((original, index) => {
      for (const key of Object.keys(original) as (keyof Material)[])
        assert.deepEqual(saved[index]![key], original[key]);
    });
    await learning.chat(id, "How do these two files work together?");
    const tutoring = JSON.stringify(calls.at(-1)!.input);
    for (const original of originals) {
      assert.ok(tutoring.includes(original.name));
      assert.ok(tutoring.includes(original.text));
    }
    const before = store.snapshot(created.course!.id);
    const quizCall = calls.length;
    await learning.generateQuiz(
      { lessonId: id, scope: "lesson" },
      "Give me 2 ABCD questions",
      [],
      { count: 2 },
    );
    const practice = JSON.stringify(calls[quizCall]!.input);
    for (const original of originals) {
      assert.ok(practice.includes(original.name));
      assert.ok(practice.includes(original.text));
    }
    assert.deepEqual(
      store.snapshot(created.course!.id).lessons,
      before.lessons,
    );
  } finally {
    store.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("adding a companion file preserves lesson identity, history, progress and other lesson source selection", () => {
  const store = new Store(":memory:");
  try {
    const created = store.create(
      material("notes.pdf", "[Page 1]\nClasses\n[Page 2]\nMethods"),
      {
        title: "OOP",
        lessons: [
          {
            title: "Classes",
            objective: "Understand classes",
            references: ["Page 1"],
          },
          {
            title: "Methods",
            objective: "Understand methods",
            references: ["Page 2"],
          },
        ],
      },
    );
    const id = created.lessons[0]!.id;
    store.activate(id);
    store.addMessage(id, "assistant", "Saved explanation");
    const before = store.snapshot(created.course!.id);
    const companion = material(
      "Example.cs",
      "class Example { public int Value = 42; }",
    );
    const after = store.addLessonMaterial(id, companion);
    assert.equal(after.sources.length, 2);
    assert.equal(after.lessons[0]!.id, id);
    assert.equal(after.lessons[0]!.status, before.lessons[0]!.status);
    assert.equal(after.course!.activeLessonId, id);
    assert.deepEqual(after.messages, before.messages);
    assert.deepEqual(after.lessons[1], before.lessons[1]);
    const selected = studyMaterials(
      store.materials(created.course!.id),
      { instructions: "" },
      after.lessons[0]!.references,
    );
    assert.equal(selected.length, 2);
    const other = studyMaterials(
      store.materials(created.course!.id),
      { instructions: "" },
      after.lessons[1]!.references,
    );
    assert.equal(other.length, 1);
    assert.equal(other[0]!.name, "notes.pdf");
    assert.throws(
      () => store.addLessonMaterial(id, material("Third.cs", "class Third {}")),
      /already has two/,
    );
    assert.equal(store.materials(created.course!.id).length, 2);
  } finally {
    store.close();
  }
});

test("a companion stays scoped to the selected legacy unpaginated lesson", () => {
  const store = new Store(":memory:");
  try {
    const created = store.create(material("Original.cs", "class Original {}"), {
      title: "Legacy code course",
      lessons: [
        { title: "First", objective: "First concept", references: [] },
        { title: "Second", objective: "Second concept", references: [] },
      ],
    });
    const added = store.addLessonMaterial(
      created.lessons[0]!.id,
      material("Companion.cs", "class Companion {}"),
    );
    const materials = store.materials(created.course!.id);
    assert.equal(
      studyMaterials(materials, undefined, added.lessons[0]!.references).length,
      2,
    );
    const other = studyMaterials(
      materials,
      undefined,
      added.lessons[1]!.references,
    );
    assert.equal(other.length, 1);
    assert.equal(other[0]!.name, "Original.cs");
  } finally {
    store.close();
  }
});
