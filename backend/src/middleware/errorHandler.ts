import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';

export class AppError extends Error {
  public statusCode: number;
  public details?: unknown;

  constructor(message: string, statusCode = 500, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export function errorHandler(
  err: Error | AppError,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const isZod = err?.name === 'ZodError' && Array.isArray((err as any).issues);
  const statusCode = err instanceof AppError ? err.statusCode : isZod ? 400 : 500;
  const message = isZod
    ? (err as any).issues.map((i: any) => i.message).join('; ')
    : err.message || 'Internal Server Error';

  console.error(`[ERROR] ${statusCode} - ${message}`);
  if (statusCode === 500 && err.stack) {
    console.error(err.stack);
  }

  res.status(statusCode).json({
    success: false,
    error: message,
    details: err instanceof AppError ? err.details : isZod ? (err as any).issues : undefined,
    stack: env.NODE_ENV === 'development' ? err.stack : undefined,
  });
}
