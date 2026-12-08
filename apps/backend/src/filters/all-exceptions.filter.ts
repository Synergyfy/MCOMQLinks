import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'An unexpected error occurred';
    let error = 'Internal Server Error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') {
        message = res;
      } else if (typeof res === 'object' && res !== null) {
        message = (res as any).message || message;
        error = (res as any).error || error;
      }
    } else if (exception instanceof Error) {
      // Never leak internal error details (Prisma constraints, stack traces,
      // DB errors) to the client; log them server-side only.
      this.logger.error(
        `Unhandled exception on ${request.method} ${request.url}`,
        exception.stack,
      );
    }

    const requestId = (request as any).requestId ?? (request as any).id;
    if (status >= 500) {
      this.logger.error(
        JSON.stringify({
          event: 'http_error',
          requestId,
          method: request.method,
          path: request.path,
          status,
          message,
        }),
      );
    }

    response.status(status).json({
      statusCode: status,
      error,
      message,
      path: request.path,
      requestId,
      timestamp: new Date().toISOString(),
    });
  }
}
