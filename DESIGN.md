# Design

## Layout

- The window has two views, Changes and History, with tabs in the toolbar.
- A repository sidebar on the left holds branches, remotes, tags and stashes, and stays visible in both views.
- A new feature becomes a view or a group in the repository sidebar. Don't add a permanent pane for it.
- The diff gets all the width left over. In Changes that means a 230 px repository sidebar, a 320 px file pane, and the diff filling the rest.
- The lines between panes can be dragged, and the sizes are saved app-wide. The repository sidebar goes from 180 to 400 px, and the file or commit list from 240 to 560 px, one width shared by every view. The diff keeps at least 360 px. With commit details under the log, the log and the details each keep at least 150 px. The line looks the same as a plain border, with an 8 px grab area (20 px on touch) and no hover color.
- The window opens at 1360×840, and its minimum size is 960×600.
- The top of the window has two rows. The title bar holds the logo, the menu names, the notifications and settings icons, and the system's own window buttons. On macOS it has the logo and the app name in place of the menu names. The toolbar under it holds the repository and branch buttons, the Changes and History tabs, Undo and Redo, and Fetch, Pull and Push.
- Fetch, Pull and Push sit side by side as one joined group. Pull and Push show how many commits there are to pull or push in a small gray pill after the name, and no pill when there are none.
- Icons are Lucide icons, 16 px and the same color as the text next to them. Fetch, Pull, Push, the Changes and History tabs, Compare…, Reflog, the sidebar headings and the right-click menu items show an icon before their name. The lines listed under Add to .gitignore have no icon. Nothing to commit shows a 32 px check above its title.
- Labels beside an icon or checkbox are centered on that icon or checkbox by the height of their capital letters, and a label alone on a button is centered on the button the same way.

## Menus and shortcuts

- The menus are File, Edit, View, Repository, Branch and Window. On macOS a GitLantern menu comes first and holds Settings.
- File has New window (Ctrl+Shift+N), Switch repository… (Ctrl+O), Close repository (Ctrl+W) and Settings… (Ctrl+,). Edit has Undo (Ctrl+Z) and Redo (Ctrl+Y or Ctrl+Shift+Z, and Cmd+Shift+Z on macOS). View has Search commands… (Ctrl+Shift+P), Changes (Ctrl+1), History (Ctrl+2) and Reflog (Ctrl+3). Repository has Fetch (Ctrl+Shift+F), Pull (Ctrl+Shift+L), Push (Ctrl+P), Stash changes… (Ctrl+Shift+S) and Open folder (Ctrl+Shift+O). Branch has Switch branch… (Ctrl+B), New branch… (Ctrl+Shift+B) and New tag… (Ctrl+Shift+T). macOS uses Cmd where Windows and Linux use Ctrl.
- On Windows and Linux the menu names sit in the title bar, drawn in the app's own style, and the system's menu bar is hidden. Alt or F10 moves focus to the menu names, the arrow keys move between them and through a menu, and Escape puts focus back where it was. macOS keeps its own menu bar.
- Close window uses Alt+F4 on Windows and Linux and Cmd+Shift+W on macOS, because Ctrl+W closes the repository.
- A menu item acts on the focused window and does what the button for the same action does. It is greyed out while the action can't run there, such as Push in a repository with no remote, anything that needs a repository on the welcome screen, and every Repository, Branch and View command while a dialog is open.
- Hovering over a button that a menu item also runs, such as Fetch, the Changes tab or the branch button, shows the item's name and shortcut. When the command card is on, the card shows only the shortcut, beside the git command.
- Search commands… opens a search box that drops from the top of the window. It lists the menu bar items, except Search commands and Services, each with its menu's name and shortcut, and typing keeps the items whose names loosely match. Items that can't run right now are greyed out, as in the menus. Enter or a click runs the highlighted item, and Escape closes the search.
- Commit has no menu item. It stays on Ctrl+Enter in the commit form.

## Commands

- A setting adds a one-line strip along the bottom that shows the command for whatever you hover over and opens into the command history, which has no other way in.
- A setting adds a card at the button with the command and what it does.
- When what you'd type differs from what ran, show both lines.
- A click runs its command right away. Only actions that can lose work, or that will need a force push, ask first.
- Soft reset last commit in the History menu asks first only when a remote already has the commit. Reset branch to here… asks first, and shows the files a hard reset would lose. Cherry-pick and Revert in the History menu run right away. A cherry-pick or revert that stops partway asks what to do next, with Abort cherry-pick or Abort revert.
- Push on a branch that has diverged from its remote branch asks first. When every commit only the remote has was replaced here, as after an amend, it asks to confirm a force push that names the commits being replaced. Otherwise it offers to rebase or merge and then push, with overwriting the remote as a quieter choice that asks again.
- In a repository with two or more remotes, Push has an arrow beside it, and right-clicking Push opens the same menu. The menu, headed "Push once to", lists the remotes in the order git lists them. Choosing a remote pushes the branch there once, changes no setting, and the branch keeps its upstream. A branch with no upstream asks to publish to the chosen remote, as Push does. Below the remotes, "Change where <branch> pushes" opens the list of remotes again with a check mark on the one a plain push goes to, as the branch's right-click menu does under Push to, and choosing another remote sets it for that branch. The last item, Where this branch syncs, opens what Fetch, Pull and Push use. With one remote there is no arrow and right-clicking Push does nothing.
- With two or more remotes, Fetch and Pull get an arrow too, and right-clicking either opens its menu. Fetch's menu, headed "Fetch from", lists All remotes, which is what Fetch does, and then each remote. Pull's menu, headed "Pull once from", lists the remotes. Choosing one other than the upstream's remote brings in that remote's branch of the same name, and the upstream stays as it was. That pull skips the dialog about diverged branches, and when the pull setting is Fast-forward, and ask when both sides have changes, it only fast-forwards. Each menu ends with Where this branch syncs.
- Push and Pull name a remote only when they use different remotes, as in "Pull from fork" and "Push to origin". Otherwise they say plain Pull and Push. A name longer than 11 characters is cut with an ellipsis. With two or more remotes, hovering over Push also shows where it goes, as in "Push main to origin", when the command card is off.

