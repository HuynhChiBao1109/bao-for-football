// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'src/lib/assetRegistry.ts'],
  },
  {
    // The React Compiler is off in this app (app.json). These rules only
    // serve it, and they reject React Native's Animated values kept in refs
    // and the socket code shared with the web app.
    rules: {
      'react-hooks/refs': 'off',
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/preserve-manual-memoization': 'off',
    },
  },
  {
    // Copies of apps/web files: kept identical to the web, so style rules stay quiet.
    files: ['src/types/**', 'src/enums/**', 'src/hooks/**', 'src/lib/**', 'src/onboarding/*.ts', 'src/tutorial/tutorial*.ts'],
    rules: {
      '@typescript-eslint/array-type': 'off',
      '@typescript-eslint/no-redeclare': 'off',
    },
  },
]);
