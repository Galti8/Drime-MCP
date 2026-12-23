---
description: Read-only overview of new, changed and deleted files, pages and comments in workspace {{workspace}} since yesterday; use when the user asks what changed
---
The user names the period; otherwise since yesterday 00:00 in the user's time. Change nothing.

1. `drime_run` `workspaces.list` and find the id of workspace "{{workspace}}"; the personal space is 0.
2. `drime_run` `workspaces.activity` with the id; follow `next` until you have everything since the period. Note who did what, newest first. It does not work for the personal space.
3. `drime_run` `notes.list` with `workspaceId`; keep pages changed since the period. `drime_run` `notes.trashed` for deleted pages.
4. `drime_run` `files.list` with `workspaceId` and `recentOnly`, ordered newest first, for new and changed files; again with `deletedOnly` for deleted ones. On a changed file, `drime_run` `comments.list` with its `entryId` for new comments.
5. Group by folder or topic, newest first, by name, never id. Separate new, changed, deleted. Name who did it only where the answer says who.
6. Say honestly what these operations cannot show (for example the first pages of a long list, or work the activity does not cover). Answer in at most about 15 lines; details only when the user asks.
