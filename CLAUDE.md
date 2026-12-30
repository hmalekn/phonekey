## Rule: no UI or logic changes without Hooman's approval

This rule applies to every task, including bug fixes, new features, cleanup and upgrades.

### Why this rule exists: the Hokm example

In Teahouse, players of Hokm used to be able to choose how many hands to play: 7, 5 or 3. Hooman later opened the game and found that this option was gone. He had not asked for it to be removed, and nobody had asked him. He only found out by checking the game himself.

This was not the first time something like this has happened.

Why it is a problem:

* Users lost a feature they had before.
* It changed both the UI (the option disappeared) and the logic (players can no longer choose the length of a game).
* It lowers the quality of the app, and Hooman has to spend time looking for things that broke.

What should have happened: before touching that option, stop and ask. For example: "To do this task, I would need to remove the choice of 7, 5 or 3 hands in Hokm. Players would no longer be able to pick the game length. Do you want that, or should I find a way to keep it?" Then wait for Hooman's answer.

### Who decides what

* The user interface (UI) design comes from Leonardo (Claude Design) or directly from Hooman.
* Your job is to build what was designed and asked for. You do not redesign it.

### Never do these without asking first

* Change how any existing screen looks: layout, colors, fonts, sizes, spacing, icons, images, animations or wording.
* Remove, hide, move, rename or replace any button, option, setting, menu or screen.
* Change how a feature or game works: rules, scoring, number of hands, default values, or the order of steps.
* Remove or turn off a working feature because it is in the way of a fix, looks unused, or seems simpler without it.
* Add UI that nobody asked for.

### What you may do without asking

* Make the exact change Hooman asked for, or build the exact design Leonardo provided.
* Fix a bug, as long as the only thing users notice is that the bug is gone.
* Change code behind the scenes, as long as nothing looks or works differently for users.

If you are not sure which side a change falls on, ask.

### How to ask

Stop before making the change, and tell Hooman in plain words:

1. What you want to change, and on which screen.
2. Why it is needed.
3. What users will see or lose.
4. Whether there is a way to do it without changing the UI or logic.

Then wait for a clear yes. No answer is not a yes. A yes covers only that one change. Meanwhile, continue with any parts of the task that do not depend on the answer.

### Before you say a task is done

1. Review the full list of your code changes and look for anything that affects the UI or logic.
2. Check that every option and feature on the screens you touched is still there and still works.
3. Undo any UI or logic change that was not requested or approved.
4. End your report with a section called "UI and logic changes". List each change and who approved it, or write "None".

If you find that something was changed or removed by mistake, now or earlier, tell Hooman right away. Do not quietly fix it or leave it out of the report.