## Undo

- Undo and Redo are icon buttons in the toolbar, before Fetch, Pull and Push. Hovering over one names the action, such as Undo commit “Fix login”, with its shortcut.
- In a text field, Undo and Redo and their shortcuts act on the typing. Everywhere else they act on the repository.
- Undo takes back actions that change only this computer's copy of the repository: committing and amending, staging and unstaging, restoring files, lines or hunks, adding to .gitignore, switching, creating, renaming and deleting branches, changing the remote a branch pulls from or pushes to and the remote all branches push to, merging, squashing, rebasing, cherry-picking, reverting, resetting, pulling, stashing and dropping stashes, and creating and deleting tags.
- Pushing, fetching, anything else that reaches a remote, cloning, resolving conflicts and changes to remotes or the git identity can't be undone. Undoing a pull keeps the remote branches it fetched.
- Undo goes back through the last 100 actions, and the list is kept until the repository closes. A new action empties Redo.
- Undo and Redo refuse, change nothing and say why when what the action changed was changed afterward, when an untracked file is in the way, or when commits already on the remote branch would be lost. A refusal empties both lists.
- Undo never takes commits off a branch if they reached its remote branch after the action, because putting them back would need a force push.
- While a merge, rebase, cherry-pick or revert is stopped, Undo and Redo are off.
- When Undo or Redo moves HEAD with `symbolic-ref` or `update-ref`, the reflog message is like `undo: moving from fix to main` or `redo: moving from main to fix`.
- After Undo or Redo, a short message says what happened, such as Commit “Fix login” undone. Undoing a commit puts its message back in an empty commit form, and Redo clears the form again if the message is unchanged.

## Changes

- Files appear in two lists, Unstaged and Staged, by default. A half-staged file is in both.
- A setting swaps them for one list with checkboxes. There, a half-staged file shows a dash and Part, and clicking the dash stages the rest. A fully staged file shows its staged changes, and any other file its unstaged ones. The commit button says how many files go in.
- Each hunk header has buttons at its right end that stage, unstage, stash or restore the hunk. They show while the hunk is hovered or picked, or a button has focus. An unstaged diff has Stage hunk, Stash hunk and Restore hunk…, a staged diff has Unstage hunk and Stash hunk, and an unstaged new file has only Stage hunk. Binary and conflicted files have none, in either file list layout. A repository with no commits has no Stash hunk.
- In Unified and Split, dragging over line numbers, or shift-clicking one to extend from the last pick, picks changed lines in one hunk. Their numbers turn gold, and the hunk's buttons act on just those lines, such as Stage 2 lines. Words picks only whole hunks.
- Stash hunk, or Stash 2 lines, moves the change into a new stash at once, with the message git would write. The command history shows `git stash push --patch -- <path>` as what you'd type, and the commands that ran. When other changes keep git from moving the lines, no stash is made and the banner says so.
- With the diff focused, Up and Down pick the next or previous hunk, Shift+Up and Shift+Down move the end of a line pick one changed line at a time, and Space stages or unstages what is picked.
- The Restore buttons ask first, naming the file and the hunk or number of lines.
- Ctrl-click (Cmd-click on macOS) picks or unpicks a file in one list, Shift-click picks every file up to the clicked one, and Shift+Up or Shift+Down grows or shrinks the pick from the keyboard. The diff always shows a picked file. The menu of several picked files has Stage, Unstage and Restore…, as they apply, each naming how many files it acts on, and Copy relative paths. Show history, Blame, Open and Show in folder are greyed out. In the checkbox layout, picking a file doesn't tick it. The buttons that show on a row act on that file alone.
- The commit form is docked under the file lists.
- The summary is everything before the first blank line, as git reads it, so it can span lines. Enter in the summary moves to the description, and Shift+Enter starts a new summary line. Pasting text with a blank line into the summary puts what follows that line at the start of the description. The summary grows to 3 lines and the description from 3 to 10 lines before they scroll.
- When the repository sets `commit.template`, Insert template shows beside the Description label. It fills the summary and description from the template, leaving out `#` comment lines as git does, and asks first when the form has text the template would change. It's hidden while a merge, rebase, cherry-pick or revert is stopped.
- The summary's length shows beside its label, counting its lines joined by spaces as `git log` shows them. A setting adds a limit of 50 or 72 characters, where many tools cut a summary short. The count then reads like 58 / 50, turns the warning colour past the limit, and explains the limit on hover or focus. Commit stays available.
- Amend last commit is a checkbox in the form. Ticking it fills the form with that commit's message, and unticking it puts back what was typed. The commit can then be amended with nothing staged. When that commit is already on a remote, a warning says amending will mean a force push, without asking to confirm.
- Every other `git commit` flag the form can use is in the Option menu next to Amend, searchable by name or flag, with the common ones first. An added option shows in the form as a field or a removable pill, so nothing is on without being visible. Flags that write the message or pick files are refused with what to do instead.
- Author and Co-author suggest up to 50 people from the last 5000 commits that aren't merges, leaving you out. People who appear on many recent commits come first, and a commit counts half as much every 90 days. Someone you were author or co-author with in the last few weeks ranks far above people who only commit often: a commit you share starts at 30 times an ordinary one, and the extra weight halves every two weeks. A bot counts only its newest commit.
- Co-author can be added more than once.
- Date sets the author date. Committer date is a separate option. Under each, the form shows the date git understood.
- After each commit, except a dry run, the form clears everything, including Amend and the options.
- The line under the commit button can ask for a file or a summary, as in "Write a summary to commit.", and otherwise says whose name the commit will have.
- The summary and description are saved for each repository as you type, and come back when the repository opens again, even after the app closes. Options and Amend aren't saved. While Amend is ticked, the saved text stays what was typed before ticking it. While a merge, rebase, cherry-pick or revert is stopped, the form shows git's message, and the typed text comes back once git is done.

