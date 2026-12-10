# How StudyFlow can beat other study apps: research and findings

Researched 2026-12-10 against StudyFlow 0.1.11 (`master` @ `b3b8b39`). This is a research and proposal document. [ROADMAP.md](../ROADMAP.md) stays the only roadmap; move items there once they're accepted.

---

## 1. Summary

Most AI study apps now do the same three things: **upload material → AI explains → AI makes a quiz or flashcards.** NotebookLM (now Gemini Notebook), ChatGPT Study Mode, Gemini Guided Learning, Quizlet, Knowt and StudyFetch all have some version of it. StudyFlow already does this well, and in a few places better (coverage-audited lesson plans, hidden answer keys, local data, no subscription).

**None of them close the loop between *learning* something and *still knowing it in a month*.** Learning science is very clear about what does that: retrieval practice and spacing, the only two techniques Dunlosky et al. rated "high utility." The AI-tutor RCTs are just as clear about what undoes it: a tutor that hands out answers.

**Thesis:** make StudyFlow the app that *proves* you learned it and *keeps* it learned:

> **Learn one lesson → prove it (exit check) → keep it (spaced review) → see it (concept mastery map).**

Today StudyFlow covers only the first step well. The steps after it are where the advantage is.

### Top 5 changes, in priority order

| # | Change | Why it matters | Effort |
|---|---|---|---|
| 1 | **Spaced review queue (FSRS)** built from quiz items and the concept inventory you already have | Distributed practice and testing are the two highest-utility techniques; no AI-tutor competitor schedules reviews properly | M |
| 2 | **Exit check instead of only "I understand, next lesson"**: 2–3 retrieval questions that set lesson status (with an override) | Students judge their own learning badly; progress should come from evidence | S |
| 3 | **Active tutor by default**: pretest question, explanation in chunks with checks, no full solutions before an attempt | Unguarded GPT access cut exam scores by 17%; the guardrailed tutor avoided the harm (Bastani et al., PNAS 2025) | S–M |
| 4 | **Per-concept mastery map** driven by quiz and review results, with "practice my weak spots" | Turns progress into something the student can act on; reuses `conceptIds` from lesson planning | M |
| 5 | **Confidence rating on answers + calibration view** | Confident errors get corrected best when feedback follows (hypercorrection); cheap to build and few apps have it | S |

---

## 2. Where StudyFlow stands today

### Strengths (keep and promote these)

- **Coverage-audited lesson planning.** A concept inventory across the whole source, global grouping by prerequisites, then an audit step (`src/lesson-planning.ts`). Most competitors chunk by page or section.
- **One lesson, one conversation.** Focused context, and progress is driven by the database rather than the AI.
- **Quiz engineering.** Answer keys stay in the main process, options are shuffled with balanced answer positions, distractors are based on misconceptions, there's a bounded repair step, and the next set adapts to recent mistakes (`src/quiz-service.ts`, `docs/exercise-generation.md`).
- **Sources you can check.** Page/slide citations, a source reader, and web research with real provider citations.
- **Local data, no subscription.** It runs on the user's existing ChatGPT plan. Subscriptions and billing are the most common complaint in study-app reviews (§6), so this is a selling point in its own right.
- **Reliability work.** Tests at three levels (unit, Electron UI, live acceptance), interrupted-response persistence and safe shutdown.

### Gaps (from reading the code)

