import type { UserDoc } from '../models/User.js';

declare global {
  namespace Express {
    interface Request {
      /** Set by requireAuth – only use in routes behind that middleware. */
      user: UserDoc;
      /** String form of req.user._id, set by requireAuth. */
      userId: string;
      /** Correlation ID assigned by requestLogger middleware. */
      requestId: string;
    }
  }
}

export {};
