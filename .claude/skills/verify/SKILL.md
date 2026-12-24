---
name: verify
description: Check a change to StudyFlow by running the real Electron window with an isolated profile and trying to break it. Use before committing or shipping any change to what the app does or how it looks, but not for docs or tests alone.
---

# Verify StudyFlow

Work only with isolated profiles. `npm start` opens the owner's real data, so do not use it for testing.

1. Run `npm test`. Stop and report if it fails.
2. Create the folder `artifacts` if it is missing (the test does not do it and fails without it), then run `npm run test:ui`. It drives the real window, preload and SQLite with simulated AI and writes screenshots to `artifacts/`. Open the ones for the screens you changed and look at them.
3. If the change adds or alters something the user can do, extend `scripts/ui-smoke.cjs` with it, including one case that should fail. Make sure the new check fails without your change.
4. Try to break it, in the UI test or a unit test, whichever fits:
   - close and reopen the database in the middle of an answer;
   - cancel a running request, then ask again;
   - an empty, a very large and a damaged file; a file name with accents;
   - the same action twice, quickly;
   - Slovak interface, light theme, 1366x768 and 150 % zoom.
5. For a change of packaging, updates or file access, run `npm run package:win` and then `npm run test:release -- "release/win-unpacked/StudyFlow.exe" --local-update`. With `--local-update` it uses a temporary profile and no AI. Never leave that option out: the script would then use the owner's sign-in and ChatGPT allowance.
6. Real AI answers cost the owner's allowance. If the change touches prompts or requests, say that you tested only with simulated AI and ask whether to run the live acceptance.
7. Say what you ran, what you saw and what you did not check. If it did not build or start, give the error.
