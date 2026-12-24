import { defineConfig } from 'eslint/config'
import tseslint from '@electron-toolkit/eslint-config-ts'
import eslintConfigPrettier from '@electron-toolkit/eslint-config-prettier'
import eslintPluginReact from 'eslint-plugin-react'
import eslintPluginReactHooks from 'eslint-plugin-react-hooks'
import eslintPluginReactRefresh from 'eslint-plugin-react-refresh'

export default defineConfig(
    { ignores: ['**/node_modules', '**/dist', '**/out', '.claude/worktrees'] },
    tseslint.configs.recommended,
    eslintPluginReact.configs.flat.recommended,
    eslintPluginReact.configs.flat['jsx-runtime'],
    {
        settings: {
            react: {
                version: 'detect'
            }
        }
    },
    {
        files: ['**/*.{ts,tsx}'],
        plugins: {
            'react-hooks': eslintPluginReactHooks,
            'react-refresh': eslintPluginReactRefresh
        },
        rules: {
            ...eslintPluginReactHooks.configs.recommended.rules,
            ...eslintPluginReactRefresh.configs.vite.rules,
            'no-restricted-imports': [
                'error',
                {
                    paths: [
                        {
                            name: 'electron-log',
                            message:
                                'Use electron-log/node. The other entries register IPC listeners that skip the origin check.'
                        }
                    ],
                    patterns: [
                        {
                            group: ['electron-log/*', '!electron-log/node'],
                            message:
                                'Use electron-log/node. The other entries register IPC listeners that skip the origin check.'
                        }
                    ]
                }
            ],
            'no-restricted-syntax': [
                'error',
                {
                    selector:
                        "JSXElement:has(> JSXOpeningElement:has(> JSXAttribute[name.name='className']:has(:matches(Literal[value=/(^|\\s)button(\\s|$)/], TemplateElement[value.raw=/(^|\\s)button(\\s|$)/])))):has(> JSXElement):has(> JSXText[value=/\\S/])",
                    message:
                        'Wrap the text in <span className="centered-label"> so it is centered on the icon beside it.'
                },
                {
                    selector: "JSXOpeningElement > JSXMemberExpression[property.name='Positioner']",
                    message:
                        'Use the positioner from components/popup-positioners, which keeps the popup inside the window.'
                }
            ]
        }
    },
    {
        files: ['src/renderer/src/components/popup-positioners.tsx'],
        rules: { 'no-restricted-syntax': 'off' }
    },
    eslintConfigPrettier
)
