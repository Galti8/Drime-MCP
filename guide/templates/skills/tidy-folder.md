---
description: Sorts the files of {{folder}} into folders by a rule and asks before moving
---
1. `drime_list` for {{folder}} in workspace "{{workspace}}"; follow the pages until you have all of it.
2. Rule: {{rule}}
3. Show the user which file goes where, and which files the rule does not cover. Ask, and end your turn.
4. After a yes: `drime_mkdir` for missing folders, then `drime_move`. Never delete anything.
5. List the folders again and tell the user what was moved.
