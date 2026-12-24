# StudyFlow

Windows desktop tutor: Electron main process in `src/`, React interface in `ui/`, SQLite on the user's computer, AI through the user's own ChatGPT plan.

Read before changing behaviour or looks: [docs/PRODUCT.md](docs/PRODUCT.md), [docs/DESIGN.md](docs/DESIGN.md), [docs/SECURITY.md](docs/SECURITY.md). [ROADMAP.md](ROADMAP.md) is the only roadmap.

## Commands

```powershell
npm ci
npm test              # build and automated tests
npm run test:ui       # the real window with an isolated profile and simulated AI
npm start             # the app with the developer's REAL profile
npm run package:win   # installer in release/, nothing is published
```

## Rules

- Before calling a change done, follow [.claude/skills/verify/SKILL.md](.claude/skills/verify/SKILL.md) and say what you saw.
- Only on the owner's request: `npm run release` (every installed copy updates itself from it) and anything that uses the owner's ChatGPT account: `scripts/start.cjs` with any `--acceptance…` flag or `--diagnose-connection`, and `npm run test:release` without `--local-update`.
- Never open, change or copy the data in `%APPDATA%/StudyFlow/`. Tests use their own temporary profile.
- A change of the database needs a migration that keeps existing courses, chats and progress, and a test for it.
- Interface texts exist in English and Slovak (`src/localization.ts` and texts written directly in `ui/`). Change both.