| Gap | Evidence in code | Consequence |
|---|---|---|
| **Nothing comes back for review.** Quizzes are tied to lessons, and there's no scheduling, due date or review queue | `Quizzes`, `PreparedPractice` tables have no due/stability fields; no review table in `src/database.ts` | Students forget most of it within weeks; the app has no reason to bring them back |
| **Progress is self-reported** | Lesson completion = "I understand, next lesson" click; README: "Quiz completion never changes lesson completion" | "Completed" means the student *felt* fluent. Fluency after a fresh explanation is a known illusion of competence |
| **The tutor lectures by default** | Default prompt in `src/learning.ts`: *"Teach this lesson clearly… then wait for my questions."* | Passive reading is the low-utility mode; students have to start any active learning themselves |
| **Concept inventory isn't used after planning** | `conceptIds` mapped at planning time; never linked to quiz results | No "what am I weak at?" view and no targeted practice |
| **No scheduled or mixed review across lessons** | Quizzes can already cover the whole course when asked (for example "quiz me on the entire presentation" uses course scope in `src/quiz.ts`/`src/quiz-service.ts`). A follow-up quiz already revisits recent mistakes. But nothing schedules review over time, selects weak concepts across lessons, or builds an exam-style session | Cumulative practice only happens when the student remembers to ask for it, and it isn't spaced or chosen from weak spots across the course, though exams test exactly that |
| **No confidence or metacognition signal** | Quiz answers store choice only | Can't detect "confidently wrong", which is the most valuable error to fix |
| **No exam/goal date** | No deadline field on `Courses` | Can't plan backwards from the exam; spacing can't adapt to the retention interval |
| **Depends on one provider** | Official ChatGPT OAuth only (ROADMAP: "preview limitations") | If that route changes, the app stops working |
| **Distribution friction** | Unsigned NSIS, no auto-update, Windows-only | SmartScreen warnings; reviews would naturally happen on a phone |
| **3,000-line `ui/App.tsx`** | `wc -l` | Every new feature above lands in one file; split it before adding review/mastery screens |

---

## 3. Competitive landscape (Dec 2026)

Most comparison sources are vendor-adjacent blogs. Check feature and price claims on each product's own site before quoting them publicly.

| Product | Core strength | Weakness StudyFlow can use |
|---|---|---|
| **Gemini Notebook (ex-NotebookLM)** | Free, source-grounded answers with passage citations; audio/video overviews; quizzes and flashcards | A research notebook, not a course: no learning path, no mastery, no review schedule |
| **ChatGPT Study Mode** | Socratic step-by-step guidance; quizzes and flashcards reportedly added in 2026 | Ephemeral chat with no structured path over *your* material and no long-term retention model. StudyFlow already runs on the same account |
| **Gemini Guided Learning** | Step-by-step teaching with images, diagrams and video; turns sessions into flashcards and quizzes | Topic-first, not organised around your course material; same lack of retention scheduling |
| **Claude learning mode** | Guiding questions instead of answers | Availability is unclear (skill vs Education plan); no study artifacts |
| **Quizlet** | Huge card library; Magic Notes → sets | Reviews complain of inaccurate decks, paywalls and rate limits; weak at teaching *why* |
| **Knowt** | Free Quizlet alternative, imports Quizlet sets | Card-centric, shallow on understanding |
| **StudyFetch (Spark.E)** | Lecture-based tutor over uploads | Trustpilot complaints: correct answers marked wrong, partial upload analysis, cancellation and billing problems |
| **Anki / RemNote** | Best-in-class spaced repetition (FSRS); RemNote combines notes and cards | You make cards yourself and nothing teaches you; steep learning curve |

**The gap in the market:** Anki-grade retention plus NotebookLM-grade grounding plus a tutor that makes you think, in one local app with no subscription. Nobody offers all of these together.

---

## 4. What learning science says

| Principle | Evidence | What it implies for StudyFlow |
|---|---|---|
| **Practice testing (retrieval)** | Rated *high utility* (Dunlosky et al., 2013). Meta-analyses: g ≈ 0.50 vs restudy (Rowland, 2014); g ≈ 0.70 (Adesope et al., 2017) | Retrieval should be the default action, not an optional "Quiz" button |
| **Distributed practice (spacing)** | Rated *high utility* (Dunlosky). The optimal gap grows with how long you need to remember: about 20–40% of a 1-week retention interval, about 5–10% of a 1-year interval (Cepeda et al., 2008) | Schedule reviews, and use the exam date to set the target retention interval |
| **FSRS beats SM-2** | Open SRS benchmark (~10k Anki users): default FSRS-6 parameters beat SM-2 for about 99.5% of users; optimised FSRS beats optimised SM-2 in about 97% | Use FSRS, not SM-2/Leitner. `ts-fsrs` exists for TypeScript (check the license before adding) |
| **Interleaving** | g = 0.42 overall; smaller and less certain for mathematics (around 0.34) and expository text; works best when categories are similar and easy to confuse (Brunmair & Richter, 2019) | Mix review across lessons, especially confusable concepts and problem types. Don't interleave everything blindly |
| **Pretesting / prequestions** | Guessing before instruction: g ≈ 0.54 on the specific content asked about; much smaller in general. Learners don't notice the benefit unless told | Open each lesson with 1–2 prequestions and briefly say why |
| **Hypercorrection** | High-confidence errors are corrected *more* often after feedback, but come back if the correct answer isn't consolidated | Ask for confidence; schedule confident errors for early re-review |
| **Rereading and highlighting** | Rated *low utility* (Dunlosky) | A long explanation the student only reads is the weakest form of study |

