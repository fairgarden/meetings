import next from 'eslint-config-next/core-web-vitals'
import prettier from 'eslint-config-prettier/flat'
import monolith from '@fairgarden/monolith/eslint'

/** @type {import('eslint').Linter.Config[]} */
const config = [
  // docs/ is its own workspace package and lints itself
  { ignores: ['node_modules/**', 'dist/**', '.next/**', 'docs/**', 'playwright-report/**', 'test-results/**', 'e2e/.data/**'] },
  ...next,
  prettier,
  ...monolith.configs.recommended,
  // Nothing in a test is a component: what is called use… there sets something up.
  { files: ['test/**'], rules: { 'react-hooks/rules-of-hooks': 'off' } },
]

export default config
