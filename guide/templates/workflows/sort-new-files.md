---
description: New files in {{folder}} are sorted by a rule, after a yes
workspace: {{workspace}}
folder: {{folder}}
actions: upload, move, copy
---
## Decide where they belong
Rule: {{rule}}
Look at the new files ("about") and work out the right folder of each. Change nothing. Note file and folder. If all are in the right place, note that.

## Ask the user
Show which file goes where, and those the rule does not cover. End your turn, and tick this stage only after the user has answered. If nothing has to be moved, tick it at once.

## Move them
After a yes: `drime_mkdir` for missing folders, then `drime_move`. List the folders again and note what was moved. After a no: change nothing.
