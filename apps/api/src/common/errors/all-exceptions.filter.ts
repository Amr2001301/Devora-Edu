import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { Prisma } from '@prisma/client';
import type { Request, Response } from 'express';
import { translateError, type ApiErrorBody, type Locale } from '@devora/shared';
import { AppException, Errors } from './errors';

function pickLocale(req: Request): Locale {
  const header = (req.headers['accept-language'] ?? '').toString().toLowerCase();
  return header.startsWith('en') ? 'en' : 'ar';
}

/** Maps every thrown value to `{ code, message, details? }`. Never leaks internals. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();
    const appError = this.toAppException(exception);
    const body: ApiErrorBody = {
      code: appError.code,
      message: translateError(appError.code, pickLocale(req)),
      ...(appError.details !== undefined ? { details: appError.details } : {}),
    };
    res.status(appError.status).json(body);
  }

  private toAppException(exception: unknown): AppException {
    if (exception instanceof AppException) return exception;
    if (exception instanceof ThrottlerException) return Errors.rateLimited();
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2025') return Errors.notFound();
      if (exception.code === 'P2002') return Errors.conflict();
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      if (status === HttpStatus.NOT_FOUND) return Errors.notFound();
      if (status === HttpStatus.PAYLOAD_TOO_LARGE || status === HttpStatus.BAD_REQUEST) return Errors.validation();
    }
    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    return Errors.internal();
  }
}
