// Code-Prüfung: findet ungenutzte oder nicht definierte Namen, Hook-Fehler und typische Tippfehler.
// Aufruf: npm run lint (im Hauptordner). Läuft auch in scripts/check.sh.
import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';
import hooks from 'eslint-plugin-react-hooks';

export default [
  { ignores: ['**/node_modules/**', 'frontend/dist/**', 'screenshots/**'] },
  js.configs.recommended,
  {
    files: ['backend/**/*.js'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...globals.node, ...globals.browser } },
    // \x00-\x1f in Dateinamen-Filtern ist Absicht
    rules: { 'no-control-regex': 'off' },
  },
  {
    files: ['frontend/**/*.{js,jsx}'],
    plugins: { react, 'react-hooks': hooks },
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', parserOptions: { ecmaFeatures: { jsx: true } }, globals: { ...globals.browser } },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'react/jsx-uses-vars': 'error',
      'react/jsx-uses-react': 'error',
      'no-control-regex': 'off',
    },
  },
];
