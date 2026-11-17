# Exercise generation

The assessment design follows these sources, consulted on 2026-11-17:

- [Carnegie Mellon: align assessments and objectives](https://www.cmu.edu/teaching/assessment/basics/alignment.html): test the cognitive skill being taught, rather than unrelated facts.
- [Carnegie Mellon: creating exams](https://www.cmu.edu/teaching/assessment/assesslearning/creatingexams.html): use clear questions, appropriate formats and defensible alternatives.
- [Retrieval Practice: feedback](https://www.retrievalpractice.org/feedback): explain the answer after retrieval, so students can identify gaps in their understanding.

## Implementation

For sets of four or more items, the generation plan asks for understanding, application, error diagnosis and comparison/transfer where the lesson supports them. Difficulty changes the reasoning required, not the amount of trivia. Every question must supply its own necessary data. The selected format and difficulty remain under user control.

The three latest banks in the same lesson/conversation and scope supply up to sixteen previous stems and answer outcomes. Incorrect answers request a new example targeting that gap; unanswered items do not imply mastery. History is bounded to 6,500 characters. No extra AI call is used for this adaptation.

Lesson source context scales with the question count (7,500–18,000 characters); source selection preserves labels and both attached files. Initial explanation and recent discussion share an 8,000-character budget. Course-wide coverage retains its existing larger budget.

Choice generation omits the fixed type and uses short, substantive feedback for each option. Written generation omits choice-only fields and stores a single worked solution instead of generating both an explanation and a sample answer. Normalization restores the existing persisted schema, so older banks remain usable. Answer keys stay in the main process until submission. Invalid output still gets one repair attempt; incomplete banks are never saved.

## Validation and limits

Unit tests cover compact formats, feedback/answer pairing after shuffling, written grading, history isolation, malformed output, persistence, scoped sources and answer secrecy. UI regression tests exercise practice and existing lesson flows.

Live benchmark: the same four-question Euler/Heun lesson, same selected gpt-6-luna model, two independent runs before and two after the final changes. Before: 32.311 and 29.573 seconds; after: 23.609 and 20.892 seconds. Mean fell from 30.942 to 22.251 seconds (28%). Mean response length fell from 4,344 to 3,188 characters (27%). All four runs used one generation request. This is a small observational sample, not a latency guarantee; load, model and lesson complexity affect timing.

Manual inspection of the final eight questions checked their mathematical answers, scope and language. An intermediate run mixed languages and referred to a previous question; the final prompt explicitly addresses these failures. Semantic alignment and factual accuracy remain model-dependent: structural validation cannot prove that every generated question is correct. No claim of 100% accuracy is made.

Benchmark payloads and test logs are stored locally under `artifacts/quiz-benchmark-*.json` and `artifacts/quiz-*.log`; they use a synthetic lesson and do not contain the user's chats.
