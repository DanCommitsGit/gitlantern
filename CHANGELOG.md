# Changelog

## [1.3.0](https://github.com/DanCommitsGit/gitlantern/compare/v1.2.0...v1.3.0) (2026-12-28)


### Features

* add a Help menu, Report a problem and About GitLantern ([b371d50](https://github.com/DanCommitsGit/gitlantern/commit/b371d5098874a66f031ddfcfa0a8b13a14fed74a))
* add a reflog view for getting back commits lost by a reset or a deleted branch ([2f835ac](https://github.com/DanCommitsGit/gitlantern/commit/2f835ac4c687efaf57fdf36ff75d3240773e8f5a)), closes [#27](https://github.com/DanCommitsGit/gitlantern/issues/27)
* add a right-click menu on Push to choose the remote ([430589f](https://github.com/DanCommitsGit/gitlantern/commit/430589fad098bd876b4402d818d6869c104012a0))
* add a right-click menu to text fields with spelling suggestions, Cut, Copy and Paste ([61d102a](https://github.com/DanCommitsGit/gitlantern/commit/61d102a3cb3af3640ea6a1bdb35c7eab696a06e5))
* add a search box to the changed files list ([e4f503e](https://github.com/DanCommitsGit/gitlantern/commit/e4f503e255040317d3b034dc175d2e7f9f4962b1))
* add a search box to the reflog ([0dc85fa](https://github.com/DanCommitsGit/gitlantern/commit/0dc85faf7f185a61239ad5e129606de0025ccf98))
* add an arrow beside Push to choose the remote, and a pin to make it the one Push uses ([6d9178f](https://github.com/DanCommitsGit/gitlantern/commit/6d9178facddd55302c3a8a111c81c7b326121e2b))
* add an interactive rebase list to reorder, reword, edit, squash, fix up and drop several commits at once ([2825cd8](https://github.com/DanCommitsGit/gitlantern/commit/2825cd8a699add35fba766c4f4cdf6ce444fb6e3))
* add an Old stashes list to the reflog, for putting back a stash you dropped or popped ([21a19c4](https://github.com/DanCommitsGit/gitlantern/commit/21a19c4a489386f7e198962c59371e1a0ece01cb))
* add arrows beside Fetch and Pull to choose the remote ([461912c](https://github.com/DanCommitsGit/gitlantern/commit/461912c26d9403edfb6506ef134f69a4cb01d82d))
* add Command bar to the View menu ([1d33231](https://github.com/DanCommitsGit/gitlantern/commit/1d33231769336c47d0a003d14beb5d4d11d0993e))
* add Delete from reflog… to the right-click menu in the reflog ([9ee6bef](https://github.com/DanCommitsGit/gitlantern/commit/9ee6beff4eb907b8f7e3c049d3b04ad027b888ae))
* add diagonal stripes to the empty spaces in the Split diff view ([3fd5802](https://github.com/DanCommitsGit/gitlantern/commit/3fd58028cf7f02eb88596619ac1f75ef2022da58))
* add Drop… to remove a commit from the current branch ([fa22acf](https://github.com/DanCommitsGit/gitlantern/commit/fa22acf38e8e833c0d58c41aade888d4c2221feb))
* add Find to the Edit menu, so Ctrl+F searches the commits, reflog moves or files on screen ([c8481fb](https://github.com/DanCommitsGit/gitlantern/commit/c8481fb659e397da21339bb5cb95797041e5dfe2))
* add Git settings to view and change any git setting ([0dbd7bd](https://github.com/DanCommitsGit/gitlantern/commit/0dbd7bddb018b4188d97663e2dbb5a0b712b9776))
* add Open in your editor to the Repository menu ([03c427f](https://github.com/DanCommitsGit/gitlantern/commit/03c427f604cff49415df5970c498f87fa894da95))
* add Open, Create and Clone to the File menu ([be0ff7f](https://github.com/DanCommitsGit/gitlantern/commit/be0ff7f99c35a6f96ca4cf7e515abdc34e3ab9a8))
* add rebasing onto another branch, tag or commit to the interactive rebase list ([687b740](https://github.com/DanCommitsGit/gitlantern/commit/687b740bb892c7a6627bcd77bec109596b43020a))
* add Remaining commits… to change the commits a stopped rebase hasn't reached yet ([42efae4](https://github.com/DanCommitsGit/gitlantern/commit/42efae4b52345be053b4b7cd3c32a3a8673a6ca4))
* add remote branches to the reflog, so you can get back commits a force push replaced ([398c1f2](https://github.com/DanCommitsGit/gitlantern/commit/398c1f247c50e19bd0e7b22d3b38569be8b70c01))
* add rename, delete, merge, squash, rebase and compare to the Branch menu ([1b1516b](https://github.com/DanCommitsGit/gitlantern/commit/1b1516b3da8955052fc82647df9e567900eec996))
* add Reword… to change the message of any commit on the current branch ([7d9e9f1](https://github.com/DanCommitsGit/gitlantern/commit/7d9e9f1dfcb830584dc710296d0a6a22116437b4))
* add Run command… to run a command such as npm test during an interactive rebase ([8f28614](https://github.com/DanCommitsGit/gitlantern/commit/8f2861468ec30f5a7d6a6946aac02e98c93d189d))
* add Skip commit to leave out the commit a rebase stopped at ([c321ad2](https://github.com/DanCommitsGit/gitlantern/commit/c321ad20ade174966caff799d457214002aa00a8))
* add Split commit to take apart the commit a rebase stopped to edit ([fe8d10b](https://github.com/DanCommitsGit/gitlantern/commit/fe8d10ba9b14c1e851b32fba199ee9eb091d7d47))
* add Squash into previous commit… to combine a commit with the one before it ([92cba6e](https://github.com/DanCommitsGit/gitlantern/commit/92cba6e8df28b54f1e8e1503dd66390a1c8efdfc))
* add stash settings for untracked files and for restaging on Pop or Apply ([53ddcb0](https://github.com/DanCommitsGit/gitlantern/commit/53ddcb0f6bef92601d1c1c2cc2c5cacd31f05ebd))
* add Type a git command and Add remote to the Repository menu ([31276b7](https://github.com/DanCommitsGit/gitlantern/commit/31276b7ef854ba5c0df7cd9c7863c1092d736999))
* add View on GitHub, GitLab and more to the Repository and remote menus ([5ca3d31](https://github.com/DanCommitsGit/gitlantern/commit/5ca3d3100be885dc2b366b83f8ed98966f19a5ed))
* keep a push going after you close the window, and show a notification or popup when the push finishes ([52953e3](https://github.com/DanCommitsGit/gitlantern/commit/52953e3a151576d31df71360ac7c52913e79ad48))
* let a branch's right-click menu choose the remotes it pulls from and pushes to ([bde06c2](https://github.com/DanCommitsGit/gitlantern/commit/bde06c2de5fdc27b9a353fd3948e0dd868826891))
* let Ctrl-click and Shift-click pick several files to stage, unstage or restore together ([2fab74f](https://github.com/DanCommitsGit/gitlantern/commit/2fab74ffc73cb9694f4de543d574e260f4484af6))
* let Ctrl-click pick or unpick single lines in a diff ([95a3a96](https://github.com/DanCommitsGit/gitlantern/commit/95a3a965bd9ebe3ea514ef25999d2973b2796174))
* let Reword and Squash move other branches to the new commits ([d6ad4d7](https://github.com/DanCommitsGit/gitlantern/commit/d6ad4d774aa82b2a428cefcb8a757512e2fdcdda))
* let Search commands act on a branch, remote, tag or stash you pick or type, as in "merge fix" ([95effb3](https://github.com/DanCommitsGit/gitlantern/commit/95effb3ae159d73b85485e9d20594822b5d8586a))
* let Search commands cherry-pick, revert, drop and more on a commit you find by message or hash ([fd9c066](https://github.com/DanCommitsGit/gitlantern/commit/fd9c066882102b7ec0f48599ed04cfc0e5b78e98))
* let Settings, Git settings and Search commands find things by other words, such as "dark mode" for Theme ([1364203](https://github.com/DanCommitsGit/gitlantern/commit/13642034badcd1f673e8d0f1a0751287f7ac06cf))
* let you amend or add commits when a rebase stops to edit one ([89130f5](https://github.com/DanCommitsGit/gitlantern/commit/89130f58bcfdf41550ad773ea9e0f80bfa147036))
* let you choose which files to stash, or stash only staged changes ([d5bd919](https://github.com/DanCommitsGit/gitlantern/commit/d5bd919adacfdfd3afc0f8b485bc2e64cf02ff1b))
* let you restore one file from a stash ([59a13ae](https://github.com/DanCommitsGit/gitlantern/commit/59a13aeea477929a9a188849774fbc905439a174))
* let you right-click the Stashes heading to drop all stashes ([a7d46a7](https://github.com/DanCommitsGit/gitlantern/commit/a7d46a7f7b25fe4333753938d136b4f38682056f))
* let you sign in, unlock an SSH key or trust a new server when git asks ([ddd3a0d](https://github.com/DanCommitsGit/gitlantern/commit/ddd3a0d061219577f4a66b0c35af7a5f6feb1e49))
* let you stash a hunk or selected lines from a diff ([bad8c9e](https://github.com/DanCommitsGit/gitlantern/commit/bad8c9ed2f0cfbbbdcc2fe8c1253c5664284dcb4))
* let you type and run any git command in Search commands ([1f90a41](https://github.com/DanCommitsGit/gitlantern/commit/1f90a410dac366a6466d790c5e128ab7bdb5ce49)), closes [#28](https://github.com/DanCommitsGit/gitlantern/issues/28)
* list more of what the buttons do in Search commands, such as Stage all, Commit and Abort ([fdacc42](https://github.com/DanCommitsGit/gitlantern/commit/fdacc42705718f26944bc1ec917610f11575a47a))
* list recent repositories in the Windows taskbar menu and the macOS Dock menu ([7defe53](https://github.com/DanCommitsGit/gitlantern/commit/7defe5374f578e44a0d7d500893ecd959c1e5851))
* make picking an edited line pick its old version too ([26727de](https://github.com/DanCommitsGit/gitlantern/commit/26727de329cdd07bda2749af30fdf4685da93648))
* make the Pull button and Merge dialog follow git's own settings ([5d545bd](https://github.com/DanCommitsGit/gitlantern/commit/5d545bd8915628e55635a6caaeee84b95b3b71e7))
* make the reflog load older entries as you scroll ([03140b2](https://github.com/DanCommitsGit/gitlantern/commit/03140b2c7e6bc884b7b4092a3dd3f1f4b7ee5d0f))
* make the reflog show an entry's name, such as HEAD@{3}, when you hover over its hash ([15750e7](https://github.com/DanCommitsGit/gitlantern/commit/15750e70fa99ca85814aa5268864336e982b334b))
* remember History's All branches, This branch or First parent choice for each repository ([b9c8f80](https://github.com/DanCommitsGit/gitlantern/commit/b9c8f80bc4599c826cc7d80825953ea9ffed9605))
* reopen each window at the size and position it had when you quit ([9a551db](https://github.com/DanCommitsGit/gitlantern/commit/9a551dbf332220547a505289660778fbd2ccb1e2))
* show git log, git status and similar typed commands in GitLantern's views ([8284ec1](https://github.com/DanCommitsGit/gitlantern/commit/8284ec133452c28cdb841037b9ce4295baf052d6))
* show Good, Bad and Skip commit buttons while git bisect runs ([377fc40](https://github.com/DanCommitsGit/gitlantern/commit/377fc4018197de9ed35d64aaea4dcc5b63394d5c))
* show the version in the title bar of the Windows installer ([703ce2a](https://github.com/DanCommitsGit/gitlantern/commit/703ce2a25f7fc9f924b75f3086ad5e64836c33ee))
* show the zoom percentage and use rounder steps from 50% to 200% ([d9e5df8](https://github.com/DanCommitsGit/gitlantern/commit/d9e5df8bbf2b012a8f0fc455dcdd22bfbcf2b839))
* tint line numbers on hover if you can pick them ([20a1183](https://github.com/DanCommitsGit/gitlantern/commit/20a118303663b3f1ffd2618ebb22b9b7398f7ead))


### Bug Fixes

* ask what to do when the folder of a recent repository is missing ([bf71e96](https://github.com/DanCommitsGit/gitlantern/commit/bf71e96b7b1512576a3f84de7e587957eed6c4b3))
* center text vertically in menus, lists and the command bar ([cd7c566](https://github.com/DanCommitsGit/gitlantern/commit/cd7c566df77b6717fb922207b52805bec6adba32))
* keep lines in order when staging, unstaging, restoring or stashing picked lines ([f755215](https://github.com/DanCommitsGit/gitlantern/commit/f755215db73ce85047682fc57639757de8db774d))
* keep Restore… from emptying a file added with git add -N ([5e95432](https://github.com/DanCommitsGit/gitlantern/commit/5e954329c3bf4a520ff890c68983461e7f901c5d))
* keep the included git from running bash hooks in WSL ([e4ab0bc](https://github.com/DanCommitsGit/gitlantern/commit/e4ab0bcb4e62c07fb4de94d7b3b527aeb1af3210))
* keep the text you type right after ticking Amend last commit ([55368c7](https://github.com/DanCommitsGit/gitlantern/commit/55368c7974667bb238d5013ab8956504306136e1))
* keep the window from crashing when no branch is checked out in a repository with a remote ([867179d](https://github.com/DanCommitsGit/gitlantern/commit/867179d9b8a518e222faa90dae7733272a1a98d5))
* let every changed line be picked in Split view ([8432a63](https://github.com/DanCommitsGit/gitlantern/commit/8432a635d02e69d380868bb4fea893d361204b84))
* make a stash's file list include untracked files ([853ffa8](https://github.com/DanCommitsGit/gitlantern/commit/853ffa823adebfb5a455f28be28f44e22e89b821))
* make closing and quitting ask about unfinished work again after an update fails to install ([aa82256](https://github.com/DanCommitsGit/gitlantern/commit/aa82256675a29ae702fdd25c90061dbc50cc98c0))
* make code comments easier to read in dark mode ([06ead46](https://github.com/DanCommitsGit/gitlantern/commit/06ead46c6f09df27c2a9a5693797f3f622a60284))
* make Continue keep message lines that start with # after a stop ([61ca0c9](https://github.com/DanCommitsGit/gitlantern/commit/61ca0c99afafc4caac060021dff29bcab7e46b9a))
* make long menus scroll instead of squishing their items or running off the window ([64a1df6](https://github.com/DanCommitsGit/gitlantern/commit/64a1df6ff2e7a74bd87cb2909157c1f6b6a31021))
* make Merge into… name a folder that git expects to conflict ([739eea2](https://github.com/DanCommitsGit/gitlantern/commit/739eea295201cfbd23651400b54dbd0cfe4b3307))
* make Merge work while comparing with a remote branch ([cc8a9ed](https://github.com/DanCommitsGit/gitlantern/commit/cc8a9ed73b14deba2952a166c2a107c6b90056f7))
* make picking lines work when a diff is shown a second time ([bfa8bd4](https://github.com/DanCommitsGit/gitlantern/commit/bfa8bd4c47cc79973c5fa120fd93b2173181a642))
* make Push offer a force push after you rewrite commits you cloned or pulled ([7d5ade0](https://github.com/DanCommitsGit/gitlantern/commit/7d5ade0d6cd47fd7ac98438ccc0061bf7a3041bb))
* make right-clicking a commit in Blame open its menu ([5110114](https://github.com/DanCommitsGit/gitlantern/commit/5110114a92f3ab36fc9dec24240e06451b7d47d5))
* make Stash ask first in a stopped merge, rebase, cherry-pick or revert ([d9214a9](https://github.com/DanCommitsGit/gitlantern/commit/d9214a9a6395b22e9e998f05cc38dff65c26460a))
* make stashing, and dropping a commit, work while a new file is added with git add -N ([60145cd](https://github.com/DanCommitsGit/gitlantern/commit/60145cd44b75f9391317375e5a994ccfa3dfd110))
* make Stop command on Windows end every program the command started, and no others ([cc57b4c](https://github.com/DanCommitsGit/gitlantern/commit/cc57b4cd21bb65ec14ca959e61f4c3e65a583076))
* make Undo and Redo record their branch switches in git's reflog ([4ad1ccf](https://github.com/DanCommitsGit/gitlantern/commit/4ad1ccf7fa3e6e846801df5e1da2c8aa9d7642ab))
* stop a rebase or drop from losing how you resolved a merge ([a8e65d5](https://github.com/DanCommitsGit/gitlantern/commit/a8e65d5b87c6eb57e99e87b7d1f73bdabb30492b))
* stop leaving stuck git processes behind when GitLantern closes on Windows ([25ad812](https://github.com/DanCommitsGit/gitlantern/commit/25ad812364e4b6c203dee140d0d153c4d3897af7))
* stop menus and lists covering the title bar or running off the window ([de4b84e](https://github.com/DanCommitsGit/gitlantern/commit/de4b84e39053763e75d6874ecd0b335b8514de07))
* stop Undo from sometimes leaving out a change ([474dc67](https://github.com/DanCommitsGit/gitlantern/commit/474dc67bd8bd6249d7fc1613b076b445c625adee))

## [1.2.0](https://github.com/DanCommitsGit/gitlantern/compare/v1.1.0...v1.2.0) (2026-12-15)


### Features

* add an "Explain git words on hover" switch in Settings to turn the explanations off ([ac83ed3](https://github.com/DanCommitsGit/gitlantern/commit/ac83ed356b26761ff44511c0762c1def20ff7ac1))
* add an Insert template button that fills the commit message from the repository's commit template ([5ce4242](https://github.com/DanCommitsGit/gitlantern/commit/5ce42426b299c3804c43ba72ccbabae484346cc2))
* add an Open from another editor menu with repositories recently opened in VS Code and JetBrains IDEs ([b389f02](https://github.com/DanCommitsGit/gitlantern/commit/b389f02289641cb75924147807e1cbeff477d8fc))
* add Fixup commit and Squash commit to a commit's right-click menu ([9b7c345](https://github.com/DanCommitsGit/gitlantern/commit/9b7c345c3412ed3788b1a828212c58f6d97249b5))
* add icons to the toolbar buttons, Compare, sidebar headings and right-click menus ([b5c52b2](https://github.com/DanCommitsGit/gitlantern/commit/b5c52b2c3698b12dfe4b0f360441a73f4daa680e))
* add Open folder to the Repository menu and use it in place of Show in folder in the right-click menu of recent repositories ([ad5472f](https://github.com/DanCommitsGit/gitlantern/commit/ad5472f8dd5bd4e5c14c6e096842a4d1298da6e7))
* add Use this message to a commit's right-click menu, which fills the commit form with that commit's message ([dce720a](https://github.com/DanCommitsGit/gitlantern/commit/dce720ad60a1e35565fc754a80265d90700fa8c3))
* join Fetch, Pull and Push into one group and show the commit counts in a pill ([9803c82](https://github.com/DanCommitsGit/gitlantern/commit/9803c82745c766d9fd82c9b42ca4c6ac8ecdb118))
* keep the commit message you were writing when the repository or the app closes ([673558c](https://github.com/DanCommitsGit/gitlantern/commit/673558c9f3ea86fbb34197c9627f868b82bdbe6e))
* let the Branches section in the sidebar collapse like Remotes, Tags and Stashes ([4ba0e6c](https://github.com/DanCommitsGit/gitlantern/commit/4ba0e6c88a85ddf9c5ffe3ced0cb55970b88687a))
* let the summary span several lines, with Enter moving to the description ([9bab0ba](https://github.com/DanCommitsGit/gitlantern/commit/9bab0ba94b2b2be37da9e9db04dad28e4e808f60))
* list repositories from Visual Studio and GitHub Desktop under Open from another app ([80db49a](https://github.com/DanCommitsGit/gitlantern/commit/80db49a98777a6b5ca1367779d87400d2eb8cbf7))
* regroup Settings into sections with pictures for layouts, and search that lists each matching setting ([54ff7e2](https://github.com/DanCommitsGit/gitlantern/commit/54ff7e27e0c2c6365bd8a477716c2cf479815b20))
* show the date and time to the millisecond when hovering over a time ([582d084](https://github.com/DanCommitsGit/gitlantern/commit/582d0842eff5c4b4998ad0f7d9eaa61c55f48889))
* start a new commit graph line color at the current branch, its remote branch and the branch it was made from ([989a378](https://github.com/DanCommitsGit/gitlantern/commit/989a378a878fdb5d0274dd65f0af899e0c35dcae))


### Bug Fixes

* center text vertically on buttons, tabs, menus and checkboxes ([1183f9f](https://github.com/DanCommitsGit/gitlantern/commit/1183f9fe5ff489168277a5308b69d8997634654f))
* keep "Split" on the Split button in a narrow window, with "Needs a wider window" on hover ([d45fb7b](https://github.com/DanCommitsGit/gitlantern/commit/d45fb7b92a472ecbb81dff22533b2865ec7b40f3))
* keep History fast after scrolling through thousands of commits ([09dc45c](https://github.com/DanCommitsGit/gitlantern/commit/09dc45c24c71b0847851689d2dd23ac6ef472452))
* make commit details show a short hash, with the full hash and email on hover ([8fe9d97](https://github.com/DanCommitsGit/gitlantern/commit/8fe9d97b70187b57bc8d3e880fc916d0cb8cf1c5))
* make most buttons highlight while you press them ([44daadd](https://github.com/DanCommitsGit/gitlantern/commit/44daadd8f8d1a497518ffed1e75674e4a8da6c61))
* make refreshing and reopening History faster in repositories with many commits ([be094c8](https://github.com/DanCommitsGit/gitlantern/commit/be094c870fcf9566f194c68ca11e7439885199e9))
* make switching between Changes and History faster when a diff is shown in Split view ([0a08eae](https://github.com/DanCommitsGit/gitlantern/commit/0a08eaecacdeb4484e1ff04acc28728f073fc006))
* make the gray text inside empty text boxes easier to read ([1281cba](https://github.com/DanCommitsGit/gitlantern/commit/1281cba3c6db24ca0765f2b9a0bbd5361f1a185a))
* make the U icon on untracked files green instead of grey ([3987a77](https://github.com/DanCommitsGit/gitlantern/commit/3987a77a67e6e6aee9c57b061631da6f8bc26c28)), closes [#29](https://github.com/DanCommitsGit/gitlantern/issues/29)
* reduce lag when scrolling the History list on slower computers ([a020688](https://github.com/DanCommitsGit/gitlantern/commit/a02068872d24e1dbf1289ad64de57583f609774b))
* say "Write a summary to commit." under the Commit button while the summary is empty ([2efc960](https://github.com/DanCommitsGit/gitlantern/commit/2efc9607a22460d4b6a53dbd7ce3cffa7c05d892))
* show each file's name first in file lists, then its folder in gray, so a long folder path no longer hides the name ([bf3839c](https://github.com/DanCommitsGit/gitlantern/commit/bf3839c514e4adca5eda670f915962e00a8c6a84))
* show the file's name before its folder above a diff, blame or conflict ([08ef9f1](https://github.com/DanCommitsGit/gitlantern/commit/08ef9f1f04a0df6b3b04c9d4091f9563a23671ce))
* stop red and green line backgrounds ending early when a Unified or Words diff scrolls sideways ([ecd9a55](https://github.com/DanCommitsGit/gitlantern/commit/ecd9a556156a42deeecb1a6375ebcebef3984b33))
* stop Shift and other keys outlining the button you just clicked; the outline now shows once you press Tab, Alt or F10 ([6c96bc3](https://github.com/DanCommitsGit/gitlantern/commit/6c96bc35c25f2b07816414d456e279e866584b70))
* when the branch you switch to is open in another folder, show that folder and offer to open it ([95fc12e](https://github.com/DanCommitsGit/gitlantern/commit/95fc12e22288ae76eed2b9680f3a936a43e3f6c7))
* with Word wrap off, make the two sides of a Split diff scroll together with the mouse wheel, Shift+wheel or their own scrollbars ([b750829](https://github.com/DanCommitsGit/gitlantern/commit/b750829eb879d84f2083349ebd5b972586d37e90))
* wrap long names inside popups instead of letting them spill out ([4e41b05](https://github.com/DanCommitsGit/gitlantern/commit/4e41b05167d0540829888b6b3a0a6494b5c05880))

## [1.1.0](https://github.com/DanCommitsGit/gitlantern/compare/v1.0.0...v1.1.0) (2026-12-09)


### Features

* add a Pull setting for always merging or rebasing, and fetch automatically every 15 minutes ([86ef4fb](https://github.com/DanCommitsGit/gitlantern/commit/86ef4fb454b0cfa2cf6cc11ef84ce18ab2bc82ac))
* add a Word wrap checkbox that wraps long lines in diffs ([3cbdbb1](https://github.com/DanCommitsGit/gitlantern/commit/3cbdbb1fe7df69f5390e94ae1bbd70fffea5d0cc))
* add Search commands (Ctrl+Shift+P) to run menu items, and change Push's shortcut to Ctrl+P ([29e0b1d](https://github.com/DanCommitsGit/gitlantern/commit/29e0b1da31d493e0c15e9dbf0432616831b26eb8))
* add Show history and Blame to a file's right-click menu, to see a file's commits and who last changed each line ([c957f11](https://github.com/DanCommitsGit/gitlantern/commit/c957f115abf37647fa312d54fc2530b6c5fe95fd)), closes [#26](https://github.com/DanCommitsGit/gitlantern/issues/26)
* add Undo and Redo buttons and shortcuts ([ee29cde](https://github.com/DanCommitsGit/gitlantern/commit/ee29cde796a508694ed8e6805044f6e0abce1335))
* color C and C++ headers and other common file types in diffs ([0925949](https://github.com/DanCommitsGit/gitlantern/commit/09259497c5888aacefac381ce99e49d2f860670d))
* color each line in the History graph and add Graph lines and Graph spacing settings ([590ef37](https://github.com/DanCommitsGit/gitlantern/commit/590ef37c947016d45675d5d2da048e07f4132819))
* color long lines in diffs, and comments and strings that start above the shown lines ([5255232](https://github.com/DanCommitsGit/gitlantern/commit/5255232adcabe301d2e2efe1a8891a0ae153d600))
* color the code in diffs by its language ([c1f88c3](https://github.com/DanCommitsGit/gitlantern/commit/c1f88c37a52e5c00d7492716930f1e357cb9cf98))
* list search results that match near the start of a name first ([1f8a738](https://github.com/DanCommitsGit/gitlantern/commit/1f8a738a145c06bfd1ee736735f77c1abd101495))
* show uncommitted changes at the top of History ([bb61e94](https://github.com/DanCommitsGit/gitlantern/commit/bb61e949f7edebf76d15c8f9b2d4205dd69a943c))
* start each commit message in History right after the graph lines in its row ([366a938](https://github.com/DanCommitsGit/gitlantern/commit/366a938e6d267fbb5b87de58bca747aa9aaa7d02))


### Bug Fixes

* say "hover over" instead of "point at" in the command card and command bar settings ([cab4a63](https://github.com/DanCommitsGit/gitlantern/commit/cab4a634a1cacb12db171d4b089625fedac8ba53))
* show matches after typing a single letter in search boxes ([9fee16f](https://github.com/DanCommitsGit/gitlantern/commit/9fee16fc80419876deefb93dfda8408fc481d983))
* stop long lines in Split from drawing over the other side ([6ee26d3](https://github.com/DanCommitsGit/gitlantern/commit/6ee26d30089d39a8261ec24e8694ea50aff2f41e))
* stop showing stashes as commits in History when showing all branches ([49ec084](https://github.com/DanCommitsGit/gitlantern/commit/49ec084f841e9d0fc90aa283a9101576dca9ad5d))

## [1.0.0](https://github.com/DanCommitsGit/gitlantern/compare/v0.6.1...v1.0.0) (2026-12-08)


### Features

* add "Add to .gitignore" to the right-click menu of unstaged new files ([fd76a23](https://github.com/DanCommitsGit/gitlantern/commit/fd76a234fcab4a63b8f7e5fdbbb8c9fba90f765f))
* add "Create branch from…" to the right-click menu of branches ([1b5146e](https://github.com/DanCommitsGit/gitlantern/commit/1b5146e52c70531b6e0264a41dd195c127f402d4))
* add "Delete…" to the right-click menu of branches, and let the Delete key delete one in the sidebar ([4071e35](https://github.com/DanCommitsGit/gitlantern/commit/4071e359cc4d070b169867178beb76357e896d84))
* add "Open in GitLantern" to the right-click menu for folders and drives in Windows Explorer ([baade4a](https://github.com/DanCommitsGit/gitlantern/commit/baade4a12b5e60cd4db566d88beba0b868d4804e))
* add "Open in new window" to the right-click menu of recent repositories ([5cca669](https://github.com/DanCommitsGit/gitlantern/commit/5cca66978cf3c03cdfeec58c278b2cdbb023e079))
* add "Open this version" to the right-click menu of files in History ([86b697a](https://github.com/DanCommitsGit/gitlantern/commit/86b697a344de67dd546f4181b67e6477f4b6f875))
* add "Rename…" to the right-click menu of branches, and let F2 rename one in the sidebar ([2940a6d](https://github.com/DanCommitsGit/gitlantern/commit/2940a6dd27d3ef6120fe1033e008c4f326ce1436))
* add "Switch to" and "Copy name" to the right-click menu of branches ([ffc728c](https://github.com/DanCommitsGit/gitlantern/commit/ffc728c34337cb4c542cfa7314569cd09cdfae4a))
* add a Co-author option, and suggest people you've recently worked with when you type an author or co-author ([d46c720](https://github.com/DanCommitsGit/gitlantern/commit/d46c720688a4158581d3098f82012d3cd1a05ea4))
* add a New button to Stashes that stashes the changed files ([4d7ac35](https://github.com/DanCommitsGit/gitlantern/commit/4d7ac35eb21e1ae0135ff0407eddef72e145a7ad))
* add a Remotes section to the sidebar for fetching, adding, editing and removing remotes ([c485463](https://github.com/DanCommitsGit/gitlantern/commit/c485463f6c081de50245b78740d8307dc908137a))
* add a right-click menu to files in Conflicts to use one side for the whole file, open the file or mark it resolved ([ddac85b](https://github.com/DanCommitsGit/gitlantern/commit/ddac85bfb946556329c2fb9700b8eb7428af163d))
* add a setting that groups stashes by the branch they were made on ([9311462](https://github.com/DanCommitsGit/gitlantern/commit/9311462fb68b656706624b4147ff75063ebcca92))
* add a setting that warns when the commit summary is longer than 50 or 72 characters ([8017057](https://github.com/DanCommitsGit/gitlantern/commit/80170572d2c3d807f8f3bbf0f4ec068e20d975d4))
* add a Tags section to create, push and delete tags, and send annotated tags when you Push ([1a3a959](https://github.com/DanCommitsGit/gitlantern/commit/1a3a959d8c8ac6c6653732c425a995b5ef03822f))
* add a Windows setup wizard for choosing the install folder and desktop shortcut ([cf6948b](https://github.com/DanCommitsGit/gitlantern/commit/cf6948b95a37d3bf3a6f92b9bce02173ab519c2c))
* add Amend last commit and an Option menu for author, date, sign-off and other commit flags ([3aedef0](https://github.com/DanCommitsGit/gitlantern/commit/3aedef05b530cd9135f4937b685824bca7afd327))
* add Amend… and Soft reset last commit to the right-click menu of the checked-out commit in History ([87b0dbc](https://github.com/DanCommitsGit/gitlantern/commit/87b0dbcfd60a01558e83f05c43f75d1ccbe24cf4))
* add an Ignore whitespace checkbox above the diff ([613f330](https://github.com/DanCommitsGit/gitlantern/commit/613f330dcd69553d05c2bf55d9dbe7d273d615b2))
* add buttons that show hidden unchanged lines in a diff, and a Whole file checkbox ([d3178e8](https://github.com/DanCommitsGit/gitlantern/commit/d3178e83cc5e253c93d210a6d6982deb44136858))
* add Cherry-pick and Revert to the right-click menu of commits in History ([97381e1](https://github.com/DanCommitsGit/gitlantern/commit/97381e10dbd36c5edfda8dab96a462670790f1de))
* add Copy hash and Copy message to the right-click menu of commits in History ([ec030f6](https://github.com/DanCommitsGit/gitlantern/commit/ec030f6801f8f2c31f6d850736e5f94bd3d235e8))
* add Create branch here to the right-click menu of commits in History ([ffa5e91](https://github.com/DanCommitsGit/gitlantern/commit/ffa5e912ba345cde687de3f1e2442c5029b08788))
* add Merge into… to the right-click menu of branches ([8ecf526](https://github.com/DanCommitsGit/gitlantern/commit/8ecf526565c9d497e4bc8c7dcf0d762627c3810a))
* add Open, Show in folder, Copy relative path and Copy full path to the right-click menu of files in Changes and History ([45620cf](https://github.com/DanCommitsGit/gitlantern/commit/45620cfc14fb1799a6e07869c887f9ebde09fb56))
* add Pop, Apply, Create branch from stash and Drop to stashes in the sidebar ([ccf4b97](https://github.com/DanCommitsGit/gitlantern/commit/ccf4b97c9a4f91c9904d906eb1c4a719827a4398))
* add Reset branch to here to the right-click menu of commits in History ([2e8fb8f](https://github.com/DanCommitsGit/gitlantern/commit/2e8fb8f84001e3a533df8c2c6c808d8ca885371b))
* add Restore to throw away unstaged changes, moving new files to the Recycle Bin or Trash ([888b947](https://github.com/DanCommitsGit/gitlantern/commit/888b9479ba3c8d9f20512e217f63011b829174bc))
* add shortcuts and menu items for Fetch, Pull, Push and other actions ([6b4b979](https://github.com/DanCommitsGit/gitlantern/commit/6b4b979235f68b63875acbae401edd3115c2de80))
* add Switch on sidebar branches and a Ctrl+B branch switcher that can create branches ([e0254d5](https://github.com/DanCommitsGit/gitlantern/commit/e0254d5f33bd8673290ccd29fad0b372776b6ae4))
* add Switch to this commit to the right-click menu of commits in History ([d5b909b](https://github.com/DanCommitsGit/gitlantern/commit/d5b909be05c9169a9a72e919eeb12851a578b365))
* add the right-click menu of branches to local branch labels in History ([a4f7751](https://github.com/DanCommitsGit/gitlantern/commit/a4f7751fc5d98f59e4ccea05d46cd5c136b0331e))
* add the right-click menu of branches to the "Switch or create a branch" list ([89191df](https://github.com/DanCommitsGit/gitlantern/commit/89191df72ef1df0f734c5c1c200395d57c7d3005))
* hide the command bar at the bottom of the window unless you turn it on in Settings ([e5c8503](https://github.com/DanCommitsGit/gitlantern/commit/e5c8503559b60894c0ca191026f7495186dc9b7f))
* let every search box find results despite typos, best match first, and highlight what matched ([d2fe451](https://github.com/DanCommitsGit/gitlantern/commit/d2fe451631e808dda2777b3cf2b7a317078ae84f))
* let GitLantern open several windows, each with its own repository ([7759d92](https://github.com/DanCommitsGit/gitlantern/commit/7759d92732eb09acf876cfc0fd075691163e3912))
* let History compare the current branch with another branch ([bea3d96](https://github.com/DanCommitsGit/gitlantern/commit/bea3d96a6e3c5ceb4cb0d27f086204e1311b8a71))
* let the arrow keys move through branches in the sidebar and Enter switch to one ([5a34807](https://github.com/DanCommitsGit/gitlantern/commit/5a3480791e51278e78466d2421986e5b9aebf5f5))
* let the right-click menu of a branch rebase the current branch onto it ([0cd5624](https://github.com/DanCommitsGit/gitlantern/commit/0cd562404c58fb4bfa792f6d7de968b8ce49818e))
* let the right-click menu of a branch squash it into the current branch ([393bc6f](https://github.com/DanCommitsGit/gitlantern/commit/393bc6fe11b72ce46b2adc48e515fee837139964))
* let the Windows setup wizard skip the Start menu shortcut ([ff49cb1](https://github.com/DanCommitsGit/gitlantern/commit/ff49cb192ab56a185f8d67b52a2bbc1b02355580))
* let you open repositories by dropping their folders onto the window ([8a4018d](https://github.com/DanCommitsGit/gitlantern/commit/8a4018d70fbe2034d21260be70a145070d8a9a38))
* let you resize panels by dragging the lines between them, and remember the sizes ([d8cfc73](https://github.com/DanCommitsGit/gitlantern/commit/d8cfc737d19127066156944eac87f88816932be8))
* let you resolve conflicts in Changes by picking either side or both ([fd33142](https://github.com/DanCommitsGit/gitlantern/commit/fd33142e8d430548644e608e229b9da9b9bdb292))
* let you stage, unstage or restore one hunk or some lines of a file from its diff in Changes ([87a273b](https://github.com/DanCommitsGit/gitlantern/commit/87a273b382424a3bd118d7215807c01b9da34c58))
* list stashes in the sidebar and show a clicked stash's files and diff in History ([3a9987a](https://github.com/DanCommitsGit/gitlantern/commit/3a9987a1c591544bb98797313c061f3f09a0846a))
* log the app version, git checks, git errors, update steps and setting changes ([808476d](https://github.com/DanCommitsGit/gitlantern/commit/808476debe7179513e52b73013164a2a20ceaa9b))
* make the repository name in the title bar open a list of recent repositories ([e960750](https://github.com/DanCommitsGit/gitlantern/commit/e96075024a5526d70b5b65bdd907c0aa6b4636e4))
* offer to force push when Push finds commits you amended after pushing them ([301581c](https://github.com/DanCommitsGit/gitlantern/commit/301581ca767a72e17ccda5f78191cf405b0fbafa))
* open conflicted files the same way as changed files ([e0b79c7](https://github.com/DanCommitsGit/gitlantern/commit/e0b79c72f6f2d3560fb9654aebedfca8a0a45600))
* refresh History, changed files and branches when the repository changes, with a Refresh section in Settings ([63ca869](https://github.com/DanCommitsGit/gitlantern/commit/63ca869882cd6f133650fb70823cbecd3b18d8a3))
* say in Settings when updates will ask for administrator permission ([0ddf904](https://github.com/DanCommitsGit/gitlantern/commit/0ddf9044559797d9c9f4730ee8aa28c0bd1190f4))
* show a "Copied" popup after Copy hash, Copy message and Copy name ([e831d34](https://github.com/DanCommitsGit/gitlantern/commit/e831d34ecddda2f307db021a85540e6ee49528a8))
* show a banner while git is stopped in a merge, rebase, cherry-pick or revert, with Abort and Continue ([b50ff45](https://github.com/DanCommitsGit/gitlantern/commit/b50ff4561532421fe05266eda11de6cbc015f5f3))
* show a button's shortcut when you point at it ([6ca4899](https://github.com/DanCommitsGit/gitlantern/commit/6ca489994e9fb09b3b67e35a96cad672a5f514f5))
* show remote URLs as the site and repository, like "GitHub · gitlantern", and add URL rules to Settings ([ac719e3](https://github.com/DanCommitsGit/gitlantern/commit/ac719e3fc3f5ac4980e8f078d7479bd1daf77fd1))
* show the date and time when you point at a time like "3 days ago" ([515622c](https://github.com/DanCommitsGit/gitlantern/commit/515622c78775a8fadf316fbcfa4be1c935d1c96e))
* show the GitLantern name and an arrow to Applications in the macOS disk image ([8716f43](https://github.com/DanCommitsGit/gitlantern/commit/8716f43b1938cb82710b1749aff5ad81f3886989))
* show the menus in the title bar, with a toolbar under it ([75194d2](https://github.com/DanCommitsGit/gitlantern/commit/75194d2a917b5b0b5a9edb369c14daaf43112656))


### Bug Fixes

* disable the Back button on the Choose install location page of the all-users install ([9c6a9fa](https://github.com/DanCommitsGit/gitlantern/commit/9c6a9fa38aad5f5e242649b3a61e95c54907a1c3))
* keep every backup of a settings or state file that couldn't be read ([ce15fae](https://github.com/DanCommitsGit/gitlantern/commit/ce15faeb624c270b299538d9c353d4c16c17473c))
* leave out "Error invoking remote method" at the start of error messages ([98802a6](https://github.com/DanCommitsGit/gitlantern/commit/98802a6f58c0b83367ee92d5718008ef9edc03cb))
* show GitLantern instead of gitlantern in the macOS app menu ([e132635](https://github.com/DanCommitsGit/gitlantern/commit/e132635996b854f12ab936b82c231745e5941b7d))
* sort hook names before fingerprinting a repository's trusted programs ([5b56ffa](https://github.com/DanCommitsGit/gitlantern/commit/5b56ffad81766970e35d2439471ead1938497847))
* stop a branch or commit name that starts with "-" from being read as a git option ([9981f9e](https://github.com/DanCommitsGit/gitlantern/commit/9981f9ed2775d76ff7d2a39730c17625a076308c))
* stop Force push from overwriting other branches on the remote ([5bbbc9d](https://github.com/DanCommitsGit/gitlantern/commit/5bbbc9d3fb8e5ce246602892a0573a843dfb8da0))


### Miscellaneous Chores

* release 1.0.0 ([9ebfdc5](https://github.com/DanCommitsGit/gitlantern/commit/9ebfdc512de1de833b43947c0c10cd9543f5be49))

## [0.6.1](https://github.com/DanCommitsGit/gitlantern/compare/v0.6.0...v0.6.1) (2026-12-05)


### Bug Fixes

* release separate Mac downloads for Intel and Apple Silicon Macs ([8a7590a](https://github.com/DanCommitsGit/gitlantern/commit/8a7590a793ec205ba6c1041c9fe290572844640d))

## [0.6.0](https://github.com/DanCommitsGit/gitlantern/compare/v0.5.0...v0.6.0) (2026-12-04)


### Features

* add a Clone card to the welcome screen for cloning from a URL ([770d0bd](https://github.com/DanCommitsGit/gitlantern/commit/770d0bdffde0e06b067b0c71a9a6d84b33ba1494))
* add an About section to Settings with the app version and open source notices ([d8d9df4](https://github.com/DanCommitsGit/gitlantern/commit/d8d9df458687c013cc5066223888231289d92e73))
* add git's progress to the Clone dialog ([fa83910](https://github.com/DanCommitsGit/gitlantern/commit/fa83910ebefcf78117d7eb3721f2d7a7e74e5e2e))
* give the app a lantern icon, also shown in the title bar ([ffe8d98](https://github.com/DanCommitsGit/gitlantern/commit/ffe8d9826b4bfa281db9d0d872a86d059217e6a1))
* include git with GitLantern, with a setting to use the installed git instead ([f72db2d](https://github.com/DanCommitsGit/gitlantern/commit/f72db2d250b4eea967f183626fa67df379753910))
* license GitLantern under MIT and ship notices for the included git ([6ccb7df](https://github.com/DanCommitsGit/gitlantern/commit/6ccb7df83dc600f59c9649eca773468811fe37ea))
* make the Cancel button stop a running clone ([280acff](https://github.com/DanCommitsGit/gitlantern/commit/280acff8d7e58503537d924a4f5aa45020caf1b1))
* show a Reload button when something goes wrong, and reload after a crash ([42f915e](https://github.com/DanCommitsGit/gitlantern/commit/42f915e5469f9574ecdd748104ae911542e1ff2c))


### Bug Fixes

* clarify text for certain buttons and messages ([780b4f8](https://github.com/DanCommitsGit/gitlantern/commit/780b4f8c1304007b5dc77eb72f1f78e06bcbebd1))
* explain why Pull is disabled on a branch that isn't tracking a remote branch ([adad6f5](https://github.com/DanCommitsGit/gitlantern/commit/adad6f51edb67b250e9868a55884c220f4a0e0fd))
* include crashes and unexpected errors in the logs ([27c1aa7](https://github.com/DanCommitsGit/gitlantern/commit/27c1aa70c175adc86ce05994251480fa523a4c37))
* let screen readers read the explanations of git terms ([61f7d68](https://github.com/DanCommitsGit/gitlantern/commit/61f7d680c94a1fef00978581e4a5a69b43705b1e))

## [0.5.0](https://github.com/DanCommitsGit/gitlantern/compare/v0.4.0...v0.5.0) (2026-11-25)


### Features

* add a notifications button to the title bar that lists errors and warnings ([c8be8cf](https://github.com/DanCommitsGit/gitlantern/commit/c8be8cfb97c1a61e380e6ba9da0195ecbfbd9be8))
* add Fetch, Pull and Push buttons to the title bar ([1bf2799](https://github.com/DanCommitsGit/gitlantern/commit/1bf2799d197c6b27af6bd5320734dbe8a471126c))
* choose a light, dark or system theme in settings ([050a7e0](https://github.com/DanCommitsGit/gitlantern/commit/050a7e00154afdf61814f2afd17b85244fe07226))
* close error and warning banners with an X ([25d3cc2](https://github.com/DanCommitsGit/gitlantern/commit/25d3cc2ff12a41194c1cfd8fd24ede74d854493c))
* open the last repository on startup, with a setting to show the welcome screen instead ([2ff4953](https://github.com/DanCommitsGit/gitlantern/commit/2ff4953291c0e54f7cd83c04df8639e819415425))
* show every local branch in the Branches list, not just the current one ([a07f918](https://github.com/DanCommitsGit/gitlantern/commit/a07f918abe0e2ef1b3d8820d2bb4a81464139441))
* warn when recent repositories and trusted programs can't be saved ([a60b5fe](https://github.com/DanCommitsGit/gitlantern/commit/a60b5fe6cb4fbe1f1514ffb22c677aae660b147b))
* warn when your settings can't be opened and the defaults are used ([8f3b2e8](https://github.com/DanCommitsGit/gitlantern/commit/8f3b2e8a4c89ed21ccc31527469dbbc6463d7c80))


### Bug Fixes

* dim the window controls when a dialog is open ([6ea0c9d](https://github.com/DanCommitsGit/gitlantern/commit/6ea0c9d638614720fdb069b5a7ef6cfb2e237970))
* remove a notification when the problem it reports stops, and keep a dismissed banner hidden when it repeats ([a8fb142](https://github.com/DanCommitsGit/gitlantern/commit/a8fb14205e45751c381b096f75f6dcb3e61b727a))
* remove the "Working tree clean" label that looked like a button ([e3389e7](https://github.com/DanCommitsGit/gitlantern/commit/e3389e70c2381bc43781ff9682b04de0b8a644b5))
* show an error when a repository can't be opened instead of doing nothing ([37f3470](https://github.com/DanCommitsGit/gitlantern/commit/37f3470e3de396561c308c313c68e4f0a0f4fcbe))
* show errors from reading the commit history and a commit's files in the notifications list ([ff3a7ee](https://github.com/DanCommitsGit/gitlantern/commit/ff3a7ee1f7e008224ff2259e04202dce9091ade7))
* show the empty last line in staged changes to files named like 2:notes.txt ([96de720](https://github.com/DanCommitsGit/gitlantern/commit/96de72044e842f8e0da282d9158dd3e7b3c472f6))
* show U for new files that aren't staged yet and ! for files with merge conflicts ([f131867](https://github.com/DanCommitsGit/gitlantern/commit/f131867377fb055aea92f643310740a7c4c8a0f9))
* stop the app being clickable while choosing git's location ([4889e5f](https://github.com/DanCommitsGit/gitlantern/commit/4889e5f3337fb0a69a45ea64c4425ad85b601d49))

## [0.4.0](https://github.com/DanCommitsGit/gitlantern/compare/v0.3.0...v0.4.0) (2026-11-18)


### Features

* add a History view with the commit log, graph and commit details ([5015ce1](https://github.com/DanCommitsGit/gitlantern/commit/5015ce113b0e481725ac82f21877e3c1c4e491dc))
* add macOS universal, Windows portable and Linux rpm downloads ([f4e7a5a](https://github.com/DanCommitsGit/gitlantern/commit/f4e7a5a0c995db4109d5fd42b9b51009e38eee45))
* change settings to one scrolling page with a sidebar that jumps to sections ([9ebe98f](https://github.com/DanCommitsGit/gitlantern/commit/9ebe98fc9e7ca8977380c63bbb65df7efe329176))
* check for updates and install them automatically ([9d2aacf](https://github.com/DanCommitsGit/gitlantern/commit/9d2aacfe77de48a218bd5728f26cfb9fa76f4ba3))
* read the commit log, a commit's files and their diffs ([4c88493](https://github.com/DanCommitsGit/gitlantern/commit/4c8849302ef12b91aedad5ce7bad44ee8a5fcbab))


### Bug Fixes

* disable checking for updates in development builds ([240725a](https://github.com/DanCommitsGit/gitlantern/commit/240725a7f34e19f8b5a0cc2cdefeefa47ca2c2be))
* spell the product name GitLantern ([b3bb7c7](https://github.com/DanCommitsGit/gitlantern/commit/b3bb7c71bee08858971c0da90009144d7f9960f3))

## [0.3.0](https://github.com/DanCommitsGit/gitlantern/compare/v0.2.0...v0.3.0) (2026-11-15)


### Features

* add a search box to settings ([adc111c](https://github.com/DanCommitsGit/gitlantern/commit/adc111cf0766353455c4452429ae05410c286db3))
* add a setting to list changed files with checkboxes ([2212aec](https://github.com/DanCommitsGit/gitlantern/commit/2212aeceb27992483ee5a35a6fd78effc4e6fece))
* add a setting to show a command card at each button ([50aa24a](https://github.com/DanCommitsGit/gitlantern/commit/50aa24ac2332fdbd71f2c657260a1a44a2845cf7))
* drop the Part label from half-staged files in the two lists ([8f5290f](https://github.com/DanCommitsGit/gitlantern/commit/8f5290f76b42f3d4305e9ffd91c5625964380be8))
* see a diff side by side or with changed text marked ([23ab01f](https://github.com/DanCommitsGit/gitlantern/commit/23ab01faa707b5240bb8ad0ba04f8eee30404112))
* show a message with an Open logs button when a setting can't be saved ([adc7609](https://github.com/DanCommitsGit/gitlantern/commit/adc7609ba404d408b12337c4b552fb47ad57370c))
* show the empty line after a file's last line break in diffs ([ddca3b8](https://github.com/DanCommitsGit/gitlantern/commit/ddca3b8fb5a53d904301e30695fdb891155e0d7f))
* zoom in with Ctrl+= as well as Ctrl+Plus ([91b8b0c](https://github.com/DanCommitsGit/gitlantern/commit/91b8b0cd5e145d2dbb8000082a21331857373eb5))


### Bug Fixes

* draw icons at Lucide's default stroke width ([e65379d](https://github.com/DanCommitsGit/gitlantern/commit/e65379d4f6d71ae35a67d8abf4c023775aa4a275))
* keep the title bar border visible under the window buttons when zoomed out ([c4f166c](https://github.com/DanCommitsGit/gitlantern/commit/c4f166c9d27317044c0ae9a56e30c34d246ddf1c))
* recover from a damaged or unreadable settings.json or config.json ([6df37ae](https://github.com/DanCommitsGit/gitlantern/commit/6df37ae29335483fd58684ecffedb6936cda064e))
* round the diff view group's end buttons instead of clipping them ([685bc45](https://github.com/DanCommitsGit/gitlantern/commit/685bc4582f13f618f00b0d22d41e37ab383a2007))
* show the whole focus ring on the diff view, Stage all and History buttons ([45c8b45](https://github.com/DanCommitsGit/gitlantern/commit/45c8b451c175b6a9309c6126146b7e4044a67c0a))

## [0.2.0](https://github.com/DanCommitsGit/gitlantern/compare/v0.1.2...v0.2.0) (2026-11-14)


### Features

* commit staged changes with a summary and description ([546949a](https://github.com/DanCommitsGit/gitlantern/commit/546949a56ae90da4a0f1a1ba5faa0ca4b4102060))
* create a repository in a folder that doesn't have one ([1b2cfdc](https://github.com/DanCommitsGit/gitlantern/commit/1b2cfdceda4b72a5290becaa66d03751db774d06))
* explain binary, renamed, large and conflicted files instead of showing an empty diff ([c1111fe](https://github.com/DanCommitsGit/gitlantern/commit/c1111fe69e59492cf27851650fb4daed53167ebc))
* explain git terms when you hover over or focus on them ([9c754fd](https://github.com/DanCommitsGit/gitlantern/commit/9c754fde2d91546dffb86304eb98e979cbb11a82))
* explain how to install or upgrade git when it's missing or too old ([7db2978](https://github.com/DanCommitsGit/gitlantern/commit/7db2978d8f9dc63771fe8e0c4a2450c4066cd149))
* follow the system's light or dark theme ([28c4e0a](https://github.com/DanCommitsGit/gitlantern/commit/28c4e0aae4e301d19b4df3d10e52bc6711aa5dc9))
* merge the title bar into the app's top bar and open at a larger size ([0509bc8](https://github.com/DanCommitsGit/gitlantern/commit/0509bc822af10339e6ce2ac3e3dd7f53e10a51c3))
* open a repository from a folder or your recent list ([6001582](https://github.com/DanCommitsGit/gitlantern/commit/6001582a70bcee803bd1ce2f2e3250db93f4adca))
* pick up edits made outside the app when you return to it ([d8a195f](https://github.com/DanCommitsGit/gitlantern/commit/d8a195f728634c8091d26bb458164c49e0bc2baa))
* say when there's nothing to commit or the repository is empty ([0f08537](https://github.com/DanCommitsGit/gitlantern/commit/0f0853767388e63ba686a0d0a2ad5e78575ec815))
* see every command that ran, with its output ([eee86b9](https://github.com/DanCommitsGit/gitlantern/commit/eee86b981a253c76e1efc7e7f116c30ddfc22aa4))
* see what changed in a file, line by line ([e1171aa](https://github.com/DanCommitsGit/gitlantern/commit/e1171aa33ee7ec9c15848dfe0f8a92eb83e15ba8))
* see your current branch and your unstaged and staged files ([a8b223b](https://github.com/DanCommitsGit/gitlantern/commit/a8b223b18fc6377032c4e83d379c31d093e7b379))
* set your name and email when git doesn't have them ([f6bbcb9](https://github.com/DanCommitsGit/gitlantern/commit/f6bbcb98c1b7aa6a82572c3d06a27187d9b2b2ae))
* show the git command for an action before you click it ([5379477](https://github.com/DanCommitsGit/gitlantern/commit/5379477a9d094de448390eb89b10de1e52a63392))
* stage and unstage files ([b0715e4](https://github.com/DanCommitsGit/gitlantern/commit/b0715e4fb0a7a8d49464bcb3ed650d4f09f2cb28))
* warn before opening a repository that can run programs on your computer ([11876a2](https://github.com/DanCommitsGit/gitlantern/commit/11876a21e2bbdfdbdd4ac7f14044bc9b748247b4))


### Bug Fixes

* title bar overlay height so border doesn't clip ([03c2b94](https://github.com/DanCommitsGit/gitlantern/commit/03c2b949ff48d3fa4a741e0c6e7d173b9de0f58f))
* update Electron to 45.2.3 ([#6](https://github.com/DanCommitsGit/gitlantern/issues/6)) ([2892ba5](https://github.com/DanCommitsGit/gitlantern/commit/2892ba5af6fa87a3a3faf10416f0a1ec6d3805be))

## [0.1.2](https://github.com/DanCommitsGit/gitlantern/compare/v0.1.1...v0.1.2) (2026-11-02)


### Bug Fixes

* keep the macOS app signature valid after flipping fuses ([fa37331](https://github.com/DanCommitsGit/gitlantern/commit/fa37331477df77b0aac129f98dff7f4cbd1895b1))

## [0.1.1](https://github.com/DanCommitsGit/gitlantern/compare/v0.1.0...v0.1.1) (2026-11-02)


### Bug Fixes

* lock down the app window and packaged binary ([b60aaa6](https://github.com/DanCommitsGit/gitlantern/commit/b60aaa638252e96d91b7bab032e0c81ecdbd5a04))
