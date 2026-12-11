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

## Admin Portal

The Admin Portal (`/#office`, "Admin Portal" in the side menu) is one sign-in for everyone who helps run the church. A bar at the top links the Church Office, Website & Library (`/#admin`) and Team (`/#team`).

| Role | Signs in with | Can use |
| --- | --- | --- |
| Owner | No email, just the owner password (or `SELAH_ADMIN_KEY`) | Everything |
| Church admin | Email and password | Everything: all groups, members, services and giving, reports, the website and library, and the team |
| Group leader | Email and password | Only their own groups: members, meetings, attendance, group announcements and group reports. No services, giving, website or team |

To add someone, open **Team**, press **Invite someone**, enter their name and email, pick a role and (for a group leader) tick their groups. Selah makes a private invitation link (`/#join/<code>`) that you send by WhatsApp, email or copy and paste. They open it, choose a password of at least 10 characters, and they are signed in. The link works once, for 7 days. If someone forgets their password, press **New sign-in link**. **Remove access** signs them out at once. Changing someone's role or groups also signs them out, so their next sign-in uses the new access.

Group leader limits are enforced by the server, not only hidden in the screens. Sessions last eight hours and end when the server restarts.

## Database: SQLite or PostgreSQL

Selah uses SQLite by default, stored in the data directory, with no setup. For a larger church or a hosted deployment, use PostgreSQL:

```sh
python -m pip install "psycopg[binary]"
export DATABASE_URL=postgresql://selah:your-password@localhost:5432/selah
python server.py
```

Create the empty `selah` database first (for example `createdb selah`). Selah creates its tables on first start. Uploaded library media files still live in the data directory (`SELAH_DATA`), so keep that directory across restarts. Moving existing data from SQLite to PostgreSQL is not automatic: start PostgreSQL with a fresh database.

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

## Church Office

Open `/#office` and sign in to the [Admin Portal](#admin-portal). The Today screen offers one-tap shortcuts for the most common jobs.

- **Groups.** Choir, Youth Group, Elders, Women's Fellowship, Ministers, New Converts and Workers in Training are created on first start. Add, rename or remove groups, add people, and mark group leaders.
- **Meetings and planning.** Schedule a meeting once or on a repeating pattern (weekly, every two weeks or monthly). Each meeting has a plan or agenda, a to-do list with owners, cancel and restore, and calendar export.
- **Invitations.** Everyone in a group is invited automatically. Each member has a private personal link (`/#me/<link>`) where they can answer yes, maybe or no and add the meeting to their calendar. The office can send a ready-made invitation by WhatsApp, text message, email or copy and paste. A personal link can be replaced if it is shared by mistake.
- **Members join online.** Anyone can open **Join our church** (`/#register`), enter their name, a phone number or email, whether they are a member, visitor or new convert, and the groups they want. They can add a password. They land on **My Church** (`/#me`), and the office sees them under "New people joined online" on the Today screen until someone marks them as welcomed. Registrations and member sign-ins are limited to 20 per address every ten minutes.
- **My Church, the member app.** On `/#me`, members reply to invitations, take a break, read their groups' announcements, join or leave open groups, see their attendance, update their phone, email and birthday, and set a password. With a password they use **Member sign in** (`/#signin`) on any device. The office decides which groups members can join themselves (Elders and Ministers are closed by default).
- **Taking a break.** From their personal link, a member can block invitations to themselves for one week, two weeks, one month, three months or until a chosen date, with an optional note for leaders. During the break they are not invited, cannot be sent an invite, and their phone and email are hidden from meeting lists. The break ends by itself, or the member can end it early.
- **Attendance.** Tick who came (or press Everyone present), add the number of visitors, and keep meeting notes or minutes.
- **Members.** A simple directory with status (member, visitor, new convert), groups, birthday and private notes, plus archiving and a spreadsheet download.
- **Announcements.** Post to everyone (shown on the public `/#announcements` page and under the bell) or to one group (shown only on those members' personal pages). Announcements can be pinned and given an end date.
- **Service records.** Record each service with attendance for men, women and children, first-timers, souls saved, offering, tithes and other giving.
- **Reports.** Choose this month, last month, this quarter, this year or your own dates to see group meeting attendance, membership, service totals and giving, members who missed their group's last three meetings, and birthdays. Print the report or download it as a spreadsheet (CSV).

All church office data is stored in the same database as the rest of Selah, and every change appears in the activity log with the name of the person who made it. Personal links work like a shared secret: anyone with the link can see that member's invitations, so share them privately.