## 5. What AI-tutor research says

| Study | Finding | Design rule |
|---|---|---|
| **Bastani et al., PNAS 2025** (~1,000 high-school math students, Turkey) | Plain GPT-4 raised practice scores 48%, but **exam scores fell 17%** once access was removed. A guardrailed "GPT Tutor" (hints, no answers) raised practice scores 127% and largely avoided the harm | **No full solutions before the student attempts.** Hints come in stages. StudyFlow already does this for exercises; extend it to the default tutoring |
| **Kestin et al., Scientific Reports 2025** (Harvard physics, N=194, crossover RCT) | A carefully built AI tutor produced median learning gains more than twice those of active-learning lectures, in less time (about 49 vs 60 min) | The gains came from *pedagogical scaffolding* built into the tutor: structured steps, prompts to think, self-paced. The model alone wasn't enough. Short-term outcome only |
| **De Simone et al., World Bank 2025** (Nigeria, 6 weeks) | +0.23 SD in English; dose-response of about 0.031 SD per session attended; early sessions showed little gain | **Consistent use matters.** Habit features are worth building if they're honest (see §7) |
| **Google LearnLM** (2024–25) | Default chat models are tuned to *present information*, not to engage learners; pedagogy has to be specified in system instructions | StudyFlow's prompt is the product. Version it and evaluate it like code |

---

## 6. What students complain about (reviews)

Based on Trustpilot and review-analysis blogs. I found no Reddit threads, so treat this as indicative.

1. **Subscriptions, billing and cancellation.** The most common 1-star theme. → StudyFlow's "no subscription, no extra billing" is a real advantage. Say so prominently.
2. **Inaccurate AI content** (wrong cards; correct answers marked wrong). → Add a **"report / fix this question"** action that edits or removes the item and feeds the next generation. Show source citations on every card.
3. **Paywalls and rate limits.** → Already avoided; show plan-limit errors clearly (already done).
4. **Partial upload analysis.** → StudyFlow's coverage audit already addresses this. *Show it*: a "covered N/N concepts" badge after planning.

---

## 7. Recommendations in detail

### P0-1 Spaced review queue (FSRS)

- **Data:** new `ReviewItems(id, courseId, lessonId, conceptId, kind, payload, source refs, fsrs state: due, stability, difficulty, reps, lapses, state, lastReview)` and `ReviewLogs(itemId, rating, reviewedAt, elapsed, scheduled)` with a migration to schema 5.
- **Sources of items:** (a) every answered quiz question becomes a review item, with the wrong answer scheduled sooner; (b) at lesson completion, generate 3–6 atomic recall items per concept (one cheap AI call that can run alongside the existing prepared-practice queue in `src/practice-preparation.ts`).
- **Formats:** free recall rather than recognition where possible (show the question → student types or thinks → reveal → rate *Again/Hard/Good/Easy*). Reuse the ABCD bank only for rapid reviews.
- **Home screen:** a "Today" panel: *N reviews due · ~M min*, then lessons. Reviews first, new material second.
- **Scheduling:** `ts-fsrs` with target retention 0.9 by default, adjustable, plus an optional **exam date** that front-loads reviews before the deadline.
- **Interop:** export to Anki (CSV is simple; `.apkg` later) so power users aren't locked in. That builds trust.
- **Local-only, no AI needed to review.** Reviews work offline and use no plan allowance. Competitors that depend on the cloud can't match that.

### P0-2 Exit check sets lesson status

- "I understand, next lesson" → **"Check me, then next lesson"**: 2–3 quick retrieval questions on the objective (prepared ahead with the existing prepared-practice cache, so no waiting).
- ≥ 2/3 correct → `completed`. Otherwise → `needs_review` (the status already exists) and a targeted explanation, and the student can still move on.
- Keep a visible **"Skip check"** override. Respect autonomy, but record that the lesson was skipped.
- This changes the current invariant ("quiz completion never changes lesson completion"). Make it opt-in at first (Settings → "Require exit check"), then make it the default once tested.