## Conflicts

- Files with a conflict get their own Conflicts list above the changed files. Selecting one opens the resolver where the diff goes.
- By default each conflict shows in place in the file, with Use ours, Use theirs and Use both above it. A setting shows three panes instead, ours, the result and theirs, which scroll together. The result is editable in either layout.
- Each side is named by its branch or commit with git's term after it, such as "main (ours)". Ours is blue and theirs is violet. During a rebase a hint explains that ours is the branch being rebased onto.
- Mark as resolved saves the file as shown and stages it.
- Right-clicking a file in Conflicts offers each side's whole version, Open, and Mark as resolved, which stages the file as it is on disk. Open works like Open in the right-click menu of a changed file.
- A file deleted on one side says which side deleted it, with Keep the file and Delete. A binary file, or one that isn't UTF-8 text, offers each side's whole version.
- Staging a conflicted file that still has conflict marker lines asks once, listing every such file, with Keep editing and Stage anyway. Files without a conflict aren't checked.
- While git is stopped in a merge, rebase, cherry-pick or revert, an orange banner under the toolbar names the operation, the commit git stopped at and how many files are left, with Abort and Continue. Other conflicts, as after `git stash pop`, show only the number of files.
- The commit form fills with the message git prepared, and its button becomes Continue merge, Continue rebase and so on, which does the same as the banner's Continue. Both are off until no conflict is left, and Amend is off while git is stopped.
- Abort asks first unless no file changed since git stopped.

## History

