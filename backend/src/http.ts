// Kleine Helfer für alle Schnittstellen
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { oneOf, RUBRIC_ICONS } from './validate.ts';
import type { Role } from '../../shared/types.ts';

// Fängt Fehler in async-Schnittstellen und gibt sie an die Fehlerbehandlung weiter
export const wrap = (fn: (req: Request, res: Response, next: NextFunction) => unknown): RequestHandler => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};
export const bad = (res: Response, msg = 'Ungültige Eingabe.') => res.status(400).json({ error: msg });
export const notFound = (res: Response) => res.status(404).json({ error: 'Nicht gefunden.' });
export const cleanName = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() && v.trim().length <= 80 ? v.trim() : undefined);
export const icon = (v: unknown): string | undefined => (typeof v === 'string' && RUBRIC_ICONS.includes(v) ? v : undefined);
export const ROLES = oneOf<Role>('Ältester', 'DAG', 'Verkündiger');
