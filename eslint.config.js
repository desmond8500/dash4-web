import vue from 'eslint-plugin-vue'
import tseslint from 'typescript-eslint'

/** Erreurs probables seulement (la mise en forme n'est pas contrôlée) ; les types sont vérifiés par `vue-tsc`. */
export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'public', 'android', 'test-results', 'playwright-report'] },
  ...tseslint.configs.recommended,
  ...vue.configs['flat/essential'],
  { files: ['**/*.vue'], languageOptions: { parserOptions: { parser: tseslint.parser } } },
  {
    rules: {
      'vue/multi-word-component-names': 'off',
      // `props.id` et une variable `id` cohabitent sans risque dans `<script setup>`
      'vue/no-dupe-keys': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none', ignoreRestSiblings: true }],
      'no-debugger': 'error',
      eqeqeq: ['error', 'smart'],
    },
  },
)