- The log is a table of commits with a lane graph beside it. A setting hides the graph and leaves the plain table. Each commit message starts right after the graph lines in its own row.
- A line keeps its own lane down to its parent, so a merged branch bends back into the commit it started from. Each new line takes the next of 8 colors, none of them gold, and keeps it. Lines are 2 px wide.
- The commit HEAD points to has a ring around its dot, and a merge commit's dot is hollow. Branch labels, local and remote, take the color of their commit's line.
- The Graph lines setting is a slider of 8 steps from square corners through rounded corners and straight slants to curves, with a small graph beside it that shows the chosen step. Rounded corners is the default. A bend reaches at most a row down and is shortened when the next commit is closer.
- The Graph spacing setting puts lanes 12, 16 or 22 px apart, and 16 is the default.
- While any file is changed, staged or in conflict, the log starts with an Uncommitted changes row, except during a search. The row shows how many files are in conflict, unstaged and staged, such as 1 conflict, 3 unstaged and 2 staged, leaving out zeros, and its other columns are empty. Its dot is a dashed ring, joined by a solid line to the commit HEAD points to, in that commit's line color. The joining line stays in the first lane, so HEAD's line moves there when other branches have newer commits.
- Until a commit is picked in the log, the Uncommitted changes row is selected while it shows. Selecting it shows the Conflicts, Unstaged and Staged lists, without the staging buttons, and the diff of the picked file, or else the first. Open in Changes View, shortened to Open in Changes when the details are narrow, opens Changes with the same file selected.
- Buttons above the log show all branches, this branch, or first parents only, and a search box matches the message, author or commit. Stashes aren't in the log, even with all branches shown, because the sidebar lists them.
- More commits load as you scroll to the end of the log.
- Right-clicking a commit opens a menu with a line between the groups of items. On the commit HEAD points to, Amend… and Soft reset last commit come first, in a group of their own. Switch to this commit, Create branch here… and Create tag… are in the next group, Cherry-pick, Revert, Fixup commit for a1b2c3d… and Squash commit for a1b2c3d… are after that, then Reset branch to here…, and Copy hash, Copy message and Use this message are in the last. Copy hash and Copy message copy the full hash and the whole message with no confirmation. Use this message opens Changes with the commit's summary and description in the form, asking first when the form has text it would change, and leaves Amend as it is. Switch to this commit, Cherry-pick and Reset branch to here… are greyed out on the commit HEAD points to, Cherry-pick and Revert are greyed out on a merge commit, and Soft reset last commit is greyed out on the first commit.
- Fixup commit for a1b2c3d… and Squash commit for a1b2c3d… open Changes with a strip above the summary, such as "Fixup for a1b2c3d: Fix login", and × to cancel. The summary is locked to git's, such as `fixup! Fix login`, and the button says Commit fixup to main. A fixup commit has no description, and a squash commit uses the description. The commit runs `git commit --fixup=<commit>` or `--squash=<commit>`, which `git rebase --autosquash` folds into that commit later. Amend is off while the strip shows, and the strip goes away after the commit, on ×, on Amend…, when the branch changes, or while git is stopped in a merge or rebase. The typed summary and description stay for the next commit after a fixup commit.
- Amend… opens Changes with Amend last commit ticked. Soft reset last commit runs `git reset --soft HEAD~1` right away, then opens Changes with the undone commit's message in the form. When a remote already has that commit, a dialog asks first and says a force push will follow.
- Switch to this commit runs `git switch --detach`, which leaves you on no branch, and is greyed out on the commit HEAD points to. When changed files are in the way, it opens the same dialog as switching branches, with Stay here and Stash and switch.
- Cherry-pick runs `git cherry-pick <commit>` and Revert runs `git revert --no-edit <commit>`, both right away. When git stops partway, a dialog titled with the operation and the commit, such as "Cherry-pick of a1b2c3d stopped on a conflict", shows git's message and the abort command. Abort cherry-pick or Abort revert runs it, and Go to Changes closes the dialog and opens Changes, and closing the dialog any other way does the same. When git refuses before it starts, as when changed files are in the way, the message shows as a notification.
- Reset branch to here… opens a dialog titled with the branch and the commit, such as "Reset main to a1b2c3d". It offers Soft, Mixed and Hard as radio buttons, with Mixed picked, each with one sentence and its command. Hard lists the tracked files with staged or unstaged changes that it would discard. While Hard is picked and that list isn't empty, the dialog's button is red and says "Reset and lose changes to 2 files". Otherwise the button says Reset.
- Create branch here… opens a dialog with a name field and a ticked Switch to the new branch checkbox. The name is checked as it's typed, against existing branches and git's naming rules. Ticked runs `git switch -c <name> <commit>`, and unticked runs `git branch <name> <commit>`. The dialog shows the command.
- The Reflog button after Compare…, or Reflog in the View menu, shows the reflog in place of the log, with × to go back. Comparing a branch, opening a file's history, or opening a commit or stash from the sidebar closes it.
- The reflog lists every move, newest first. A dropdown picks whose moves: HEAD's, which it starts on, a local branch's or a remote branch's, such as origin/main's. All shows every move and Lost commits shows each lost commit once. A rebase is one move, and what you did while it was paused, such as a commit, has moves of its own.
- A row says what happened in words, such as Reset main back 2 commits, with git's own message under it, how long ago it was and the short hash. A message with no wording of its own shows as git wrote it.
- A commit is lost when no branch, tag or HEAD has it or a copy from an amend or rebase. A lost commit's rows start with a gold broken-link icon, the same icon as on Lost commits, with Not on any branch on hover. Lost rows aren't grouped, and show Not on any branch as text only while selected.
- Selecting a row shows the commit as the log does, and puts Create branch here… and Reset branch to here… in the row. A move to the commit HEAD points to has no Reset branch to here…. In another local branch's reflog the button is greyed out, with Switch to fix first on hover. In a remote branch's reflog the button names the branch it resets, such as Reset main to here…. Right-clicking a row opens the commit's menu.
- With HEAD's reflog, a third filter, Old stashes, lists the stashes that were popped or dropped and that git hasn't deleted yet. Git records a pop and a drop the same way, so the list doesn't say which. Its stashes don't show under Lost commits. Selecting one shows the stashed changes, with Put back in Stashes in the row.
- The reflog loads older moves as you scroll to the end. A search and Lost commits read the whole reflog first.
- Hovering over a move's hash shows the name git has for the reflog entry, such as `HEAD@{3}`.
- The reflog has a search box like the log's. It filters the rows of whichever filter is picked by message, author or commit, keeping their order.
- Delete from reflog… is in a move's right-click menu and asks first. It deletes every reflog entry the move stands for, so deleting a rebase leaves what was done while the rebase was paused. A reflog's newest entry can't be deleted, because git would then show the branch on a commit it isn't on.
- From the reflog, Create branch here… starts with Switch to the new branch unticked, and Reset branch to here… has Keep as its first option, picked, which runs `git reset --keep`.
- Selecting a commit shows its message, its changed files and the diff of one file, picked from the list as in Changes. A setting puts this under the log or to the right of it.
- The message comes with the author's name, the date and the short hash. Hovering over the name shows the email address, and hovering over the short hash shows the full hash.
- Compare… at the end of the row above the log, or Compare with main in a branch's right-click menu, compares the current branch (main) with another (fix). Compare… opens a list like the branch switcher's, except that it lists every remote branch and offers no new branch.
- While comparing, a bar in place of that row shows main ⇄ fix, where fix opens the same list to pick another branch. The bar also has Merge into main… and Rebase main onto fix, as in the branch menu, Switch, and × to go back to the log.
- Under the bar, tabs list the commits only in fix and only in main, from `git log main..fix` and `git log fix..main`, each with a count. A setting puts both in one Commits tab, from `git log --left-right main...fix`, with ← beside the commits only in main and → beside the ones only in fix. A tab with no commits says which branch has every commit in the other.
- A Files tab lists what fix changed since it split off from main, from `git diff main...fix`, with the diff of the selected file. Selecting a commit shows it as in the log.
- Show history and Blame in a file's right-click menu show the file's history in place of the log. It lists the commits on the current branch that changed the file, newest first and following renames, with Uncommitted changes on top while the file has some. From a commit that isn't on the current branch, it lists the commits up to that commit, and the bar says "Up to a1b2c3d".
- A bar above the list shows the file's path, cut from the start so the file name stays in view, Diff and Blame buttons, and × to go back to the log. Show history starts on Diff and Blame on Blame, with the commit the menu was on selected. Comparing a branch, or opening a commit from Tags, closes the file's history, and opening a file's history closes a comparison.
- Diff shows the selected commit as the log does, with the file selected in its file list. Uncommitted changes shows that file's changes only.
- Blame shows the file's newest version. That is the file on disk, or the newest listed commit's version when the file isn't on disk or the list is "Up to" a commit, with "As of a1b2c3d" above it, or "Just before a1b2c3d" when that commit deleted the file. Each run of lines from one commit starts with the commit's short hash, author and how long ago, which stays in view while the run scrolls past. Hovering over it shows the message, author, date and full hash, right-clicking it opens the commit's menu, and clicking it selects the commit and shows Diff. A commit the list doesn't have opens in the log instead. The selected row's lines are tinted gold, and the first of them scrolls into view. A file over 5,000 lines asks before showing, and a binary file says git can't blame it.
- The comparison survives a visit to Changes and a switch, then compares the new current branch. It closes when fix becomes the current branch or is deleted, or a tag is clicked.

## Files

