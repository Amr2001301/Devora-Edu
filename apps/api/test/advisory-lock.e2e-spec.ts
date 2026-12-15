import { INestApplication } from '@nestjs/common';
import { runExclusive } from '../src/common/jobs/advisory-lock';
import { createApp, prismaOf } from './helpers';

describe('advisory lock for scheduled jobs', () => {
  let app: INestApplication;
  beforeAll(async () => (app = await createApp()));
  afterAll(() => app.close());

  it('runs a job on only one instance at a time', async () => {
    let runs = 0;
    const job = () => runExclusive(prismaOf(app), 'e2e-job', async () => {
      runs += 1;
      await new Promise((r) => setTimeout(r, 300));
      return 'done';
    });
    const results = await Promise.all([job(), job(), job()]);
    expect(runs).toBe(1);
    expect(results.filter((r) => r.ran)).toHaveLength(1);
    // Lock is released afterwards.
    expect((await job()).ran).toBe(true);
  });
});
