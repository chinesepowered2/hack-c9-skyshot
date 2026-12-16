import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['dist/**', 'node_modules/**', 'playwright-report/**', 'test-results/**', 'coverage/**'],
  },
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "TSAsExpression:not(TSAsExpression > TSTypeReference > Identifier[name='const'])",
          message: 'No type assertions. Use a type guard or proper typing (as const is allowed).',
        },
        {
          selector: 'TSTypeAssertion',
          message: 'No angle-bracket type assertions. Use a type guard or proper typing.',
        },
        {
          selector: 'TSNonNullExpression',
          message: 'No non-null assertions. Narrow the value instead.',
        },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-definitions': ['error', 'interface'],
      '@typescript-eslint/restrict-template-expressions': [
        'error',
        {
          allowNumber: true,
        },
      ],
    },
  },
  {
    files: ['**/*.js', '**/*.mjs'],
    ...tseslint.configs.disableTypeChecked,
  },
);