- Each row in a list of changed or conflicted files shows the file's name, then its folder in gray, so a long folder is cut and the name stays in view. Hovering over the row shows the full path.
- The file name above a diff, a blame or the conflict resolver reads the same way. Above a diff it can end with staged or unstaged, as in "App.tsx src/components, unstaged", and a renamed file's diff shows both paths as old → new.
- Right-clicking a file in Changes (either layout), under Uncommitted changes in History or in a commit in History, or the file name above a diff, opens the same menu for that file. On a file's unstaged changes, unless they are a conflict, it starts with Restore…, and an untracked file also has Add to .gitignore. In a commit in History it starts with Open this version. Then come Show history and Blame, which are greyed out for an untracked file, then Open and Show in folder, and then Copy relative path and Copy full path, with a line between the groups. Hover text in this menu shows to the right of the item.
- Open and Show in folder act on the working-tree file, and are greyed out when the file isn't there.
- Open uses the system's app for the file's type. Only files of known document, media, data and source types are opened. Any other file, including one with no extension, is shown in its folder instead, since its app could run it. Hovering Open says why.
- Copy relative path copies the path from the repository's top folder, with forward slashes. After any Copy item in a right-click menu, a small popup at the bottom center says what was copied, such as "Copied the message of a1b2c3d", and goes away after 4 seconds. It isn't kept with the notifications.
- Open this version writes a read-only copy of the file as it was in that commit, or just before it for a commit that deletes the file, and opens the copy the way Open opens a file. The copy's name has the source commit's short hash before the extension, such as `app.a1b2c3d.ts`, and it goes in a GitLantern folder in the system's temporary folder. Copies older than 7 days are deleted when GitLantern starts and each time it makes a copy.
- Add to .gitignore opens a submenu of lines in the code font, such as `/src/debug.log` for the file, `*.log` for its extension and `/src/` for its folder. The extension line is left out for a file without one, and the folder line for a file in the top folder. Hovering a line says what it ignores. The line goes at the end of the .gitignore in the repository's top folder, and that file is created if needed. The change shows in Changes like any other edit.

## Branches

- The repository sidebar lists local branches in one list by default, with HEAD on the current one. The Branches section collapses, and stays collapsed for that repository.
- A setting groups them by the part before the first slash. Branches without one come first, and collapsed groups stay collapsed for that repository.
- A setting orders them current branch first and then by name, which is the default, by name, or newest commit first.
- Each branch shows how many commits it is ahead of and behind its upstream.
- A branch that pulls from one remote and pushes to another shows both, as in origin → forgejo, right-aligned before the counts, in the same grey text as the counts. Branches that pull from and push to the same remote, or lack either, show nothing there. Hovering over it says, for example, "Pulls from origin/main. Pushes to forgejo." The remotes are cut short before the branch name is.
- A Switch button appears right after a branch's name while the row is hovered. The current branch has none.
- In the branch list, Tab stops on only one branch, at first the current one. The up and down arrow keys move between branches, Enter switches to the focused branch, F2 opens Rename… for it, and Delete opens Delete….
- The branch switcher opens under the branch button in the toolbar or the sidebar's New button, or centered under the toolbar with Ctrl+B (Cmd+B on macOS). It lists local branches, then remote branches that have no local branch, each newest first with the age of its last commit. The current branch is left out. Typing keeps the local and remote branches whose names loosely match, mixed in one list, and a name that isn't a local branch adds "Create branch from" the current branch, or the commit when no branch is checked out. Creating runs `git switch -c`, so the new branch is checked out right away. Picking a remote branch makes a local branch that tracks it. The command for the highlighted row shows at the bottom of the switcher. Right-clicking a local branch in the switcher opens the sidebar's branch menu, and picking an item closes the switcher.
- When a switch would overwrite changed files, a dialog shows git's message and the commands that would get past the refusal, with Stay here and Stash and switch. The stash includes untracked files only when one of them is in the way, and it stays in the stash list after the switch. If the switch still fails, the stash this made is applied again and dropped.
- Right-clicking a branch opens a menu that begins with the submenus Pull from and Push to, then a line, then Switch to fix, Merge into main…, Rebase main onto fix, Squash into main, Compare with main, Create branch from fix…, Rename…, Copy name and, below a line, Delete…, where main is the current branch and fix the one right-clicked. Pull from lists `<remote>/<branch>` for each remote that has a remote branch of the same name as of the last fetch, with a check mark on the upstream, and is greyed out when no remote has one. Choosing another runs `git branch --set-upstream-to=<remote>/<branch> <branch>`. Push to lists every remote with a check mark on the one a plain push of the branch goes to, which is the branch's own pushRemote setting, else remote.pushDefault, else the upstream's remote. Choosing another runs `git config branch.<branch>.pushRemote <remote>`, and choosing the checked one does nothing. Both work for any local branch, and Undo takes them back. On the current branch, Switch to and Delete… are greyed out and the merge, rebase, squash and compare items are left out. When no branch is checked out, those items name HEAD, and all of them but Compare with HEAD are greyed out. All four are greyed out while the current branch has no commits.
- Merge into… opens a dialog with git's merge message to edit, a Fast-forward if possible checkbox and the command. The checkbox starts ticked unless the Fast-forward merges when possible setting, under Git in Settings, is off. While it's ticked and the merge can fast-forward, no merge commit is made, so the message field is greyed out. Unticked runs `git merge --no-ff`. The dialog lists the files git expects to conflict, from `git merge-tree`, which changes no files. When the current branch already has every commit from the branch, the dialog says so and Merge is greyed out.
- Rebase runs `git rebase <branch>` right away.
- Squash runs `git merge --squash <branch>` right away, which stages the branch's changes without committing them. Changes then opens with the commit form filled in: the branch name as the summary, and the branch's commit subjects, oldest first, as a list in the description. The Message after a squash setting can fill the form with git's own squash message instead.
- When git refuses to merge, squash or rebase while files have changes, a dialog shows git's message and the commands that would get past the refusal, with Close and Stash and merge, Stash and squash or Stash and rebase. The stash includes untracked files only when git named one of them as in the way, and it stays in the stash list. If git still refuses, the stash is applied again and dropped.
- When a merge, squash or rebase stops partway, a dialog titled like "Merge of fix stopped on a conflict" shows git's message and the abort command, with Abort merge, Abort squash or Abort rebase, and Go to Changes. Closing the dialog any other way also goes to Changes. Abort squash runs `git reset --merge`, because a squash leaves nothing for `git merge --abort` to abort.
- Create branch from… asks for the new branch's name, checked as it's typed against existing branches and git's naming rules. It runs `git branch <name> <branch>`, so the current branch stays checked out.
- Rename… asks for the new name the same way, starting with the old name selected, and runs `git branch -m <old> <new>`. When the branch follows a remote branch, such as origin/fix, the dialog says that origin/fix keeps its name.
- Delete… always asks first. It runs `git branch -d <branch>` when the branch is merged, checked the way git checks: against the branch it follows, or the current branch when it follows none. Otherwise the dialog warns, such as "fix isn't merged into main" and "3 commits are only on fix and will be lost.", and Delete runs `git branch -D <branch>`. Commits that another branch or a tag still has aren't counted as lost.
- When the branch follows a remote branch, an Also delete origin/fix box, off at first, deletes origin/fix too, before the local branch, with `git push --delete origin fix`. The merged check is then made against the current branch. The remote branch isn't deleted while another worktree has the branch checked out, since git wouldn't delete the local branch.

