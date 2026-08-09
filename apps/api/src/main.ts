import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

// Prisma BigInt fields (quotaUnits, etc.) must serialize in JSON responses
(BigInt.prototype as unknown as { toJSON: () => string }).toJSON = function toJSON() {
  return this.toString();
};

function requireJwtSecret() {
  const secret = process.env.JWT_SECRET || '';
  const isProd = process.env.NODE_ENV === 'production';
  const weak = !secret || secret === 'dev-secret-change-me' || secret === 'change-me-in-production';
  if (isProd && !secret) {
    throw new Error('JWT_SECRET must be set in production');
  }
  if (isProd && weak) {
    // Do not crash-loop upgrades from older .env.example defaults (causes Caddy 502).
    // eslint-disable-next-line no-console
    console.warn(
      '[security] JWT_SECRET is weak or default — set a long random value and restart. Continuing boot so the panel stays reachable.',
    );
  }
  return secret || 'dev-secret-change-me';
}

async function bootstrap() {
  requireJwtSecret();

  const app = await NestFactory.create(AppModule, { rawBody: true });

  const origins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const derived = [
    process.env.PUBLIC_WEB_URL,
    process.env.STOREFRONT_URL,
    process.env.STOREFRONT_PUBLIC_URL,
    process.env.ADMIN_PUBLIC_URL,
    process.env.PUBLIC_BASE_URL,
  ]
    .filter(Boolean)
    .map((u) => {
      try {
        return new URL(String(u)).origin;
      } catch {
        return String(u);
      }
    });
  const allowlist = [...new Set([...origins, ...derived])];
  // Never return origin:false — that breaks browser admin after panel update when env URLs are incomplete.
  app.enableCors({
    origin: allowlist.length ? allowlist : true,
    credentials: true,
  });

  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  const enableSwagger =
    process.env.ENABLE_SWAGGER === 'true' || process.env.NODE_ENV !== 'production';
  if (enableSwagger) {
    const config = new DocumentBuilder()
      .setTitle('NeoStore API')
      .setDescription('Self-hosted Marketplace Platform API')
      .setVersion('0.5.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));
  }

  const port = Number(process.env.PORT || 4100);
  await app.listen(port);
  // eslint-disable-next-line no-console
  console.log(`NeoStore API listening on :${port}`);
}

bootstrap();
