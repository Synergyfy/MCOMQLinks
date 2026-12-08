import 'dotenv/config';
import * as express from 'express';
import { NestFactory, Reflector } from '@nestjs/core';
import {
  Logger,
  ValidationPipe,
  ClassSerializerInterceptor,
  INestApplication,
} from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './filters/all-exceptions.filter';
import { LoggingInterceptor } from './interceptors/logging.interceptor';
import { MetricsService } from './observability/metrics.service';
import {
  requestContextMiddleware,
  securityHeadersMiddleware,
} from './observability/http.middleware';

function assertProductionSecrets(): void {
  if (process.env.NODE_ENV !== 'production') return;
  const secret = process.env.JWT_SECRET || '';
  const unsafe =
    !secret ||
    secret.length < 32 ||
    /change-me|changeme|dev-only|local-mcom-links|insecure/i.test(secret);
  if (unsafe) {
    throw new Error(
      'Refusing to start in production with a missing or weak JWT_SECRET',
    );
  }
  if (!process.env.MCOM_CLIENT_SECRET) {
    // eslint-disable-next-line no-console
    console.warn(
      'WARNING: MCOM_CLIENT_SECRET is not set; Central Hub SSO will fail.',
    );
  }
}

function corsOrigins(): string[] {
  const configured = (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  const defaults = [
    process.env.WEB_PUBLIC_URL,
    'http://localhost:6004',
    'http://127.0.0.1:6004',
  ].filter(Boolean) as string[];
  return Array.from(new Set([...configured, ...defaults]));
}

// 1. Shared Configuration Function
export function configureApp(app: INestApplication) {
  assertProductionSecrets();

  // Correlation + baseline headers run before every other middleware.
  app.use(requestContextMiddleware);
  app.use(securityHeadersMiddleware);

  // Global exception handling & HTTP logging
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(
    new LoggingInterceptor(
      app.get(MetricsService, { strict: false }) as MetricsService,
    ),
  );

  // Reverse proxy support (Vercel, load balancers). Set TRUST_PROXY_HOPS=0 when
  // the app is directly exposed and must not trust forwarded headers.
  const adapter = app.getHttpAdapter().getInstance();
  const hops = Number(process.env.TRUST_PROXY_HOPS ?? 1);
  if (Number.isFinite(hops) && hops > 0 && adapter?.set) {
    adapter.set('trust proxy', hops);
  }

  // Body parsing: the MCOM webhook endpoints must receive the raw body buffer
  // so their HMAC signatures can be verified; every other route uses standard
  // JSON. (Nest's default body parser is disabled so we control this per route.)
  const bodyLimit = process.env.BODY_LIMIT || '1mb';
  app.use((req: any, res: any, next: any) => {
    const isRawWebhook =
      req.url &&
      (req.url.startsWith('/api/v1/mcom/webhook') ||
        req.url.startsWith('/webhooks/'));
    if (isRawWebhook) {
      express.raw({ type: 'application/json', limit: bodyLimit })(
        req,
        res,
        next,
      );
    } else {
      express.json({ limit: bodyLimit })(req, res, next);
    }
  });

  // Normalization: collapse multiple slashes (e.g. //auth/login -> /auth/login)
  app.use((req: any, res: any, next: any) => {
    if (req.url && req.url.includes('//')) {
      req.url = req.url.replace(/\/\/+/g, '/');
    }
    next();
  });

  // CORS: explicit allowlist, never reflect arbitrary origins with credentials.
  const allowedOrigins = corsOrigins();
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (error: Error | null, allow?: boolean) => void,
    ) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      const isLocalDev =
        process.env.NODE_ENV !== 'production' &&
        /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);
      if (allowedOrigins.includes(origin) || isLocalDev) {
        callback(null, true);
        return;
      }
      // Do not throw here: a 500 is noisier and easier to fingerprint. Simply
      // omit the CORS headers so the browser blocks the response.
      callback(null, false);
    },
    credentials: true,
  });

  // Validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // Serialization
  app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));

  // Swagger: public docs are useful in development and staging, but should not
  // be exposed by default in production.
  if (
    process.env.NODE_ENV === 'production' &&
    process.env.ENABLE_API_DOCS !== 'true'
  ) {
    return;
  }

  const config = new DocumentBuilder()
    .setTitle('MCOMLINKS API')
    .setDescription(
      'The MCOMLINKS Backend API for Rotator and Management Platform',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api-docs', app, document, {
    customfavIcon:
      'https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.11.0/favicon-16x16.png',
    customCssUrl:
      'https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.11.0/swagger-ui.min.css',
    customJs: [
      'https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.11.0/swagger-ui-bundle.min.js',
      'https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.11.0/swagger-ui-standalone-preset.min.js',
    ],
    swaggerOptions: {
      persistAuthorization: true,
    },
  });
}

// 2. Local Development Bootstrap
if (require.main === module) {
  const bootstrap = async () => {
    const logger = new Logger('Bootstrap');
    const app = await NestFactory.create(AppModule, {
      logger: ['error', 'warn', 'log', 'debug', 'verbose'],
      bodyParser: false,
    });

    configureApp(app);

    const port = process.env.PORT || 3000;
    await app.listen(port);
    logger.log(`Application is running on: http://localhost:${port}`);
    logger.log(`Swagger documentation: http://localhost:${port}/api-docs`);
  };
  void bootstrap();
}

// 3. Vercel Serverless Handler
let cachedApp: any;

export default async (req: unknown, res: unknown) => {
  if (!cachedApp) {
    const app = await NestFactory.create(AppModule, { bodyParser: false });
    configureApp(app);
    await app.init();
    cachedApp = app.getHttpAdapter().getInstance() as unknown;
  }
  return (cachedApp as (req: unknown, res: unknown) => Promise<unknown>)(
    req,
    res,
  );
};
