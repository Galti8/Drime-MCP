---
description: Page with all films of a folder: vertical versions, subtitles and boxes to tick for {{places}}
---
The user names the folder. If not, ask.

1. `drime_films` for the folder; follow `next` until you have all films.
2. Split them into main films and vertical ones (`vertical`, or a folder or name that says so) and find the vertical version of each main film by name. For films with `notMeasured` go by folder and name; never write a guessed length.
3. Find the page with the title of the folder's topic in the same workspace (`drime_run` `notes.list`). If there is one, read it and update it; if several fit, ask; if none, create it with an icon that fits.
4. The page, from the top: heading and table with number (1, 2, 3… through the whole table, also for films without a number in their name), name of the film, vertical version (✅/❌), subtitles (✅/❌); then totals in columns with one box each (INFO planned, INFO recorded, SUCCESS edited = main films in the folder, WARNING still to edit = recorded minus edited) and no table with the same numbers. Planned and recorded come from the user, otherwise from the boxes on the page; leave out what nobody knows; --- between the parts, one emoji at the start of each heading, a cover for a new page; below it a table to tick, made with `drime_table_write`: the film and one checkbox column for each of: {{places}}.
5. When a table to tick for the same purpose is there already, also under another title or with other columns, use it instead of a second one. Has it several places in one column: propose to the user to add one checkbox column for each (`columns`), carry the ticks over, and delete the old column only after a yes. Otherwise only add the missing films (`add` with `onlyMissing`). Never change ticks; people set them.
6. Leave everything else on the page as it is. Read page and table back and compare the number of rows with the number of films. After building or changing the layout look at it with `drime_page_look` and repair what looks wrong. Tell the user what is new and what is missing.
