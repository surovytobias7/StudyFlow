# Exercise generation

## Prepared practice (0.1.11)

After planning, StudyFlow queues one default four-question set for every unfinished lesson in the selected course. The active lesson has priority. The queue runs while the account is connected and Study mode is selected, with one request at a time. Chat and other foreground operations cancel background work and wait for its cancellation before using the shared connection. Cancelled speculative work can resume later; failed requests are not retried continuously. Opening the set currently being prepared joins that request instead of generating a duplicate.

Validated banks live in the SQLite `PreparedPractice` table (schema 4), separately from visible quiz history. Cache keys include the lesson objective/title/references, source content, study scope, model and response language. Changed inputs invalidate prepared work; in-flight work checks the key again before saving. The first ordinary practice action atomically transfers a matching bank into quiz history. Custom instructions/formats generate a fresh tailored set. After a lesson has a quiz, the background queue does not keep creating replacements. Subsequent custom quizzes still use recent mistakes and discussion; an early prepared set necessarily reflects the lesson content available when it was prepared.

The queue is reconstructed from the selected course at startup, while prepared banks persist across restart. Shutdown cancels and awaits work before SQLite closes. Background progress never appears as chat output and does not change lesson completion.

Live check on a synthetic Euler/Heun lesson with gpt-6-luna: preparation took 26.515 seconds; after closing and reopening SQLite, the prepared four-question bank was claimed in 4.67 milliseconds with zero network requests. This measures the main-process cache path, not end-to-end rendering. If practice is opened before preparation finishes, it still waits for the remaining generation time.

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

Live benchmark: the same four-question Euler/Heun lesson, same selected gpt-6-luna model, two independent runs before and two after the released changes. Before: 32.311 and 29.573 seconds; release: 27.775 and 30.865 seconds. Mean fell from 30.942 to 29.320 seconds (5%). Mean response length fell from 4,344 to 3,268 characters (25%). All four runs used one generation request. Earlier intermediate builds took 20.892?28.985 seconds; those faster runs are not the release comparison. This is a small observational sample, not a latency guarantee; load, model and lesson complexity affect timing.

Manual inspection checked mathematical answers, scope and language. Numerical distractor feedback now states a correct intermediate/equality instead of speculating about how a wrong number was obtained. A real written exercise took 8.152 seconds and supplied a worked solution with the correct result 1.24. Embedded A/B/C alternatives in written prompts trigger automatic repair, covered by a regression test.

The release sample had correct mathematical answer keys and relevant tasks. One run still contained mixed-language wording and malformed math delimiters. The language instructions reduce but do not eliminate this model behavior. Semantic alignment, prose quality and factual accuracy remain model-dependent: structural validation cannot prove that every generated question or explanation is correct. No claim of 100% accuracy or consistently large speed gains is made.

Benchmark payloads and test logs are stored locally under `artifacts/quiz-benchmark-*.json` and `artifacts/quiz-*.log`; they use a synthetic lesson and do not contain the user's chats.
