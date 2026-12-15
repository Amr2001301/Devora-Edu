import { INestApplication } from '@nestjs/common';
import { api, createApp } from './helpers';

describe('rate limiting', () => {
  let app: INestApplication;

  beforeAll(async () => {
    // This file gets its own module registry, so the env cache starts empty here.
    process.env.AUTH_RATE_LIMIT_PER_MINUTE = '3';
    app = await createApp();
  });
  afterAll(() => app.close());

  it('throttles sensitive auth endpoints per client', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) {
      const res = await api(app).post('/auth/login').send({ identifier: 'nobody@x.test', password: 'whatever123' });
      statuses.push(res.status);
      if (res.status === 429) expect(res.body.code).toBe('RATE_LIMITED');
    }
    expect(statuses.slice(0, 3)).toEqual([401, 401, 401]);
    expect(statuses.slice(3)).toEqual([429, 429]);
  });
});