### P0-3 Active tutor by default

Prompt changes in `src/learning.ts`, at no extra AI cost:

1. **Open with a prequestion:** "Before I explain: what do you think X does?" Any answer counts, and a skip button avoids friction.
2. **Explain in chunks** (about 3–5 per lesson), each ending with **one check-for-understanding question**. Move on based on the answer.
3. **Guardrail:** for problems or exercises, give staged hints and never the full solution before an attempt, unless the student explicitly asks twice (Bastani).
4. **Teach-back:** an optional "Explain it back to me" quick action. The AI grades the explanation against the objective and lists missing points, which become review items.
5. Keep a **"Just explain it"** toggle for students cramming or reviewing. Some students will want the current behaviour.

Version the prompt (`TUTOR_PROMPT_VERSION`) and add a small offline eval set of simulated student turns, as LearnLM does with role-play evals, so changes are compared rather than judged by feel.

### P1-4 Concept mastery map

- Link every quiz and review item to `conceptId` (already produced by lesson planning).
- Mastery per concept = recent accuracy weighted by FSRS retrievability. Show it as a grid or graph in the learning-path sidebar: green / amber / red / untested.
- **"Practice my weak spots"** builds a mixed quiz from the weakest concepts across lessons. This doubles as interleaving.

### P1-5 Confidence and calibration

- After each answer, ask: *Guess · Unsure · Sure* (one click, keyboard 1/2/3).
- Wrong + Sure → highlight the feedback ("you were confident, so this one's worth a second look") and schedule an early re-review.
- A course stats panel shows calibration ("When you say *Sure* you're right 72% of the time").

### P1-6 Cumulative and interleaved exams

- Course-wide quizzes already exist on request. What's missing is turning them into a workflow:
- **"Mock exam"** for a course or a range of lessons: mixed formats and lessons, a timer, and no feedback until the end, to imitate real exam conditions.
- **Scheduled mixed review:** feed course-scope questions into the spaced review queue (P0-1), so cumulative practice comes back on its own instead of only when the student asks.
- Interleave *similar, confusable* concepts preferentially. Use the concept inventory to find siblings.

### P1-7 Honest habit features

- A **weekly** goal (e.g. "4 study days") rather than a punishing daily streak. Allow "freeze" days. Show a reviews-done heatmap.
- Optional Windows toast: "12 reviews due (~6 min)." Off by default and capped at one a day.
- No guilt notifications or dark patterns. Duolingo's own data shows streaks raise short-term retention; there's no independent evidence that they improve learning.

### P2 Further work

- **Show the coverage audit** ("42/42 source concepts covered") and **"report / fix question"** (§6).
- **Deterministic checkers:** a math checker (symbolic equality via a CAS library) and a sandboxed code runner (Python via Pyodide/WASM). These address "correct answer marked wrong", one of the most damaging complaints. Already deferred in ROADMAP.
- **Long-history summarization** (deferred) becomes more important as conversations grow.
- **Provider resilience:** an optional bring-your-own API key or a local model (OpenAI-compatible endpoint) behind the existing `connection.generate` boundary. The ChatGPT OAuth route is marked preview.
- **Distribution:** code signing and auto-update (electron-updater) before sharing with anyone else. SmartScreen warnings put new users off.
- **Mobile review companion:** reviews are a 5-minute phone activity. A PWA that syncs the review deck (export/import file first, sync later) would let StudyFlow compete with Anki/Quizlet on mobile without moving the tutor off the desktop.
- **OCR / diagram support** for scanned PDFs (deferred). Lecture slides are often images.
- **Refactor `ui/App.tsx`** into Study / Chat / Review / Settings modules before P0 UI work.

---

## 8. How to know it's actually "better"

Don't measure engagement. Measure retention.

| Metric | How | Target |
|---|---|---|
| **Delayed retention** | Auto-generated 7-day and 30-day check on completed lessons (part of the review queue) | Above 80% at 30 days for completed lessons |
| **Calibration error** | \|confidence − accuracy\| across answers | Falling over time |
| **Review adherence** | Due reviews done within 1 day | Above 70% |
| **Exit-check pass on first try** | Share of lessons passed without re-explanation | A tutor-quality signal; compare prompt versions |
| **Plan coverage** | Concepts covered / concepts in inventory | 100% (already audited) |
| **Question defect rate** | "Report question" clicks / questions answered | Below 2% |

