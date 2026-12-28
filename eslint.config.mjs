import { defineConfig } from 'eslint/config'
import tseslint from '@electron-toolkit/eslint-config-ts'
import eslintConfigPrettier from '@electron-toolkit/eslint-config-prettier'
import eslintPluginReact from 'eslint-plugin-react'
import eslintPluginReactHooks from 'eslint-plugin-react-hooks'
import eslintPluginReactRefresh from 'eslint-plugin-react-refresh'

// Menu items, list rows, and checkbox or radio labels. esquery misreads "> A > B" inside :has(), so each step
// down has its own :has().
const ROW_ELEMENTS = [
    'JSXElement:has(> JSXOpeningElement:has(> JSXMemberExpression:has(> JSXIdentifier.property[name=/^(Item|CheckboxItem|RadioItem|SubmenuTrigger)$/])))',
    "JSXElement:has(> JSXOpeningElement:has(> JSXAttribute[name.name='className']:has(:matches(Literal[value=/(^|\\s)(menu-item|list-row-select)(\\s|$)/], TemplateElement[value.raw=/(^|\\s)(menu-item|list-row-select)(\\s|$)/]))))",
    "JSXElement:has(> JSXOpeningElement[name.name='label']):has(> JSXElement:has(> JSXOpeningElement:has(> JSXAttribute[name.name='type'][value.value=/^(checkbox|radio)$/])))"
]
// Text written as is or in a variable, except `children` and `icon`, which hold elements.
const BARE_TEXT = [
    '> JSXText[value=/\\S/]',
    '> JSXExpressionContainer > :matches(Identifier[name!=/^(children|icon)$/], MemberExpression, ConditionalExpression[consequent.type=/Literal|Identifier/], TemplateLiteral)'
]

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
                ...ROW_ELEMENTS.flatMap((row) =>
                    BARE_TEXT.map((bareText) => ({
                        selector: `${row} ${bareText}`,
                        message:
                            'Wrap the text in <span className="centered-label">, or "centered-text" if it may wrap, so it is centered in the row.'
                    }))
                ),
                ...ROW_ELEMENTS.map((row) => ({
                    selector: `${row} > JSXElement > JSXOpeningElement > JSXAttribute[name.name='className'] Literal[value=/(^|\\s)truncate(\\s|$)/]`,
                    message: 'Use "centered-label" instead of "truncate", so the text is centered in the row.'
                })),
                {
                    selector:
                        "JSXElement:has(> JSXOpeningElement:has(> JSXMemberExpression:has(> JSXIdentifier.property[name='Trigger'])):not(:has(Literal[value=/centered-text/]))) > JSXExpressionContainer > MemberExpression[property.name='label']",
                    message:
                        'Add "centered-text" to the trigger, or wrap the text in <span className="centered-label">, so it is centered.'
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
