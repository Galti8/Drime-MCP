# Drime workflow

A Drime workflow is a list of stages that has to follow after certain work in Drime. The server watches the work done through it. When something fits, the answer of that tool has `workflows` with the open stage, and `next` says what to do.

## Life of a run

1. **Start.** Work fits the conditions, or the user asks for it (`start`).
2. **Stage by stage.** Do the open stage, then `{"action": "done", "name": "...", "stage": 1, "note": "what came out"}`. The answer has the next stage. The notes stay in the list, so later stages and later sessions know what was found.
3. **Waiting for the user.** A stage that needs a decision stays open: ask, end the turn, tick it after the answer.
4. **End.** The last tick closes the run. `stop` drops it when the user does not want it.

More work that fits while a run is open is added to that run; it does not start a second one. So a workflow does not start itself again with its own changes. A run left alone for 12 hours begins at stage 1 at the next fitting work and still knows what it was about.

## Conditions (`when`)

| Field | Meaning |
|---|---|
| `actions` | What starts it: `upload`, `move`, `copy` (new files), `folder` (new folder), `rename`, `delete`, `subtitles`, `page`, `table` |
| `workspace` | Name of the workspace the work ends up in. Without it: every workspace |
| `folder` | Path; folders below it count too. Needs `workspace`; not for `page` and `table` |
| `files` | Only when such files are among them: `video`, `audio`, `image`, `pdf`, `text`. Folders are looked through |

Without `when` a workflow starts only by hand. All given conditions have to fit.

Not noticed: what people do in the Drime app or website, what other programs do, and single operations through `drime_run` other than moving files and copying them into a named folder.

## How to make one

1. Look at the templates in this answer. When one fits, ask the user only for its blanks and save it: `{"action": "save", "name": "...", "template": "...", "fill": {"workspace": "Team"}}`. `description`, `when` and `stages` given together with a template replace its own.
2. Otherwise write `description`, `when` and `stages`. A small example:

```json
{
  "action": "save",
  "name": "new invoices",
  "description": "Checks the names of new invoices",
  "when": { "actions": ["upload", "move", "copy"], "workspace": "Team", "folder": "/Invoices", "files": ["pdf"] },
  "stages": [
    { "title": "Check the names", "steps": "Names have to look like 2027-01-31 Company.pdf. Note which ones do not. If all are right, note that and skip stage 2." },
    { "title": "Propose new names", "steps": "Show the user the old and the new names and ask. After a yes rename them with drime_move and newName." }
  ]
}
```

3. The user sees the whole text and agrees before it is saved.

## What good stages look like

- One result each, two to five stages. Looking, proposing and writing are separate stages.
- Written for an agent who knows nothing of this conversation, in the language of the user, with the tools named.
- Say when a stage can be skipped ("if there is none, note that"), and what to put into the note.
- Say clearly where to stop and wait for the user. Changes that the user did not ask for are proposed first.
- A stage can use a skill: "do it as in the Drime Skill ...".
- The last stage reads the result back.

## Where it is kept

One Markdown file per workflow in `workflows` in the settings folder (`drime_status` shows it): the conditions on top, each stage under a `## ` heading (so no other line may begin with `## `). Only the lines from the table above and `description` are kept on top when it is saved again. The user may edit, copy or share it by hand.
