# Drime Skills

A Drime Skill is the user's own way of doing a job that comes back. The user says its name or asks for the job; the agent reads it with `drime_skill` `get` and follows it.

Use a skill when the user starts the job. Use a Drime workflow when the job has to follow by itself after work in Drime.

## How to make one

1. Look at the templates in this answer. When one fits, ask the user only for its blanks and save it: `{"action": "save", "name": "...", "template": "...", "fill": {"folder": "/Courses"}}`. `description` and `steps` given together with a template replace its own.
2. Otherwise write `description` (one line: what it does and when to use it) and `steps`.
3. The user sees the whole text and agrees before it is saved.

## What good steps look like

- Written for an agent who knows nothing of this conversation, in the language of the user.
- Folders by path and workspaces by name, never by id.
- Each step names the tool: `drime_films`, `drime_page_write`, `drime_move`.
- What differs each time stays open: "the folder the user names".
- How the result has to look: columns, headings, order.
- What must not be touched, when to ask the user, and how to check the result.
- Only what the user wants. No passwords, tokens or data of other people.

## Where it is kept

One Markdown file per skill in `skills` in the settings folder (`drime_status` shows it). The user may edit, copy or share it by hand.
