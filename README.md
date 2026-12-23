# Drime MCP

**Let Claude, ChatGPT and OpenCode work in your [Drime](https://drime.cloud) cloud storage.** Say what you need; the agent finds, sends, sorts and shares files, writes pages, fills tables and links subtitles to films.

[![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue)](LICENSE) ![Node 22+](https://img.shields.io/badge/node-22%2B-brightgreen) [![MCP](https://img.shields.io/badge/MCP-server-orange)](https://modelcontextprotocol.io)

[Install](#install) · [Let an agent install it](#let-an-agent-install-it) · [Tools](#tools) · [Safety](#safety)

> Unofficial. Not made or supported by Drime.

> [!NOTE]
> **This is the first version, so it may still have mistakes.** If something does not work, is unclear or is missing, please [open an issue](https://github.com/Galti8/Drime-MCP/issues): every report helps the project grow. Say what you asked for, what happened, and which client and system you use. Leave out tokens and private file names.

![A Drime page made by an agent: a table of films, a table to tick off and coloured boxes with numbers](docs/images/page.jpg)

*An example page, as the agent itself sees it with `drime_page_look`.*

## Why this one

- **It checks its work.** After a change it reads the data back from Drime and tells the agent whether it really happened. Where Drime gives no way to check, it says so.
- **It asks before it destroys.** Deleting means the trash. Deleting for good needs your yes.
- **It never replaces a file silently.** When a name is taken, it stops and asks.
- **Your token stays out of the chat.** It is kept in the credential store of your system, not in a configuration file.
- **It learns your ways.** Explain a job once, save it as a skill, then call it by its name.

## What to say

- "Send report.pdf to /Projects/2026 and give me a link that works for 7 days."
- "Download the folder Photos." It goes to your system Downloads folder as a ZIP.
- "From now on save downloads in D:\Work." or "…just this once."
- "Make a page with a table of all films in this folder and boxes to tick off."
- "Link the subtitles to the films and tell me which ones have mistakes."
- "Restore contract.docx from the trash."
- "What takes the most space?" · "What did you change in Drime yesterday?"

When a file is not in your default workspace, the agent asks before it looks in the others.

## Install

You need [Node.js](https://nodejs.org) 22 or newer and [Git](https://git-scm.com). The package is not on npm yet, so use a copy of this repository.

### Let an agent install it

Paste this to Claude Code, Codex or another agent that can run commands:

> Install the MCP server from https://github.com/Galti8/Drime-MCP. Follow its llms-install.md exactly. I will enter the token myself.

### By hand

1. Get the code, into a folder that will stay where it is:

   ```sh
   git clone https://github.com/Galti8/Drime-MCP.git
   ```

2. In Drime open **Settings → Developers → API access tokens** and create a token only for this server. Give it the permissions you want agents to have; *Read Only* is a good start.
3. Enter the token. This also builds the server the first time. What you type stays invisible.
   - Windows: double-click `scripts\setup.cmd`
   - macOS, Linux: `sh scripts/setup.sh`

   Never paste the token into a chat with an agent.
4. The setup prints ready configurations. You can print yours again in the folder `Drime-MCP`:

   | Client | Command | Where it goes |
   |---|---|---|
   | Claude Code | `node dist/index.js config claude-code` | run the printed command in a terminal |
   | Claude Desktop | `node dist/index.js config claude-desktop` | `claude_desktop_config.json` (Settings → Developer → Edit Config) |
   | ChatGPT desktop, Codex | `node dist/index.js config chatgpt` | `~/.codex/config.toml` |
   | OpenCode | `node dist/index.js config opencode` | `opencode.json` |

5. Start a new session (in a desktop app: quit and open it) and ask: *"Check the Drime status."*

To update: `git pull`, `npm ci`, `npm run build`, and start the client again.

Tried on Windows with Claude Code, OpenCode 1.18 (connection only) and Command Code (which does not start servers whose path has a space in it). Not tried yet: Claude Desktop, ChatGPT, macOS and Linux; [tell us](https://github.com/Galti8/Drime-MCP/issues) how it went. ChatGPT in a web browser cannot use it, because it reaches only servers on the internet.

## Tools

| Tool | What it does |
|---|---|
| `drime_status` | connection, account, workspaces, free space, preferences |
| `drime_list`, `drime_search`, `drime_info` | look around |
| `drime_mkdir`, `drime_upload`, `drime_download` | folders and files both ways, whole folders too |
| `drime_move`, `drime_copy` | also rename, also between workspaces |
| `drime_delete`, `drime_trash` | trash, restore, delete for good |
| `drime_link` | public links with password, end date, download switch |
| `drime_page_read`, `drime_page_write`, `drime_page_copy` | pages with their layout as Markdown: boxes, columns, tables, colours, icon, cover; undo; copying between workspaces. The state before the last change of each page is kept on your computer in `state/pages` |
| `drime_page_look` | a picture of a page, so that the agent sees its layout too; `preview` in `drime_page_write` shows a new layout before it is saved. Drawn on your computer by Chrome, Edge or Chromium, hidden, without network and without your login. Close to the Drime app (light theme), not identical |
| `drime_films`, `drime_subtitles` | films of a folder with dates, length, what is said in them (from subtitles; from Drime's own transcripts only after your yes) and mistakes in their subtitles; links .srt/.vtt files to the right films |
| `drime_table_read`, `drime_table_write` | tables (databases) on pages: read, tick, fill, add rows (also only the missing ones), add columns, create. `undo` takes back the last write, and refuses when somebody changed the same cells since |
| `drime_comments` | comments on pages: read as threads with replies, add, reply, resolve, reopen; every write is checked by reading back |
| `drime_skill` | **Drime Skills**, your own ways of doing jobs: explain once, let the agent save it, then call it by its name |
| `drime_workflow` | **Drime workflow**: stages that start by themselves after certain work, for example "after new films in workspace X, check their summary". See below |
| `drime_prefs`, `drime_history` | your settings; what this server changed in the last 30 days |
| `drime_find`, `drime_describe`, `drime_run` | everything else: sharing with people, tags, comments, versions, notes, workspaces, conversion, tracking |

### Drime Skills and Drime workflow

Both are plain Markdown files in your settings folder (`drime_status` shows it), in `skills` and `workflows`. They are saved only after your yes, and you can edit or share them by hand.

- A **skill** is a job you ask for by its name. A **workflow** has conditions (workspace, folder, kind of work, kind of files) and stages. When work done through this server fits, the answer reminds the agent of the first stage; each stage it ticks off gives the next one. An unfinished workflow waits for the next session.
- Only work done through this server is noticed, not what people do in the Drime app.
- You do not have to write anything: say what should happen and when. The server has a guide and templates for the agent, also readable here: [skills](guide/skills.md), [workflows](guide/workflows.md), [templates](guide/templates).

Some operations use addresses that Drime does not document. Each was tried on a real account, but Drime may change them without notice.

## Safety

What protects you:

- Token files, SSH keys, browser profiles and similar places can never be uploaded, whatever the agent is told.
- Text from files is marked as data, so that instructions hidden in a file are not taken for yours. This lowers the risk; it does not remove it.
- **Writing only where you allow it.** Say *"let the agents write only in the workspace Company"* (`writeWorkspaces`): changes anywhere else are refused before anything is sent, reading still works. Only you can widen it. Files that other people shared with you count as your personal space.
- Downloads cannot create files that agents or editors obey, such as `CLAUDE.md`, `.mcp.json` or anything in `.claude`, `.vscode`, `.github`.
- Passwords and tokens are removed from answers and from the history.

What does not:

- On Windows and Linux another program running as you can read the credential store. Use a separate token with few permissions, and delete it in Drime if in doubt.
- `DRIME_API_TOKEN` works, but every program can read it. It is meant for automation only.

In your client, do not allow these tools permanently, so that you see each call: `drime_upload`, `drime_download`, `drime_delete`, `drime_trash`, `drime_link`,
`drime_run`, `drime_prefs`, `drime_skill`, `drime_workflow`. Pages and tables have an `undo` for the last change only: keep `drime_page_write`, `drime_table_write` and `drime_comments` on asking too when others work there.

To keep Claude Code away from this server's own files, add to `~/.claude/settings.json` (Windows paths; on macOS `~/Library/Application Support/drime-mcp`, on Linux both `~/.config/drime-mcp` and `~/.local/state/drime-mcp`):

```json
{ "permissions": { "deny": ["Read(~/.drime-mcp/**)", "Edit(~/.drime-mcp/**)"] } }
```

## Limits

- One folder upload takes at most 5000 files and folders. It always makes a new folder and never mixes with an existing one.
- Copies of folders are checked in the first 50 subfolders; the answer says when that was not everything.
- Pages: what Markdown cannot express (databases, mentions, embedded files) is shown as `[[keep n]]` and stays as it is. Pictures and files inside a page cannot be uploaded from disk.
- Drime Vault and the members of a workspace are not supported.
- Two sessions that upload a file of the same name to the same folder in the same moment can still replace each other: Drime has no lock.

## Commands

`node dist/index.js` with `status`, `prefs`, `history`, `doctor` (checks this computer and the connection to Drime, changes nothing there), `logout` (removes the token). Problems usually start to clear up with `doctor`.

## Development

`npm ci`, `npm run build`, `npm test`. The tests use a fake Drime. Scripts named `scripts/test-live*.mjs` write to a real account in a folder of their own and delete it afterwards;
`scripts/eval-agents.mjs` lets a real agent do everyday tasks on the fake one. Notes and decisions (in Polish) are in [docs/](docs/README.md).

MIT licence.
