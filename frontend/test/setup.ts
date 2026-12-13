import '@testing-library/jest-dom/vitest';
// Gemeinsame Vorbereitung der Tests: nach jedem Test die Seite aufräumen, Speicher des Browsers leeren
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => {
  cleanup();
  localStorage.clear();
  window.location.hash = '';
});