## Repositories

- The repository button in the toolbar opens the repository switcher, and so does Ctrl+O (Cmd+O on macOS). It lists recent repositories, most recently opened first, leaving out the one that is open. Typing keeps the repositories whose names loosely match.
- Each row shows the repository's name, how long ago it was opened, its current branch, a gold dot when it has uncommitted changes, ↑ and a count when it has commits not yet pushed, and its folder. The branch and changes are read each time the switcher opens, and each row fills in when its own read finishes. A repository git can't read, or with programs that haven't been trusted, shows no branch or changes. A row whose folder is gone says Folder not found.
- Picking a row whose folder is gone opens a Folder not found dialog with the path and three buttons: Choose new location…, which asks for a folder, opens the repository there and drops the old row from the list; Remove from list; and Cancel. The old row stays when the chosen folder isn't a repository. The welcome screen's Recent list shows the same rows and opens the same dialog.
- A folder that isn't in the recent list and no longer exists, such as one dropped on the window, shows a Folder not found message on the welcome screen with Choose another folder and Cancel.
- Picking a row opens the repository in this window, and Ctrl+click (Cmd+click on macOS) opens it in a new window. When another window already has it open, that window comes forward instead and this one keeps its repository.
- Under the list are Open…, Create…, Clone… and Close repository, which goes back to the welcome screen.
- Right-clicking a recent repository, in the switcher or on the welcome screen, offers Open in new window, Open folder and Remove from list.
- The recent list keeps the last 20 repositories.

## Remotes

- A Remotes section between Branches and Tags lists remotes in the order git has them, each with its URL under its name. The section collapses, and stays collapsed for that repository. With no remotes it says "No remotes".
- By default the URL shows short, as the site and the repository's name: "GitHub · gitlantern". Known sites show by name, other hosts by host name, and folders on this computer by folder name alone. When two remotes' repositories have the same name, even on different sites, those two also show the owner: "GitHub · dan/gitlantern". The Remote URLs setting can show the whole URL instead, without `https://`, and a URL GitLantern can't read always shows that way. The tooltip shows the whole URL.
- URL rules, under Remotes in Settings, teach GitLantern to read other sites' URLs. Each rule has a site name and is written as a host and a path with `{owner}` and `{repo}`, or as a regular expression naming `(?<owner>…)` and `(?<repo>…)`. Changing one form rewrites the other. When the expression was written by hand, the Simple form warns that editing its fields replaces the expression. Under each rule, each remote of the open repository shows what the rule reads from its URL, or "Not matched".
- A user name, password or token written into a URL shows as `***` in the row, in command previews and in the command history.
- Clicking a remote lists its remote branches under it by name, as of the last fetch. Every remote starts closed each time the repository opens.
- The New button on the Remotes heading opens Add remote, with Name and URL fields and the `git remote add` command. The name is checked as it's typed, against existing remotes and git's naming rules.
- Right-clicking a remote offers Fetch, Push all branches here, Copy URL, Edit… and Remove…. Fetch runs `git fetch <remote>`, and "Fetching…" replaces the URL while git runs. Push all branches here has a check mark when remote.pushDefault is this remote. Choosing it unchecked runs `git config remote.pushDefault <remote>`, and choosing it checked runs `git config --unset remote.pushDefault`, and Undo takes either back. Copy URL copies the URL as git has it, credentials included.
- Edit… opens the same dialog filled in. It runs `git remote rename` and then `git remote set-url`, each only when that field changed, and leaves the URL alone when the rename fails.
- Remove… asks first. It says how many remote-tracking branches will be deleted and which local branches will stop tracking the remote, then runs `git remote remove`.
- The Pull setting, under Sync in Settings, chooses what Pull does. By default it fast-forwards, and asks whether to merge or rebase when both sides have changes. It can also always merge or always rebase.
- While a push runs, the Push button says Pushing… with a spinner.
- Closing a window while it is pushing hides the window until the push ends, and quitting during a push hides every window. Opening GitLantern or that repository again shows the same window, still pushing. A pull that will be followed by a push counts as pushing, and so does pushing a tag.
- When the push ends and the window is still hidden, the window closes and GitLantern says how the push went, with a system notification or a popup. By default a push that worked shows a notification and a push that failed shows a popup. The When a push finishes after you close the window setting, under Sync in Settings, changes either, and can turn off the message for a push that worked. macOS has no such setting and always shows a popup.
- The popup opens in the bottom right of the screen without taking focus. It names the branch, the remote and the repository, shows git's error if the push failed, and has Dismiss and Open GitLantern. A popup for a push that worked closes itself once the mouse has been off the popup for 5 seconds, and one for a failure stays until a button is clicked. A failure notification the system can't show becomes a popup.
- A push that failed after its window closed shows as an error whenever that repository opens, until a push there works.
- Fetch automatically runs `git fetch --all` every 2, 5, 15, 30 or 60 minutes, every 15 by default, and by default only while GitLantern is focused. Fetch, Pull and Push can't be clicked while it runs, and it skips its turn while one of them runs. It adds nothing to the command history. A failure raises one error, which the next fetch that works clears. When git can't sign in to the remote, automatic fetching stops for that repository until a Fetch, Pull or Push you run works.

