import { randomBytes } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getOptionsToken } from '@nestjs/throttler';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

// Sign-in attempts allowed per minute in this suite only
const LIMIT = 3;

describe('login rate limit (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(getOptionsToken())
      .useValue({ throttlers: [{ name: 'login', ttl: 60_000, limit: LIMIT }] })
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers 429 once a client uses up its sign-in attempts for the minute', async () => {
    // An account that does not exist, so no real user is involved. Each failure gets the same 401 as a wrong password.
    const attempt = () =>
      request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ identifier: 'nobody', password: randomBytes(16).toString('base64url') });

    for (let i = 0; i < LIMIT; i++) {
      await attempt().expect(401);
    }
    await attempt().expect(429);
  });

  it('does not apply the login limit to other routes', async () => {
    // Health is public and unthrottled, so it still answers after the login limit is used up
    await request(app.getHttpServer()).get('/api/health').expect(200);
  });
});
