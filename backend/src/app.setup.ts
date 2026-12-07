import { ValidationPipe, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/**
 * Applies the HTTP setup shared by the server and the e2e tests:
 * the /api prefix, CORS for the web app only, strict request validation, and Swagger outside production.
 */
export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService);

  // Every API route lives under /api
  app.setGlobalPrefix('api');

  // Only the React app's origin may call the API from a browser
  app.enableCors({ origin: config.getOrThrow<string>('CORS_ORIGIN') });

  // Reject unknown fields and coerce types, so the DTOs define exactly what the API accepts
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));

  // The interactive API docs are for development. They are not served in production.
  if (config.getOrThrow<string>('NODE_ENV') !== 'production') {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle('HRMS API').setVersion('0.1.0').addBearerAuth().build(),
    );
    SwaggerModule.setup('api/docs', app, document);
  }
}
