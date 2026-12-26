// Vitest setup file. In tests, a git command that opens an editor fails at once instead of waiting in vi, unless an
// editor was chosen. Git reads EDITOR after GIT_EDITOR, core.editor and VISUAL, so a test can still choose one there.

delete process.env['GIT_EDITOR']
delete process.env['GIT_SEQUENCE_EDITOR']
delete process.env['VISUAL']
process.env['EDITOR'] = 'false'
