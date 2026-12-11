// Kleine Helfer für alle Schnittstellen
import { oneOf, RUBRIC_ICONS } from './validate.js';

export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
export const bad = (res, msg = 'Ungültige Eingabe.') => res.status(400).json({ error: msg });
export const notFound = (res) => res.status(404).json({ error: 'Nicht gefunden.' });
export const cleanName = (v) => (typeof v === 'string' && v.trim() && v.trim().length <= 80 ? v.trim() : undefined);
export const icon = (v) => (RUBRIC_ICONS.includes(v) ? v : undefined);
export const ROLES = oneOf('Ältester', 'DAG', 'Verkündiger');
