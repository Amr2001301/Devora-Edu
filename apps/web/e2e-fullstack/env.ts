/** Where the full-stack suite runs. Shared by playwright.fullstack.config.ts and the tests. */
const WEB_PORT = Number(process.env.FULLSTACK_WEB_PORT ?? 3200);
const API_PORT = Number(process.env.FULLSTACK_API_PORT ?? 4100);

export const FULLSTACK = {
  apiPort: API_PORT,
  webPort: WEB_PORT,
  api: `http://localhost:${API_PORT}`,
  web: `http://localhost:${WEB_PORT}`,
  databaseUrl: process.env.FULLSTACK_DATABASE_URL ?? 'postgresql://devora:devora@localhost:5432/devora_edu_fullstack',
};
