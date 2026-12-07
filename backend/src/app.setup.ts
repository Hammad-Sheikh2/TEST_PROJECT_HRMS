import { ValidationPipe, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';

/**
 * Applies the HTTP setup shared by the server and the e2e tests:
 * the /api prefix, CORS for the web app only, strict request validation, and Swagger outside production.
 */
export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService);
  const isProduction = config.getOrThrow<string>('NODE_ENV') === 'production';

  // Security headers (HSTS, nosniff, frame and referrer policies). The strict content policy applies in production;
  // Swagger UI needs inline scripts, so it is switched off in development.
  app.use(helmet({ contentSecurityPolicy: isProduction }));

  // Every API route lives under /api
  app.setGlobalPrefix('api');

  // Only the React app's origin may call the API from a browser
  app.enableCors({ origin: config.getOrThrow<string>('CORS_ORIGIN') });

  // Reject unknown fields and coerce types, so the DTOs define exactly what the API accepts
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));

  // The interactive API docs are for development. They are not served in production.
  if (!isProduction) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle('HRMS API').setVersion('0.1.0').addBearerAuth().build(),
    );
    SwaggerModule.setup('api/docs', app, document);
  }
}
