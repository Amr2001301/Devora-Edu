import type { NextRequest } from 'next/server';
import { isProxyAllowed } from '@/server/bff-rules';
import { csrfOk, deny } from '@/server/handlers';
import { callAuthed, respond } from '@/server/upstream';

type Ctx = { params: Promise<{ path: string[] }> };

/** Generic authenticated proxy to allow-listed API routes. Tokens never reach the browser. */
async function handle(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params;
  if (!isProxyAllowed(path)) return deny('NOT_FOUND', 404);
  if (!csrfOk(req)) return deny();
  const body = req.method === 'GET' ? undefined : await req.text();
  if (body && body.length > 65_536) return deny('VALIDATION_FAILED', 413);
  const query = req.nextUrl.search;
  return respond(await callAuthed(req, req.method, `${path.join('/')}${query}`, body || undefined));
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;
