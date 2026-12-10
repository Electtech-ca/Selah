# Selah

Selah is a responsive Christian library, Bible reader, and prayer community prototype.

## Run locally

Use Python 3.10 or later. From the extracted `Selah` folder, run these commands in a POSIX shell:

```sh
python -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python server.py
```

Open http://localhost:3000/. On Windows, activate the environment with `.venv\Scripts\Activate.ps1` in PowerShell and run the same Python commands. The environment setup and dependencies are required for natural narration. The rest of the application can start with `python server.py` using the Python standard library.

Set a private `SELAH_REVIEW_KEY` before starting the server if you need access to the reviewer workspace. See [Admin Studio](#admin-studio) for one-time owner setup. The server listens on port 3000 by default. `PORT` overrides the port. `SELAH_DATA` overrides the data directory. Keep the same data directory across restarts to retain rooms, submissions, contacts, and discussions.

## GitHub repository

The project is a Python application with a JavaScript frontend. Commit the contents of the extracted `Selah` folder, including the README and `.gitignore`. Use a Python-capable host if you later deploy the app. GitHub Pages can serve static files only.

The complete archive includes the narration models, which are ignored by Git by default because of their size. Keep them locally or download them from the pinned release below. The GitHub source archive leaves them out. The archives start with a clean database and contain the included sample library and media. Live preview data and credentials are excluded.

## Review workflow

Anyone with preview access may submit an article, audio, or video under a biblical theme. The server checks required fields and the media type and size. Materials enter a private queue. Use the reviewer key at `/#review` to inspect the text and media, then approve or reject the submission. Rejected submissions stay out of the library and show the author the reason. The sample review policy is displayed on the contribution page.

## Deployment scope

The preview includes the English KJV, local reading preferences and bookmarks, server-side speech synthesis, original demo resources, persisted submissions and discussions, a local prayer journal, calendar export, and links to externally hosted Jitsi calls. Jitsi access and YouTube playback depend on the external providers and users’ platform settings. Uploaded media is capped at 20 MB and served from local storage. The sample photos come from Unsplash and the hero artwork was generated for Selah.

Before a public rollout, finalize the doctrinal policy and reviewer ownership. Add member identities, role-based review access, abuse reporting and moderation, youth safety controls, multilingual translations and supporting Bible licenses, durable object storage with media processing and adaptive streaming, and a supported conferencing deployment. The SQLite service targets a single instance.

## Natural narration

The preview uses the Apache-2.0 Kokoro model on the Selah server and offers three English voices. If your copy does not include the model assets, install `requirements.txt` and place `kokoro-v1.0.int8.onnx` and `voices-v1.0.bin` in `models/`. Both files are available from the Kokoro ONNX v1.0 model release at https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0. Run the server with the Python environment where the dependencies were installed.

## Group chat

Open `/#chat` for shared rooms, replies, emoji reactions, stickers, comics, downloadable files, and inline audio, video, and images. The preview includes The Commons, Scripture Together, Prayer Circle, and Worship Room. New groups can be discovered by anyone with preview access, and invitation links go directly to the selected group.

Chats, reactions, and attachments are stored in SQLite. Each message accepts one attachment up to 12 MB. Supported formats include common images, audio and video, PDF, Word, Excel, PowerPoint, CSV, and plain text. Chat sharing is separate from submission to the reviewed library. A browser-scoped guest ID tracks a participant's reactions. A public deployment should add member identities, room access controls, reporting and moderation, file scanning, and durable media storage.

## Admin Studio

Open `/#admin` for publishing, the CRM, community moderation, and analytics. To configure an owner for a new instance, set a random `SELAH_ADMIN_SETUP` before starting the server and open `/#admin/setup/<setup-token>`. The setup flow stores a salted password verifier and can be used once. Subsequent sessions use the owner password. An optional `SELAH_ADMIN_KEY` environment variable can serve as an operator credential. Owner sessions expire in eight hours or when the app server restarts. The reviewer key grants access only to the earlier review workflow.

The Resource Studio supports drafts, review decisions, publication, and reversible archives. The CRM maintains private contact records and stages. Community moderation can hide or restore scheduled gatherings, chat groups, chat posts and attachments, and other discussion posts. Admin writes appear in the activity log. Analytics track aggregate page opens by UTC date and measured API latency to response headers and errors since process start. The bundled library and gatherings can be disabled on a new test database with `SELAH_SEED_LIBRARY=0`.

## Meditation and YouTube

Meditation offers suggested passages and a custom book, chapter, and verse-range picker. The current passage and optional personal YouTube link stay in the browser. Scripture uses Selah’s KJV and narration. Quiet time, journaling, and existing library audio and video work independently of YouTube.

YouTube appears in Meditation, reviewed library videos (including book-style plans), and shared group-chat links. The app stores a validated video ID, builds a privacy-enhanced embedded player only when a user requests it, and provides a direct watch link for videos that restrict embedding. A YouTube library submission follows the same review gate as an uploaded video.


## Reading plans and prayer audio

Browse `/#authors` for published contributions by author. Add individual resources to `/#plan` to build a book-style reading plan with chapters and saved progress. `/#goals` tracks the daily Bible reading streak and quiet-time goals in the browser.

The prayer sound mixer appears in Meditation and the Prayer Room. It includes soft rain, ocean waves, and a soft instrumental. Users can layer library prayer audio or a recording from their device with separate volume and repeat controls. A file chosen for the mixer stays in that browser tab. The included sample library has no praying-in-tongues recording.
