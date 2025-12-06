import { Request, Response, NextFunction } from "express";

/**
 * Async handler wrapper to catch errors from async route handlers
 * This ensures that any unhandled promise rejections in async route handlers
 * are properly caught and passed to Express error handler
 */
export const asyncHandler = (
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void> | void
) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

