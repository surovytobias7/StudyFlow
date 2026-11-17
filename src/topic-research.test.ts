import { test } from "node:test";
import assert from "node:assert/strict";
import { Learning } from "./learning.js";
import { Store } from "./database.js";
import type { Connection } from "./connection.js";
import { researchTopic, unverifiedResearch } from "./topic-research.js";

const report =
  "Euler and Heun methods for initial value problems. ".repeat(12) +
  "\n[University notes](https://example.edu/ode)\n[Textbook](https://textbook.example/ode)";
test("topic research requires actual search evidence in BOTH phases and never creates an unverified course", async () => {
  for (const failAt of [0, 1]) {
    const store = new Store(":memory:");
    store.setting("model", "fixture");
    let calls = 0;
    const connection = {
      refreshModels: async () => {
        throw new Error("Unexpected discovery");
      },
      generate: (async (...args) => {
        assert.equal(args[4]?.webSearch, "required");
        args[4]?.evidence?.({
          calls: calls++ === failAt ? 0 : 1,
          citations: 2,
        });
        return report;
      }) as Connection["generate"],
    };
    try {
      await assert.rejects(
        new Learning(store, connection, () => {}).topic(
          "Explain Euler and Heun",
        ),
        { message: unverifiedResearch },
      );
      assert.equal(store.courses().length, 0);
      assert.equal(calls, failAt + 1);
    } finally {
      store.close();
    }
  }
});

test("verified topic report and citations feed planning, persist, and reach lesson tutoring", async () => {
  const store = new Store(":memory:");
  store.setting("model", "fixture");
  const requests: Parameters<Connection["generate"]>[] = [];
  const connection = {
    refreshModels: async () => {
      throw new Error("Unexpected discovery");
    },
    generate: (async (...args) => {
      requests.push(args);
      if (args[4]?.webSearch === "required") {
        args[4].evidence?.({ calls: 2, citations: 2 });
        return (
          report +
          (requests.length === 2
            ? "\nVerified example: y(0)=1, h=0.1, y'=y; Euler 1.1, Heun 1.105."
            : "")
        );
      }
      if (args[4]?.jsonSchema?.name === "source_inventory")
        return JSON.stringify({
          topics: [
            {
              concept: "Euler and Heun",
              details: "Compare first and second order",
              references: ["File 1"],
            },
          ],
        });
      if (args[4]?.jsonSchema?.name === "learning_path")
        return JSON.stringify({
          title: "ODE methods",
          lessons: [
            {
              title: "Euler and Heun",
              objective: "Compare both methods with a worked example",
              references: ["File 1"],
              conceptIds: ["1.1"],
            },
          ],
        });
      return "Lesson explanation";
    }) as Connection["generate"],
  };
  try {
    const learning = new Learning(store, connection, () => {});
    const snapshot = await learning.topic(
      "Explain Euler and improved Euler methods",
    );
    assert.equal(requests.length, 5);
    assert.ok(JSON.stringify(requests[1]![2]).includes("University notes"));
    assert.ok(JSON.stringify(requests[2]![2]).includes("Verified example"));
    const source = store.source(snapshot.sources[0]!.id);
    assert.equal(source.kind, "research");
    assert.match(source.text, /https:\/\/example.edu\/ode/);
    assert.match(source.text, /1.105/);
    assert.equal(snapshot.course!.started, 0);
    store.activate(snapshot.lessons[0]!.id);
    await learning.chat(snapshot.lessons[0]!.id, "");
    assert.match(
      JSON.stringify(requests.at(-1)![2]),
      /https:\/\/example.edu\/ode/,
    );
  } finally {
    store.close();
  }
});

test("missing citations and network failures do not fall back to invented research", async () => {
  let calls = 0;
  const generate: Connection["generate"] = async (...args) => {
    calls++;
    args[4]?.evidence?.({ calls: 1, citations: 0 });
    return report;
  };
  await assert.rejects(
    researchTopic({ generate }, "fixture", "Euler method", "English", () => {}),
    { message: unverifiedResearch },
  );
  assert.equal(calls, 1);
  await assert.rejects(
    researchTopic(
      {
        generate: async () => {
          throw new Error("Usage limit");
        },
      },
      "fixture",
      "Euler method",
      "English",
      () => {},
    ),
    /Usage limit/,
  );
});
