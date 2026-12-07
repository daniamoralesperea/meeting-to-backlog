# Meeting to Backlog

Turn a stakeholder meeting transcript into backlog-ready user stories. Claude drafts the requirements, stories, open questions and contradictions. A person reviews every story before anything reaches Jira or Azure DevOps.

![Review screen: story editor next to the transcript evidence](docs/screenshots/review-screen.png)

**[Live demo](https://meeting-to-backlog.vercel.app/):** three fictional meetings that Claude already drafted. Review, edit, approve and export the stories in your browser. The demo makes no Claude calls and sends nothing anywhere. To run it on your own transcripts, follow the [quick start](#quick-start).

## What it does

1. **Load a transcript.** Paste text, upload a `.vtt`, `.docx` or `.txt` file (Teams, Zoom, Google Meet), or pick a Google Meet transcript from Google Drive.
2. **Draft with Claude, in two passes.**
   - Pass 1 drafts functional and non-functional requirements and user stories ("As a… I want… so that…") with Given/When/Then acceptance criteria, a suggested MoSCoW priority and INVEST flags.
   - Pass 2 reviews that draft against the transcript. It logs open questions, contradictions between stakeholders and unverified assumptions, and marks which stories each one blocks.
3. **Check the evidence.** Every item cites transcript segments and a verbatim quote. The app checks each quote against the transcript and flags any that it cannot find.
4. **Review.** Edit, approve or discard each story next to the transcript turns it came from. Disputed values stay open as `[TBD]` instead of Claude picking a side.
5. **Send.** Create approved stories in Jira or Azure DevOps after a preview of the exact request, or export CSV (Jira and Azure DevOps import formats) and Markdown.
6. **Measure.** The metrics page tracks time from transcript to backlog, stories per meeting and the share of stories approved without edits.

## Quick start

Requirements: Node.js 22 or later.

```bash
npm install
```

```bash
cp .env.example .env.local
```

Add Claude API credentials, either way:

- Sign in once with `ant auth login` (a Claude Console account) and leave `ANTHROPIC_API_KEY` empty.
- Or create an API key in the [Claude Console](https://platform.claude.com/settings/keys) and set `ANTHROPIC_API_KEY` in `.env.local`.

```bash
npm run dev
```

Open http://localhost:3000 and load one of the three fictional sample meetings.

## Configuration

All settings live in `.env.local`, which git ignores. See `.env.example` for every variable.

| Variable | Default | Notes |
| --- | --- | --- |
| `CLAUDE_MODEL` | `claude-opus-5-5` | `claude-sonnet-5-5` costs about half. |
| `CLAUDE_EFFORT` | `high` | `low`, `medium`, `high`, `xhigh` or `max`. |

### Jira Cloud

1. Create an API token at https://id.atlassian.com/manage-profile/security/api-tokens.
2. Set `JIRA_BASE_URL` (for example `https://your-site.atlassian.net`), `JIRA_EMAIL`, `JIRA_API_TOKEN` and `JIRA_PROJECT_KEY`.
3. `JIRA_ISSUE_TYPE` defaults to `Story`.
4. Set `JIRA_SET_PRIORITY=true` only if the Priority field is on the project's create screen. Team-managed projects often hide it. The MoSCoW priority is always added as a label (`moscow-must`, `moscow-should`…).

Each issue gets the story, acceptance criteria, priority rationale, the source quote and the label `meeting-to-backlog`.

### Azure DevOps

1. Create a personal access token with the **Work Items (Read & write)** scope.
2. Set `AZURE_DEVOPS_ORG`, `AZURE_DEVOPS_PROJECT` and `AZURE_DEVOPS_PAT`.
3. Set `AZURE_DEVOPS_WORK_ITEM_TYPE` to match the process: `User Story` (Agile, the default), `Product Backlog Item` (Scrum) or `Issue` (Basic).

Acceptance criteria go in the Acceptance Criteria field for User Story and Product Backlog Item, and in the description for other types.

### Google Drive import

Google Meet saves transcripts as Google Docs in Drive. The import uses the Google Picker with the `drive.file` scope, so the app can open only the files you pick.

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project and enable the **Google Drive API** and the **Google Picker API**.
2. Configure the OAuth consent screen (External, Testing) and add your Google account as a test user.
3. Create an **OAuth client ID** of type Web application, with `http://localhost:3000` as an authorized JavaScript origin. Copy it to `NEXT_PUBLIC_GOOGLE_CLIENT_ID`.
4. Create an **API key**, restrict it to the Google Picker API, and copy it to `NEXT_PUBLIC_GOOGLE_API_KEY`.
5. Copy the project number to `NEXT_PUBLIC_GOOGLE_APP_ID`.
6. Restart `npm run dev`.

These three values are public by design (they ship to the browser). They grant no access on their own: every import asks you to sign in and pick a file.

## Privacy

- **Real transcripts stay local.** Sessions are saved as JSON files in `data/sessions/`, and `data/` is ignored by git. Keep raw transcript files in `private/`, which is also ignored.
- **Secrets stay in `.env.local`,** which is ignored by git.
- **The metrics log has no content.** `data/metrics.jsonl` stores counts and timings only: no transcript text, names or story text. It stays after you delete a session.
- **Samples never count.** The bundled transcripts in `samples/` are fictional. Sessions created from them are flagged and kept out of the real metrics.
- **Transcript text goes to the Claude API** for drafting, and approved stories go to the Jira or Azure DevOps project you configure. Nothing else leaves your machine.

## How the extraction works

The prompts are in [`src/lib/extraction/prompt.ts`](src/lib/extraction/prompt.ts) and the schemas in [`src/lib/extraction/schema.ts`](src/lib/extraction/schema.ts).

- **Structured outputs.** Both passes use the Claude API's structured outputs with a Zod schema, so the response is always valid JSON in the expected shape.
- **Two passes.** One combined schema was too large for structured outputs, and the split also matches how an analyst works: draft first, then review the draft for gaps.
- **Traceability.** The transcript is numbered by segment (`S001`, `S002`…). Every item cites segment ids and a short verbatim quote. [`verify.ts`](src/lib/extraction/verify.ts) checks each quote: `verified` (found word for word), `close` (light paraphrase) or `not_found`.
- **Disagreements stay open.** When stakeholders disagree, pass 1 writes the criterion with the value as `[TBD]`. Pass 2 receives the list of open values, logs each one as a contradiction or open question, and links it to the blocked stories. The review screen warns about any `[TBD]` left without a linked question.

![Questions and risks tab: a contradiction quoted from both sides, with the transcript in context](docs/screenshots/contradictions.png)

- **Prompt injection.** The prompts treat the transcript as data and ignore instructions inside it.
- **Streaming.** Both calls stream, and the UI shows live counts as items arrive.

On the three fictional samples (about 700 to 1,000 words each), a full run took 2 to 2.6 minutes and cost about $0.33 to $0.42 with Opus 5.5 at high effort.

## Demo mode

The public demo is the same app with `NEXT_PUBLIC_DEMO_MODE=true`:

- It serves the three fictional sample meetings, already drafted, from [`src/demo/sessions/`](src/demo/sessions).
- It never calls Claude. Creating meetings, drafting, saving and sending are switched off in the API.
- Review decisions and edits stay in the visitor's browser (`localStorage`). **Reset** clears them.
- Exports are built in the browser. The send dialog shows the exact Jira or Azure DevOps request but cannot send it.

Demo mode is on by default for Vercel builds, because Vercel's disk is read-only and a public deploy would spend your API credit. To deploy it, import the repository at [vercel.com/new](https://vercel.com/new). No environment variables are needed.

To try demo mode locally:

```bash
NEXT_PUBLIC_DEMO_MODE=true npm run build && npx next start
```

To refresh the demo data after you change the prompts, draft the three samples in the normal app, then run `node scripts/make-demo-data.mjs demo-pm-workflows=<session-id> demo-rfi-workshop=<session-id> demo-billing-followup=<session-id>`. The script only accepts sample sessions and resets every story to pending.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the app on http://localhost:3000 |
| `npm run dev:demo` | Start the app in demo mode (fictional meetings only, no Claude calls) |
| `npm test` | Run the unit tests (parsing, quote checks, formatting, metrics) |
| `npm run lint` | Lint |
| `npm run build` | Production build |
| `npm run samples` | Rebuild `samples/google-meet-pm-workflows.docx` from its text source |

## Project structure

```
src/
  app/                 Pages and API routes (Next.js App Router)
  components/          Upload form, extraction progress, review screen
  lib/
    transcript/        Format detection and parsing (Meet, Teams, VTT, Zoom, plain text)
    extraction/        Prompts, schemas, Claude calls, quote verification, review prep
    integrations/      Jira and Azure DevOps clients
    export/            CSV and Markdown builders
    metrics/           Usage log and summary
    session/           Local JSON session store
  demo/                Pre-drafted fictional sessions for the public demo
samples/               Fictional transcripts for demos and tests
private/               Your real transcripts (ignored by git)
data/                  Sessions and metrics (ignored by git)
tests/                 Vitest unit tests
```

## Limitations

- Single user, local only. There is no login or shared database.
- Google Meet timestamps are approximate: Meet only stamps the transcript every few minutes.
- A very long meeting can produce more output than fits in one response. The app says so when it happens; split the transcript and run each part.
- The draft is a starting point for refinement. The review step is part of the design, not optional.

## License

[MIT](LICENSE)
