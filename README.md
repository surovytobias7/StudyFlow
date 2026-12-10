# StudyFlow

A local-first Windows tutor with a T3 Code-inspired workspace. Import study material, review an AI-generated learning path, and learn **one lesson at a time**. Questions, examples and optional exercises stay in that lesson. The next-lesson button saves completion and opens a fresh conversation.

## Launch

1. Download [StudyFlow-Setup.exe](https://github.com/surovytobias7/StudyFlow/releases/latest/download/StudyFlow-Setup.exe) (always the newest release) and complete the Windows installer.
2. Launch **StudyFlow** from its desktop icon or the Start menu. The default installed executable is `%LOCALAPPDATA%/Programs/StudyFlow/StudyFlow.exe`.
3. Your saved ChatGPT session is restored. If you have not connected an account yet, open **Settings → Continue with ChatGPT** and authorize eligible plan usage in your system browser.

The installed app includes the frontend, Electron backend, SQLite runtime and importers. **No Node.js, npm command, terminal, development server or cloud server is required.** Internet is needed for ChatGPT responses; saved conversations, documents and progress remain local.

The installer is unsigned. Windows may show an unknown-publisher/SmartScreen prompt. For an unpacked installation, keep the entire `release/win-unpacked/` folder together and launch its `StudyFlow.exe`; copying only that executable is insufficient.

## Development only

For development, use Node.js 24:

```powershell
npm install
npm start
```

If your Windows trust store contains an organizational CA and npm reports a certificate error, set `$env:NODE_OPTIONS='--use-system-ca'` before installing/building. Do not disable TLS verification.

## Use

The **Overview** shows a *Continue where you left off* card for your current course and lesson, and a *Ready to review* list of lessons you marked **Needs review** across all courses. Research behind the design: [docs/competitive-research.md](docs/competitive-research.md).

In **New learning session → Start with a topic**, describe what you want to learn without uploading a file. **Research topic and create lessons** performs required web research, then a second web-based verification of terminology, formulas and worked examples. Both phases must return completed search calls and at least two provider citation annotations; otherwise no course is saved. Review the saved report and clickable sources before starting the generated lessons. This uses the connected model's web search and does not substitute an offline answer when browsing fails. AI source synthesis can still contain errors.

Use **Normal chat → New chat** to ask any question immediately. Files and images are optional. Each chat is saved automatically; reopen, rename or delete it in the sidebar. Normal Chat never changes course progress. **Study mode** opens the structured lesson workflow below. Both modes use the same ChatGPT connection.

**Explain code / Vysvetliť kód** is available in both chat modes and beside saved code blocks. Paste code or use **Choose file** to load a C# `.cs`, `.txt` or `.md` file, then choose an explanation level and optionally specify what is unclear. The tutor explains its purpose, divides it into logical blocks with original line references, and walks through a concrete example with variable values and relevant edge cases. Code is analyzed without execution; explanations stay in the current conversation and preserve lesson progress and unsent drafts. C# files also work with **Attach** in Normal Chat and as study materials. UTF-8 and BOM-marked UTF-16 preserve Unicode, indentation and blank lines. See [the teaching approach and research sources](docs/code-explanation.md).

Attach PDF/PPTX/images/text directly in Normal Chat for summaries, page questions, comparisons or exercises. The **Documents in this chat** list reopens extracted content; saved attachments remain available after long conversations and restarts. Ask by filename to select an older document. Requests include relevant excerpts from up to eight documents (90,000 text characters total) and up to eight images; the full extracted text stays local. Very large documents are not sent in full on each turn.

For a **full learning path**, leave the learning-goal field empty. For **focused learning**, enter a topic or instructions and optionally a page/slide range before selecting a file or importing notes/URL. The generated preview and subsequent tutor stay within that scope; the original document is retained.

Select **one or two files together** in Study Mode (hold Ctrl to select both). Related content from both files can share the same lesson, including a pair of `.cs` files. In an existing single-file session, open **Source material → Add second file to this lesson**. Both files are saved locally and included in that lesson's tutoring and quizzes; adding a file preserves the existing explanation and progress. Ask a follow-up to explain their connection. The dedicated Explain Code dialog accepts up to 60,000 characters.

Web research is offered automatically in both chat modes through the official OpenAI **web_search** tool on the existing ChatGPT connection. Stable concepts usually need no lookup; current, uncertain or specialized claims can trigger research. **Deep research** requests more thorough source verification; it is not a separate hosted Deep Research product. The tutor is instructed to prefer official/primary sources, cross-check important claims and acknowledge conflicts. Research depth and source count adapt to the question. The subscription-sharing route does not support max_tool_calls, so search-count guidance is a soft limit. Only actual provider citation annotations become clickable web sources; uploaded-document references remain distinct. Unsupported search returns a clear error with saved history preserved and no alternate billing.

In a lesson, use **Check my understanding**; in Normal Chat use **Quiz**. With **Settings → Studying → When a lesson opens → Let me choose**, new lessons wait on a start screen offering **Explain this lesson** or **Warm-up quiz first** instead of explaining automatically. You can also ask for questions in chat to open interactive practice. From a lesson, it starts **four ABCD questions automatically**, or resumes unfinished practice. No topic field is required. **Customize practice** optionally changes the topic, count (1-10), difficulty or format: Multiple Choice, Written Answer, Coding Exercise, Math Exercise. Natural-language requests also work. Questions use source excerpts and recent lesson discussion. One AI request generates and internally checks solutions and distractors, using a compact exact-count choice schema; a second request occurs only for one bounded format repair. Questions are validated locally before saving. Options and their feedback are shuffled together with balanced answer positions; existing saved quizzes keep their ordering. Answer keys remain in the main process until submission. Choice grading is local; written answers receive structured AI feedback and code is never executed. Scores, explanations, mistake review and unfinished quizzes persist. Quiz completion never changes lesson completion. Preparation status updates while JSON streams, without exposing answer keys. Live four-question timings with `gpt-6-luna` were 20.4–32.5 seconds in three representative lessons; provider load, material and retries affect duration. Generation can be cancelled.

New learning paths first extract important concepts from the entire selected material, then group them globally by topics and prerequisites. Text segments are only transport units, never lesson boundaries. A second audit checks concept coverage and source references before a new course is saved. Existing courses and progress are never regenerated. Tutor prompts emphasize appropriate prerequisites, what/why/how/when, meaningful examples, essential source details and focused follow-up answers without a fixed word limit.

Settings contains separate **Interface language** and **Default AI response language (both modes)** choices. The AI-language selector in a chat or course overrides the default for that conversation/session. Changing it affects future replies and preserves history and progress, regardless of the source document's language.

1. Open **Settings → Continue with ChatGPT** and authorize eligible plan usage. Existing credentials from the connection test are retained.
2. Choose a model and your explanation language. Interface language and tutor language are independent.
3. Choose **New learning session** and import a file, URL, or pasted notes/transcript.
4. Rename, remove or reorder draft lessons, then start learning.
5. Ask questions or use quick actions. Click **I understand, next lesson** / **Rozumiem, ďalšia lekcia** when ready. Exercises are optional.
6. Use the learning-path sidebar to revisit lessons. Undo completion or mark a lesson incomplete/for review. Restarting restores the saved workspace.

Each lesson in the Learning Path sidebar has a **Mark as completed / Mark as incomplete** action, including unopened lessons. To complete the entire path at once, use **⋯ → Mark Learning Path as Completed** and confirm. **Undo** restores the exact previous lesson states. **⋯ → Reopen Learning Path** restores the previous states and opens the first unfinished lesson; for a path completed through the ordinary workflow, it reopens the first lesson and keeps the others completed. These actions never call AI or remove saved conversations/materials.

StudyFlow updates itself from [GitHub Releases](https://github.com/surovytobias7/StudyFlow/releases). The installed app checks at startup and every four hours, downloads a newer version in the background and asks whether to restart now; otherwise the update is installed when StudyFlow is closed. Shortcuts and `%APPDATA%/StudyFlow/` data are kept. Versions before 0.2.0 have no updater, so install 0.2.0 or newer once manually over them. Development runs (`npm start`) and `STUDYFLOW_DISABLE_UPDATES=1` never check for updates.

## Publishing a release

1. Raise `version` in `package.json` (each release needs a higher version), commit and push it.
2. Run `npm run release`. It requires a clean, pushed commit and the authenticated `gh` CLI, builds the installer and publishes `StudyFlow-Setup.exe`, its `.blockmap` and `latest.yml` as GitHub release `v<version>`.
3. Installed copies pick the release up automatically. The website download link stays the same: `https://github.com/surovytobias7/StudyFlow/releases/latest/download/StudyFlow-Setup.exe`.

PDF text, PPTX, PNG/JPEG/WebP, TXT, Markdown and C# (.cs) are supported. Click a source in the learning sidebar to read extracted material and included images offline. Public HTTPS webpages are extracted locally; YouTube attempts public captions and falls back to pasted transcripts.

## Storage and security

Data lives under `%APPDATA%/StudyFlow/`: `studyflow.sqlite`, `materials/`, and DPAPI-encrypted `account.credentials`. Keep this directory when moving/backing up learning data. Windows-protected credentials are tied to the Windows account and may require signing in again after migration.

Electron uses a sandboxed isolated renderer, no Node integration, sender-validated IPC, schema validation, blocked navigation, and a restrictive CSP. Credentials stay in the main process. Original files are copied locally. No code execution, cloud database, hosting, API key or automatic billing fallback is used.

The [official ChatGPT local/open-source OAuth flow](https://developers.openai.com/siwc/token-sharing-open-source/sign-in) supplies model discovery and Responses inference. `store:false`, `stream:true` and local history are used. Inference succeeds only after completed text and `response.completed`. Plan limits remain controlled by OpenAI. Disconnect attempts remote revocation and clears tokens locally.

## Validation

```powershell
npm test
npm run test:ui
npm run package:win
```

61 automated tests cover C# source-file decoding and validation, code-explanation source preservation, shared teaching instructions, language/progress isolation, source references in long-page excerpts, retained initial lesson context, named older quiz documents, offline study-question persistence, content coverage across transport boundaries, single-request quiz generation, compact schema/recovery/defaults, balanced option/feedback shuffling, private streaming progress, bounded lesson context, LaTeX compatibility, callback rejection, streaming, malformed responses, plan validation, individual/whole-path completion, idempotency, transactional rollback, undo, revisits, real v1-to-v3 SQLite migration, independent normal conversations, response-language defaults/overrides, interrupted responses, safe shutdown, plan-limit recovery, file errors, presentation ordering, localization and URL address restrictions. `test:ui` drives the actual Electron renderer and preload against an isolated SQLite database and simulated AI; it never reads credentials or uses plan allowance. It also checks keyboard quiz focus/Enter navigation, concurrent startup model discovery, chat CRUD, optional attachments, Markdown/code/math, both languages, mode switching, manual lesson/path actions and restoration. Study layout screenshots cover 1920x1080, 2560x1440, 1366x768 and simulated 125%/150% scaling in `artifacts/study-layout/`.

The installed 0.1.4 EXE also passed local production regression using `node scripts/test-release.cjs "$env:LOCALAPPDATA/Programs/StudyFlow/StudyFlow.exe" --local-update`: native IPC, individual/path completion, confirmation/cancel, process restart, SQLite progress restoration, reopening, dashboard and saved Normal Chat/language preference. This uses a temporary fixture profile and no AI. Evidence: `artifacts/release-verification/local-update-result.json`. The existing installation was updated in place and its data files were verified unchanged.

Live verification on 2026-10-30 passed OAuth/model discovery/inference and a separate acceptance database using `fixtures/oop-acceptance.pptx`: generated six lessons, taught Lesson 1, answered a follow-up and example, completed Lesson 1, taught Lesson 2, preserved earlier conversations, and restored state after database reopen. Credential-free evidence is in `%APPDATA%/StudyFlow/acceptance/`. Release 0.1.4 subsequently passed all 17 live native acceptance checks, including normal chat, both languages, native PDF/PPTX imports, content-based full/focused plans, one-lesson tutoring, quiz submission, progress/navigation, actual web citations and full-process restart (`artifacts/release-verification/result.json`). Installed 0.1.5 additionally passed local upgrade regressions and a live four-question quiz with balanced choices, submissions, feedback, 75% results and full process restart without lesson completion (`artifacts/release-verification/quiz-update-result.json`). That additional installed generation took 40.9 seconds; provider latency is variable. All 14 user database tables retained identical counts/hashes across update and startup.

To repeat the live acceptance run (uses your ChatGPT allowance), close the app and run:

```powershell
npm run build
node scripts/start.cjs --acceptance
node scripts/start.cjs --acceptance-normal
```

Live Normal Chat verification on 2026-10-31 passed three streamed requests: no-file Slovak explanation, an English follow-up with saved history, and an English attachment summarized in Slovak. It created no courses or progress. Evidence: `%APPDATA%/StudyFlow/acceptance/normal-2026-10-31T18-03-40-770Z/result.json`.

Installed 0.1.7 passed 61 automated tests and eight local production checks, including the Explain Code dialog, native UTF-16 C# file selection, Normal Chat `.cs` attachments and full-process restart. The update reused the existing installation and desktop shortcut; all 14 user database tables retained identical counts/hashes after startup. User data was backed up under `%LOCALAPPDATA%/StudyFlowBackups/`. These installed checks use an isolated profile without AI calls. Evidence: `artifacts/release-verification/update-0.1.7/result.json`.

Installed 0.1.8 passed 66 automated tests, the Electron UI suite (including code larger than the previous limit), and ten isolated production checks. Native checks add a second C# file to an existing lesson and verify both sources after process restart. Live AI checks reproduced and fixed the original C# reference-validation failure, explained the complete 13,563-character file, and built one shared lesson from two companion C# files. All 14 real user database tables retained identical counts/hashes after installation and startup. Evidence: `artifacts/release-verification/update-0.1.8/result.json`.

## Current limitations

The following are postponed beyond the first release and do not require extra services for the core workflow:

- PDF extraction reads selectable text, not scanned pages or diagrams. Use screenshots for visual material.
- PPTX retains actual slide order and includes up to 12 embedded images (each up to 3 MB). Charts, animations and exact slide layouts are not rendered. PowerPoint/LibreOffice conversion is not installed or implemented.
- Long material is analyzed through complete-source concept extraction in bounded transport segments, followed by global lesson grouping and coverage validation. Conversation requests currently include the last 30 complete messages; older history remains locally readable.
- One saved ChatGPT registration is supported. Live refresh/revocation and account switching need additional validation/work.
- Exercise feedback is AI-generated and saved separately; there is no deterministic mathematics checker or code execution.
- Public caption availability varies; StudyFlow never claims to have watched a video.
- In-place installation, original shortcut startup, preexisting profile preservation and all 17 live installed checks are verified. Uninstall testing and additional edge cases remain deferred. Automatic updates rely on the unsigned NSIS installer; code signing is not configured, so SmartScreen may warn on first download.

The sole development roadmap is [ROADMAP.md](ROADMAP.md).

Zoom controls: Ctrl + / Ctrl = to enlarge, Ctrl - to reduce, Ctrl 0 to reset; numpad + and - also work. The toolbar provides the same controls, and the preference is saved locally. Both chats preserve your position while reading older messages and provide a button to return to the latest message.
