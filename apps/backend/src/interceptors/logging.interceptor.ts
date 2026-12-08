import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { MetricsService } from '../observability/metrics.service';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  constructor(private readonly metrics?: MetricsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const response = context.switchToHttp().getResponse();
    const method = request.method;
    const path = request.route?.path || request.path || request.url;
    const requestId = request.requestId || request.id;
    const started = Date.now();

    return next.handle().pipe(
      finalize(() => {
        const durationMs = Date.now() - started;
        const status = response.statusCode ?? 500;
        const route = `${method} ${path}`;

        this.metrics?.inc('http_requests_total', {
          method,
          route,
          status,
        });
        this.metrics?.observe(
          'http_request_duration_ms',
          { method, route },
          durationMs,
        );

        // Structured single-line JSON is friendly to log collectors while
        // remaining readable in local development.
        this.logger.log(
          JSON.stringify({
            event: 'http_request',
            requestId,
            method,
            path,
            status,
            durationMs,
          }),
        );
      }),
    );
  }
}
