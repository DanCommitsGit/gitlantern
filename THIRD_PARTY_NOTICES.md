# Third-party notices

GitLantern is licensed under the [MIT License](LICENSE). It includes git and the programs that come with git, which are not covered by that license. Each keeps its own license.

## Git and its programs

The included git is the dugite-native v2.56.1 build. It contains:

- Git 2.56.1, licensed under the GNU General Public License version 2.
- Git LFS 3.8.1 and Git Credential Manager.
- Libraries and programs that git uses, such as curl, OpenSSL, OpenSSH and zlib.
- On Windows, the MSYS2 runtime and Unix tools from Git for Windows' MinGit, such as `sh`, `grep` and `diff`.

The license texts are in the app's `resources` folder, under `app.asar.unpacked/node_modules/dugite/git`. Git's license is `LICENSE.txt` there. On Windows, the others are in `ucrt64/share/licenses`, `usr/share/licenses` and `ucrt64/doc`.

## Source code

The source for the included git is available here:

- [dugite-native v2.56.1](https://github.com/desktop/dugite-native/tree/v2.56.1), which contains the scripts that build it.
- [Git v2.56.1](https://github.com/git/git/tree/v2.56.1).
- [Git for Windows v2.56.1.windows.1](https://github.com/git-for-windows/git/tree/v2.56.1.windows.1), the source of the Windows build.
- [Git LFS v3.8.1](https://github.com/git-lfs/git-lfs/tree/v3.8.1).

If you can't get the source from these links, the maintainers will provide it. For at least three years after a GitLantern version was last offered for download, they will give anyone a complete copy of the source code of the GPL- or LGPL-licensed programs in that version, for no more than the cost of providing it. To ask for it, open an issue at <https://github.com/DanCommitsGit/gitlantern/issues>.
