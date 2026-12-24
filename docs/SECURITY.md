# Security

Found a problem? Open an issue without the details of how to misuse it. The current protections are listed in the README under "Storage and security".

## What to protect

- **The ChatGPT sign-in.** Tokens stay in the main process and are stored encrypted by Windows. They never reach the interface, logs, test evidence or the repository.
- **The student's data.** Materials, chats and progress are stored only on the computer. The AI gets what a task needs: creating a learning path sends the whole selected material with its pictures, a chat sends excerpts. Do not send more than that.
- **The border between interface and system.** The window runs in a sandbox without Node. Every command through `poc/preload.cjs` is checked for its sender and content in the main process. Do not add a general command such as "run this" or "read this path".
- **Everything from outside is untrusted:** files, web pages, video captions and AI answers. They are shown as text or cleaned Markdown and are never executed. Web addresses on the private network stay blocked.
- **The update channel.** A release installs itself on every computer with StudyFlow. The installer is not signed, so the GitHub account is the only protection: publish only from a clean, reviewed commit.

## What is not a concern

- A person who already controls the user's Windows account. They can read the same data as the user.
- The student reading quiz answers on purpose by taking the app apart. The answers are hidden to help learning, not as a secret.
- Windows warning about an unknown publisher. It is expected without paid signing.