A simple self-experiment: study two comparable lessons, one with the current flow and one with exit check + spaced review, then test both cold after 2 weeks.

---

## 9. Suggested order

1. Refactor `App.tsx` (no behaviour change) and add the schema 5 migration with `ReviewItems`/`ReviewLogs`.
2. FSRS review queue, a "Today" panel, and quiz answers flowing into review items.
3. Exit check (opt-in), then active-tutor prompt v2 with an eval set.
4. Concept mastery map, confidence ratings, "practice weak spots".
5. Mock exams, exam-date planning, Anki export.
6. Report-question flow, coverage badge, honest habit features.
7. Distribution (signing/auto-update), provider fallback, mobile review companion.

## 10. Similar apps: what they do better, and how StudyFlow can do better

A closer look at interaction design, not just feature lists. Sources are linked under "UX research" below.

| App | What it does better than StudyFlow today | How StudyFlow can do better |
|---|---|---|
| **Gemini Notebook / NotebookLM** | Flashcards and quizzes sit in one *Studio* panel next to the sources. Each card has **Explain**, which answers with citations to the source. Since March 2026 you can mark cards *known / missed*, shuffle, rerun only the missed ones from a results screen, and progress carries across sessions. You can pick count (fewer/standard/more) and difficulty in a couple of clicks | StudyFlow already has citations and difficulty choices. Missing: **"rerun my mistakes"** from quiz results and **persistent known/missed state** across sessions, which is the first step toward the FSRS queue (§7 P0-1). Add **Explain this** with page/slide citations on every quiz question |
| **Gemini Guided Learning** | Starts with a **study plan and several starting points**, so you pick an angle that matches what you already know. Checks understanding along the way. Uses images, diagrams and video in explanations | StudyFlow's lesson plan is stronger: it's built from *your* material and audited for coverage. Copy the **"choose your starting point"** idea: on lesson start, offer "I'm new to this / I know the basics / Just quiz me". Render source images inline when they explain a concept |
| **ChatGPT Study Mode** | Socratic by default, with knowledge checks inside the conversation | StudyFlow runs on the same account but can add what chat can't: persistent progress, a review list and a mastery map. Make the tutor prompt check understanding (§7 P0-3) |
| **Khanmigo** | Hints and diagnosis come *after* the student submits work, not before | Lesson for StudyFlow: **students abandoned Khanmigo when it refused answers too often.** Use staged hints, but always offer "show me the solution" after an honest attempt. Hint research shows students value hints that explain the underlying concept and add context, delivered step by step |
| **Anki** | Best scheduling (FSRS), fully configurable, decks you own | Anki makes *you* write the cards and teaches nothing. StudyFlow can generate cards from what you were taught, with source citations, then schedule them with the same FSRS algorithm. Export to Anki so power users aren't locked in |
| **RemNote** | Notes and flashcards in one place: you review the material you wrote | StudyFlow's lesson conversations are the "notes". Let students **turn any tutor message into review cards** with one click ("Remember this") |
| **Mochi** | Simplicity: Markdown cards and a calm UI that reviewers call more intuitive than Anki or RemNote | Keep StudyFlow's review UI minimal: one card, four rating buttons, keyboard shortcuts 1–4, nothing else |
| **Quizlet / Knowt** | Huge libraries, instant sets, mobile-first | StudyFlow's advantage is *your* course material, audited coverage and no subscription. Don't compete on libraries |

**Patterns to copy, in priority order:**
1. *Rerun missed questions* plus known/missed state on quiz results.
2. *Explain this* with citations on every question.
3. *Choose your starting point* at lesson start.
4. *Remember this* on tutor messages, creating review cards.
5. Hints first, solutions always reachable after an attempt.

## 11. UI changes made in branch `ui-study-redesign`

Built and verified in the Electron UI suite (simulated AI, isolated profile). Screenshot: `artifacts/overview.png` (local, gitignored).

