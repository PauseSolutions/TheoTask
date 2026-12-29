// Code-Prüfung: findet ungenutzte Namen, Hook-Fehler und typische Fehler. Typen prüft TypeScript selbst (npm run typecheck).
// Aufruf: npm run lint (im Hauptordner). Läuft auch in scripts/check.sh.
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import react from 'eslint-plugin-react';
import hooks from 'eslint-plugin-react-hooks';

export default tseslint.config(
  { ignores: ['**/node_modules/**', 'frontend/dist/**', 'screenshots/**', 'frontend/public/**', 'desktop/dist/**', 'desktop/build/**', 'desktop/.cache/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off', // Antworten der Schnittstelle heißen bewusst Json (siehe api.ts, test/helpers.ts)
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }],
      'no-control-regex': 'off', // \x00-\x1f in Dateinamen-Filtern ist Absicht
      '@typescript-eslint/no-namespace': 'off', // express.d.ts erweitert die Anfrage
    },
  },
  {
    files: ['desktop/**/*.{cjs,mjs}'],
    languageOptions: { globals: { ...globals.node } },
    rules: { '@typescript-eslint/no-require-imports': 'off' }, // .cjs-Dateien (Electron) nutzen require
  },
  {
    files: ['backend/**/*.ts'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } }, // Browser-Code steckt in den Layout-Tests (page.evaluate)
  },
  {
    files: ['frontend/**/*.{ts,tsx}'],
    plugins: { react, 'react-hooks': hooks },
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'react/jsx-uses-vars': 'error',
      'react/jsx-uses-react': 'error',
    },
  },
);
