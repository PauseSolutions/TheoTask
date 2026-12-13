// Erweitert die Anfrage um den angemeldeten Zugang (wird in routes/auth.ts gesetzt)
import type { User } from '../../shared/types.ts';

declare global {
  namespace Express {
    interface Request { user: User; token: string }
  }
}
export {};