- **Overview: "Continue where you left off" card.** Shows the course, current lesson number and title, a progress bar and one primary **Continue** button. It prefers the last active unfinished course and replaces "hunt for the course card" as the main next step (Duolingo- and Brilliant-style single next action).
- **Overview: "Ready to review" list.** Lessons marked *Needs review* across all courses, one click to open each, with a short note that testing beats rereading. This is the visible first step of the review queue in §7, built from existing `LessonProgress` data with no migration.
- **Stat tiles:** completed / marked for review / ahead, as icon cards in place of the bare numbers. Course cards show an amber **"N to review"** badge.
- **Empty state:** a three-step "how it works" (import → review the plan → learn and check), so a first-time user knows what will happen.
- **Lesson screen: one clear "Check my understanding" action** beside "I understand, next lesson". It replaces three overlapping entry points (*Try an exercise*, *Test me*, the composer *Quiz* button), which all opened the same quiz. The quick chips now hold only the "understand" tools (explain code, simpler, example, deeper), shown as lighter pills.
- **Lesson start: "Warm-up quiz first"** beside "Explain this lesson", with a one-line note on why guessing first helps (prequestion effect, §4). Auto-explaining stays the default. **Settings → Studying → When a lesson opens → Let me choose** makes every new lesson wait on this start screen. Lessons opened from the review list never trigger an AI explanation.
- **"Needs review" status pill is amber**, matching the review colour everywhere.
- **Composer:** tools grouped on the left and send on the right, instead of spread across the whole width.
- **Known follow-up:** the app treats a lesson as explained once *any* tutor reply completes (`src/learning.ts`, unchanged from `master`). In *Let me choose* mode, a student who asks a question first and gets an answer won't get the full lesson explanation automatically; they can still ask for it in the chat. Persisting explanation attempts separately would fix this and needs a small data-model change. That belongs in its own PR.
- Backend: `Course` summaries include `review`, `activeLessonTitle` and `activeLessonPosition`, and `Snapshot.reviewQueue` lists up to 50 *needs review* lessons. These are read-only queries with no schema change.

---

## Sources

