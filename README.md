# GitLantern

[![Latest release](https://img.shields.io/github/v/release/DanCommitsGit/gitlantern)](https://github.com/DanCommitsGit/gitlantern/releases/latest) [![CI](https://github.com/DanCommitsGit/gitlantern/actions/workflows/ci.yml/badge.svg)](https://github.com/DanCommitsGit/gitlantern/actions/workflows/ci.yml)

GitLantern is a free, open source git client for Windows, macOS and Linux. It aims to do everything you'd use the git command line for, while staying easy to use if you're new to git.

<picture>
  <source srcset="docs/images/history-dark.png" media="(prefers-color-scheme: dark)" />
  <img src="docs/images/history-light.png" alt="GitLantern's History view, with the commit graph at the top and the selected commit's files and changes below it" />
</picture>

## Features

- See what changed in a file side by side or line by line, and stage or unstage whole files, single hunks or selected lines.
- Browse the History view's commit graph, and compare your branch with any other branch.
- Get back commits lost by a reset, a deleted branch or a force push, and stashes you dropped or popped, from the reflog.
- Create, switch, rename, merge, rebase and delete branches, and manage tags, stashes and remotes from the sidebar.
- Cherry-pick and revert commits, amend the last commit, reword any commit on the current branch, squash a commit into the one before it, drop a commit, and squash a branch into another.
- Resolve merge conflicts by choosing a side for each conflicting block.
- Clone from a URL, and fetch, pull and push from the toolbar. With several remotes, the arrows beside Fetch, Pull and Push choose which one to use once, and a branch's right-click menu chooses the remotes it pulls from and pushes to.
- Open a repository you recently opened in VS Code, Visual Studio, Android Studio, IntelliJ IDEA or GitHub Desktop without finding its folder again.
- See the git command behind each button, and every command that ran, by turning on the command card or command bar in Settings.
- Hover over a git term, such as "staged" or "ahead", to see what it means. You can turn this off in Settings.
- GitLantern includes git, so you don't have to install it first.

## Download

Download GitLantern from the [releases page](https://github.com/DanCommitsGit/gitlantern/releases). Pick the file for your computer:

| Computer                           | File                                |
| ---------------------------------- | ----------------------------------- |
| Windows                            | `gitlantern-<version>-setup.exe`    |
| Windows, portable                  | `gitlantern-<version>-portable.exe` |
| Mac with Apple silicon             | `gitlantern-<version>-arm64.dmg`    |
| Mac with an Intel chip             | `gitlantern-<version>-x64.dmg`      |
| Linux: Debian or Ubuntu            | `gitlantern_<version>_amd64.deb`    |
| Linux: Fedora or openSUSE          | `gitlantern-<version>.x86_64.rpm`   |
| Linux, portable (any distribution) | `gitlantern-<version>.AppImage`     |

GitLantern's downloads aren't signed yet, so Windows and macOS warn you the first time you open GitLantern.

- On Windows, if SmartScreen says "Windows protected your PC", choose More info, then Run anyway.
- On macOS, if a message says Apple can't check GitLantern for malicious software, choose Done. Then open System Settings > Privacy & Security, scroll to Security, and choose Open Anyway.

## Status

GitLantern is in early development. Expect missing features and bugs.

## Get help

Report bugs and ask for features in [GitHub Issues](https://github.com/DanCommitsGit/gitlantern/issues).

## Build from source

You need Node.js 24 and git.

```bash
git clone https://github.com/DanCommitsGit/gitlantern.git
cd gitlantern
npm install
npm run build:win
```

On macOS or Linux, use `npm run build:mac` or `npm run build:linux` instead. The built files are written to `dist/`.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

GitLantern is licensed under the [MIT License](LICENSE). GitLantern includes git, which is licensed separately, mainly under the GNU GPL version 2. The licenses of everything GitLantern includes are under Open source notices in About GitLantern.
