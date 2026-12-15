import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { runWithContext } from './tenant-context';

/** Opens an empty per-request context. The auth guard fills centerId/userId after checks. */
@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction): void {
    runWithContext({ ip: req.ip }, () => next());
  }
}