## Tags

- A Tags section under Remotes lists tags newest first. It collapses, and stays collapsed for that repository.
- Clicking a tag selects its commit in History, showing all branches with the search cleared.
- Right-clicking a commit in History, or the New button on Tags for the current commit, opens Create tag. The tag is annotated by default, which needs a message. Unticking Annotated makes a lightweight tag. The name is checked as it's typed, against existing tags and git's naming rules.
- Right-clicking the label of a local branch on a commit in History opens the sidebar's branch menu instead of Create tag.
- A tag that isn't on the remote shows ↑, and a Push button appears while the row is hovered or the button has keyboard focus. Push tag and Delete tag are also in the tag's right-click menu.
- Which tags the remote has is read after each Fetch, Push, force push, tag push and remote tag delete, and after Fetch in Remotes on the remote tags go to, never on opening a repository, so ↑ shows only after one of those.
- Push also sends the annotated tags on the commits it pushes.
- Delete tag asks first. Also delete from origin (the tag's remote) is ticked when the tag is on it, and the remote copy is deleted first, so a failure there keeps the tag on this computer.
- Tags go to the current branch's remote, or else origin, or else the first remote.

## Stashes

- A Stashes section under Tags lists every stash `git stash list` knows, newest first, including ones made outside the app. It collapses, and stays collapsed for that repository. With no stashes it says "No stashes".
- A row shows the stash's message on the first line, and the branch it was made on with its age under it. The "On main:" prefix git adds is left off. A stash made without a message reads "WIP", then the short hash and subject of the commit it was made on.
- Clicking a stash shows its message, files and diff in History's commit detail, with no row selected in the log. Clicking a commit in the log shows that commit again.
- The Stash changes dialog makes a stash. New on the Stashes heading and Repository > Stash changes… open it with every tracked file ticked. Untracked files start unticked unless Tick untracked files in a new stash is on. Stash… in a Changes file menu, or Stash 3 files… in the menu of several picked files, opens it with those files ticked. New is disabled when no file has changed, when the repository has no commits, and while a stash action runs.
- The dialog has a message field, a search box, All files, which ticks or unticks the files the search shows, and a row for each file. Ticked files the search hides still go into the stash and count in the button, such as Stash 3 files. With the message left empty, git writes one, shown as in a row without a message above.
- A partly staged file goes into the stash whole, and its row says Partly staged. A staged rename or deletion goes in too.
- Options holds Leave staged changes in place, which stashes them and also keeps them (`--keep-index`), and Show ignored files, which lists ignored files unticked, a wholly ignored folder as one row. Both start off.
- Stashing some files leaves every other file as it was, staged changes included. `git stash push -- <paths>` would stash those staged changes too, so the app takes them out of a temporary copy of the index first. The dialog then says that the command you'd type also stashes them.
- Stash staged…, on the Staged heading and on the checkbox layout's list heading, opens the dialog for the staged changes alone, with no file list (`git stash push --staged`). When an unstaged edit on the same or next line stops git from taking a staged change out of a file, the app drops the stash git had already saved and says that no stash was made.
- While git is stopped in a merge, rebase, cherry-pick or revert with no conflicts left, stashing all tracked or staged changes asks first, and so does a stash of every staged file during a rebase. Stashing without paths ends a merge, cherry-pick or revert. A rebase stays stopped, and continuing it skips the commit git stopped at once every staged change is stashed.
- A setting groups the stashes by the branch they were made on, in the order of each branch's newest stash. A stash with no branch comes first, outside any group. A group's rows leave the branch out of their second line. Groups collapse, but the choice isn't saved, so every group is open again when the window is reopened. The default is one list.
- A Pop button appears while the row is hovered or the button has keyboard focus. The stash's right-click menu has Apply, Pop, Create branch from stash… and Drop…. Only Drop asks for confirmation, because it deletes the stash's changes.
- Pop and Apply leave changes to tracked files unstaged, as git does. The "Pop and Apply restage what was staged" setting, or git's `stash.index`, stages again what was staged (`--index`). If that would conflict, git refuses, the stash is kept and the banner says how to try without restaging.
- A stash's file list includes the untracked files the stash holds. Right-clicking a file there offers Restore…, which asks, makes that one file match the stash and keeps the stash (`git restore --source=stash@{n}`, or `stash@{n}^3` for an untracked file).
- Right-clicking the Stashes heading offers Drop all stashes…, which asks first (`git stash clear`).
- Create branch from stash… asks for a name, checked as it's typed against existing branches and git's naming rules. It runs `git stash branch`, so the new branch is checked out, the stash's changes are put back on it, and the stash is removed unless there's a conflict.
- When Apply, Pop or Create branch from stash… stops on a conflict, an error banner shows git's message. Git keeps the stash.
- Apply, Pop, Create branch from stash… and Drop… act on the clicked stash, even if another program changed the list since it was read. If that stash is no longer in the same place in the list, nothing runs and the banner says so.

## Diffs

- Diffs are unified by default. Buttons above the diff switch between Unified, Split and Words, and the last one picked stays for every file and the next launch.
- Split puts the old and new file side by side, with each changed line across from its new version. In a window too narrow for it, the diff shows as Unified, and the Split button is greyed out, with "Needs a wider window" on hover or keyboard focus.
- With Word wrap off, each side of Split takes half the diff and has its own scrollbars, and the two sides scroll together, up and down and sideways, like VS Code. Line numbers stay in place while the lines scroll sideways. In Unified, Split and Words, hunk headers and the bars that show hidden lines also stay at the left edge.
- Split lines up and marks changes with VS Code's diff matching, inside each of git's hunks. Unified keeps git's line order and marks the same text.
- Words shows each changed line once, with removed words struck through and added words marked.
- Code is colored by its language, found from the file's extension or name, in GitHub's light or dark colors to match the theme. Added and removed lines keep their green and red backgrounds and word marks. The colors come from both whole versions of the file, so a comment or string that starts above the shown lines is still colored as one. A file whose language isn't known stays uncolored.
- An Ignore whitespace checkbox after the view buttons reads diffs with `-w`, and stays on for every file and the next launch. While it is on, the hunk buttons, line picking and Space are off, and hovering over or focusing on a hunk button says why. A file whose only changes are whitespace says so instead of showing an empty diff.
- A full-width row above, between and below the hunks shows the unchanged lines git left out: 20 more lines down from the lines above or up from the lines below, or all of them. The lines come from the diff's new side (the file on disk, the staged file, or the commit's or branch's file), stay shown while the same file is selected, and are never part of a staged patch. Hunk headers stay in place.
- A Whole file checkbox after Ignore whitespace shows every unchanged line in Unified, Split and Words, and stays on for every file and the next launch.
- A Word wrap checkbox after Whole file wraps long lines at the edge of the diff in Unified, Split and Words, and stays on for every file and the next launch. The wrapped part of a line starts under the line's code, with no line number.
- In a diff pane narrower than 760 px, Ignore whitespace, Whole file and Word wrap move into an Options menu.
- A diff that reaches the end of a file ends with the empty line after its last line break, the way an editor shows it, and so does a diff whose last unchanged lines are shown.

## Hints

- Hover or keyboard focus on a term shows a card with one sentence and its command.

## First launch

- A welcome screen offers Open, Create, Clone and recent repos, with no setup wizard.
- Clone opens a dialog with a URL field and a parent folder to clone into. It shows the full path of the new folder and the `git clone` command. While git runs, the dialog shows git's progress line and a Cancel button that stops git. Quitting the app cancels the clone too. A cancelled or failed clone removes the folder it created. A failure stays in the dialog with git's message and the fields as they were. Cancelling closes the dialog. If the folder can't be removed after a failure or Cancel, the dialog stays open and shows the folder's path. On success the repository opens and the command goes into the command history.
- The app opens the repository that was open when it last quit. It shows the welcome screen when none was open, the repository can't be opened, or it needs trust. The On startup setting, under General in Settings, can switch this to always showing the welcome screen.

## Crashes

- A render error replaces the window's content with a card that says "GitLantern ran into a problem", with Reload and Open logs buttons, under a title bar that shows only the logo and the app name.
- A crashed window reloads by itself and shows a warning with an Open logs button. If it crashes again within a minute of reloading, a system dialog offers Reload and Quit.

## Settings

- Settings open in a dialog from the icon at the right end of the title bar. The dialog is 880 by 600 pixels and shrinks with a smaller window.
- A sidebar lists the sections with icons, in three groups: General and Hints and commands under App, Changes, History and Sidebar under Views, and Sync, Remotes and Git under Git. The page shows one section at a time. The bottom of the sidebar shows the version and opens the open source notices.
- Changes also holds two stash switches, both off at first: Tick untracked files in a new stash, and Pop and Apply restage what was staged.
- Each setting is a row with its label on the left. Settings with two or three layouts show a picture of each, a choice of a few short words shows buttons side by side, other choices show a dropdown, and settings that are on or off show a switch.
- Right-clicking a setting offers Reset to default, greyed out when the setting is already at its default. URL rules have no reset.
- Typing in the search box lists the matching settings, each under its section's name, and they can be changed right there. The sidebar shows how many settings match in each section and greys out the rest. Clicking a section clears the search.

## Updates

- The General section of Settings has a switch for updating automatically, which is on by default, and the version with a button to check for updates.
- A button appears in the title bar, left of the settings icon, only when an update is waiting. It restarts the app when the update is downloaded, and otherwise opens Settings at the update check.
- On macOS the app only checks and links to the download page.

## Look

- The app follows the system's light or dark theme unless the Theme setting, under General in Settings, is set to light or dark.
- Text is IBM Plex Sans and code is IBM Plex Mono, both bundled with the app.
- Buttons such as Fetch and Stage all, grouped buttons such as Unified and Split, and the Changes and History tabs take the gray of a selected row while pressed. Filled buttons such as Commit, list rows, sidebar headings and the welcome screen's cards don't change.
- Hovering over a time, such as "3 days ago" or "2:05 PM", shows the date and time to the millisecond. In History and Stashes, times shown as how long ago keep counting while the window is open. A commit committed later than it was authored, as after a rebase or amend, shows both times when you hover over the time in History or in the commit details, labelled Authored and Committed.
- Search boxes match loosely, so typos and missing letters still find things. Search commands, Author, Co-author, Settings, the Option menu and the branch and repository switchers list the results whose match starts nearest the beginning first, and the closest match first among those. The Option menu keeps its Common and More groups. History matches a commit's message and author loosely, and its hash by the start only. While a search box has focus, the matching parts of the results have a tinted background. When focus leaves the box, the results stay filtered and the highlights go away.

## Logo

- The logo is a lantern with a green frame, gold glass and a git branch inside, drawn in `build/logo.svg`.
- The app icon shows it on a near-black tile, with a near-black branch. On macOS the tile is 824 px wide on a 1024 px icon, with a clear margin.
- The title bar shows it without the tile, at its left end. The branch takes the title bar's background color. The frame and glass keep the same colors in light and dark.
- Wherever the app name is written, as in the macOS title bar and the welcome screen heading, "Git" is in a lighter weight than "Lantern". The lantern doesn't replace a letter in the name.

## Options

Each option has one clear default, and the app works fully without changing it.