**Competitors and market**
- [RemNote: 10 Best AI Study Tools 2026](https://www.remnote.com/blog/best-ai-study-tools)
- [Dupple: 8 Best AI Study Tools 2026](https://dupple.com/learn/best-ai-study-tools)
- [Fora Soft: Best AI Study Tools 2026](https://www.forasoft.com/blog/article/ai-tools-creating-study-guides)
- [Acemate: Best AI for studying 2026](https://acemate.ai/en/blog/best-ai-study-tools/)
- [Glasp: AI Study Modes: ChatGPT vs Gemini vs Claude (2026)](https://glasp.co/articles/ai-study-modes-compared)
- [Glasp: Claude vs ChatGPT for Studying 2026](https://glasp.co/articles/claude-vs-chatgpt-for-learning)
- [Getlykke: ChatGPT vs Claude for Studying](https://www.getlykke.com/blog/chatgpt-vs-claude-for-studying)
- [Izzedo: How to Use AI for Studying (2026)](https://www.izzedo.chat/blog/how-to-use-ai-for-studying)
- [Masai: Best AI Study Tools for Exams](https://www.masaischool.com/blog/best-ai-study-tools-for-exams/)
- [Whizi: Best AI for studying](https://whizi.io/resources/best-ai-for-studying/)

**User complaints**
- [Quizlet reviews, Trustpilot](https://uk.trustpilot.com/review/www.quizlet.com?page=7)
- [StudyFetch reviews, Trustpilot](https://uk.trustpilot.com/review/studyfetch.com?page=6)
- [tl;dv: Is StudyFetch worth it in 2026?](https://tldv.io/blog/studyfetch-review/)
- [Revisely reviews, Trustpilot](https://www.trustpilot.com/review/revisely.com?page=3)
- [Unstar: what students and teachers complain about (2026)](https://unstar.app/th/blog/education-learning-app-reviews-what-students-teachers-complain-about-2026)

**Learning science**
- [Dunlosky et al. (2013), Psychological Science in the Public Interest](https://www.psychologicalscience.org/journals/pspi/1529100612453266/), [APS summary](https://www.psychologicalscience.org/news/releases/learning-techniques.html), [AFT article](https://www.aft.org/ae/fall2013/dunlosky)
- [Rowland (2014), testing effect meta-analysis](https://pubmed.ncbi.nlm.nih.gov/25150680/)
- [Adesope et al. (2017), Rethinking the Use of Tests](https://education.wsu.edu/documents/2018/01/rethinking-use-tests.pdf/)
- [Karpicke (2025), retrieval-based learning review](https://learninglab.psych.purdue.edu/downloads/2025/2025_Karpicke_Retrieval_Based_Learning_Review.pdf)
- [Cepeda et al. (2008), temporal ridgeline of optimal retention](https://pubmed.ncbi.nlm.nih.gov/19076480/)
- [Brunmair & Richter (2019), interleaving meta-analysis](https://pubmed.ncbi.nlm.nih.gov/31556629/)
- [Hypercorrection persists over a week](https://pubmed.ncbi.nlm.nih.gov/21989771/), [beyond hypercorrection](https://eprints.soton.ac.uk/412186/1/Beyond_Hypercorrection_manuscipt_R2_Final.docx)
- [Prequestion meta-analysis](https://par.nsf.gov/servlets/purl/10511812)

**Spaced repetition**
- [Open SRS benchmark (Expertium)](https://expertium.github.io/Benchmark.html)
- [Anki FAQ: which algorithm](https://faqs.ankiweb.net/what-spaced-repetition-algorithm)
- [History of FSRS for Anki (LessWrong)](https://www.lesswrong.com/posts/G7fpGCi8r7nCKXsQk/the-history-of-fsrs-for-anki)

**AI tutoring evidence**
- [Bastani et al. (2025), PNAS: Generative AI without guardrails can harm learning](https://ideas.repec.org/a/nas/journl/v122y2025pe2422633122.html), [Wharton summary](https://knowledge.wharton.upenn.edu/article/without-guardrails-generative-ai-can-harm-education/)
- [Kestin et al. (2025), Scientific Reports: AI tutoring outperforms active learning](https://pmc.ncbi.nlm.nih.gov/articles/PMC12179260/), [Harvard Gazette](https://news.harvard.edu/gazette/story/2024/09/professor-tailored-ai-tutor-to-physics-course-engagement-doubled/)
- [De Simone et al. (2025), World Bank: From Chalkboards to Chatbots](https://openknowledge.worldbank.org/entities/publication/15e1ff08-15ae-4f7a-b2a8-d146e6c113ee/full), [VoxDev summary](https://www.voxdev.org/topic/education/how-ai-tutors-improved-learning-nigeria)
- [LearnLM tech report](https://arxiv.org/html/2412.16429v3), [Google LearnLM](https://cloud.google.com/solutions/learnlm?hl=en)

**Habit and engagement**
- [Duolingo: streak research](https://blog.duolingo.com/duolingo-streak-research/), [How streaks keep learners committed](https://making.duolingo.com/how-streaks-keep-duolingo-learners-committed-to-their-language-goals)

**UX research (§10)**
- [Google: NotebookLM flashcards and quizzes](https://blog.google/technology/google-labs/notebooklm-app-quizzes-flashcards/), [9to5Google](https://9to5google.com/2025/09/08/notebooklm-flashcards-quizzes/), [Workspace update, March 2026](https://workspaceupdates.googleblog.com/2026/03/new-ways-to-customize-and-interact-with-your-content-in-NotebookLM.html)
- [Google: Guided Learning in Gemini](https://blog.google/outreach-initiatives/education/guided-learning/), [Tom's Guide review](https://www.tomsguide.com/ai/google-gemini/google-geminis-guided-learning-feature-makes-ai-actually-check-if-you-understand-heres-how-it-works), [PCWorld](https://www.pcworld.com/article/2967460/get-your-own-tutor-with-googles-new-ai-service.html), [Gemini help](https://support.google.com/gemini/answer/16448384?hl=en)
- [KQED MindShift: students didn't want Khanmigo's questions either](https://www.kqed.org/mindshift/66662/students-didnt-get-answers-from-khanmigo-they-didnt-want-its-questions-either), [Khan Academy: how we built AI tutoring tools](https://blog.khanacademy.org/how-we-built-ai-tutoring-tools), [Chain-of-hints study (arXiv)](https://arxiv.org/html/2510.21087v1)
- [RemNote vs Anki](https://www.mindomax.com/remnote-vs-anki), [RemNote vs Mochi](https://www.itechguides.com/compare/remnote-vs-mochi/), [Best spaced repetition software (Lifelong Learning Club)](https://evakeiffenheim.substack.com/p/the-best-spaced-repetition-software)
