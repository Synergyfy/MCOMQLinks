import {
  Controller,
  Get,
  Headers,
  Res,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { MetricsService } from './metrics.service';

@ApiTags('Observability')
@Controller()
export class ObservabilityController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly metrics: MetricsService,
  ) {}

  @Get('health/live')
  @ApiOperation({ summary: 'Liveness probe' })
  live() {
    return { status: 'ok', uptimeSeconds: Math.round(process.uptime()) };
  }

  @Get('health')
  @ApiOperation({ summary: 'Readiness probe including database connectivity' })
  async health() {
    const started = Date.now();
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return {
        status: 'ok',
        checks: {
          database: { status: 'ok', latencyMs: Date.now() - started },
        },
        uptimeSeconds: Math.round(process.uptime()),
        version: process.env.APP_VERSION || '1.0.0',
        environment: process.env.NODE_ENV || 'development',
      };
    } catch (error) {
      throw new ServiceUnavailableException({
        status: 'error',
        checks: {
          database: {
            status: 'error',
            latencyMs: Date.now() - started,
            message: 'Database check failed',
          },
        },
      });
    }
  }

  @Get('health/ready')
  @ApiOperation({ summary: 'Readiness probe including database connectivity' })
  ready() {
    return this.health();
  }

  @Get('metrics')
  @ApiOperation({ summary: 'Prometheus-compatible metrics' })
  metricsEndpoint(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-metrics-token') headerToken: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const expected = process.env.METRICS_TOKEN;
    if (expected) {
      const bearer = authorization?.startsWith('Bearer ')
        ? authorization.slice(7)
        : undefined;
      if (bearer !== expected && headerToken !== expected) {
        throw new UnauthorizedException('Invalid metrics token');
      }
    }
    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return this.metrics.render();
  }
}
