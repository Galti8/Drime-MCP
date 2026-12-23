# Installing drime-mcp: instructions for AI agents

You were asked to install this MCP server for a user. Do the steps in order. Commands run in the folder of this repository.

## Rules

- **Never ask for the Drime token, never read it, never take it in the chat.** The user types it into a window of their own (step 3). If they paste it to you anyway, do not use it: ask them to delete that token in Drime and create a new one.
- Do not put the token into a configuration file, a command or an environment variable.
- When you add the server to a client, change only the entry `drime`. Keep all other servers and settings, and make a copy of the file first.
- Ask before you install Node.js or anything else outside this folder.

## Steps

1. **Check Node.js:** `node --version` has to show 22 or newer. If not, send the user to https://nodejs.org.
2. **Get and build it** in a folder that will stay where it is, because the client starts the server from there:

   ```sh
   git clone https://github.com/Galti8/Drime-MCP.git
   cd Drime-MCP
   npm ci
   npm run build
   ```

3. **The user enters the token.** Ask them to:
   1. open Drime → Settings → Developers → API access tokens and create a token only for this server, with the permissions they want agents to have (*Read Only* is a good start);
   2. double-click `scripts\setup.cmd` (Windows) or run `sh scripts/setup.sh` in their own terminal (macOS, Linux) and paste the token there. It stays invisible while they type.

   Then wait until they say that it is done.
4. **Check it:** `node dist/index.js doctor`. Every line should start with `ok`. It changes nothing in Drime.
5. **Get the configuration** for the user's client. It holds no secrets:

   | Client | Command | Where it goes |
   |---|---|---|
   | Claude Code | `node dist/index.js config claude-code` | prints a command; run it |
   | Claude Desktop | `node dist/index.js config claude-desktop` | `claude_desktop_config.json` (Settings → Developer → Edit Config) |
   | ChatGPT desktop, Codex | `node dist/index.js config chatgpt` | `~/.codex/config.toml` |
   | OpenCode | `node dist/index.js config opencode` | `opencode.json` |

   Another client: it has to start `node` with the full path of `dist/index.js`, over stdio.
6. **Restart:** the user starts a new session, or quits and opens the app again. The tools do not appear in a session that is already open.
7. **Try it** in the new session: call `drime_status`.

## When something is wrong

| What you see | What to do |
|---|---|
| `doctor` says `no token` | step 3 was not finished |
| `Drime refused the token` | the token was deleted or has ended; the user makes a new one and repeats step 3 |
| an error about certificates | a virus scanner or company network re-signs connections; use Node 22.19 or newer |
| the client does not show the tools | check that the path in its configuration is right, then quit it completely and open it again |
| a long upload ends too early | raise the time limit for tools in the client |

To update: `git pull`, `npm ci`, `npm run build`, then restart the client. To remove: `node dist/index.js logout`, delete the entry `drime` from the client, delete the folder, and delete the token in Drime.
