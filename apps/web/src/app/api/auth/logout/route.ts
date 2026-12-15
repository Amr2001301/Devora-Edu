import { NextResponse, type NextRequest } from 'next/server';
import { csrfOk, deny } from '@/server/handlers';
import { callAuthed, clearSessionCookies } from '@/server/upstream';

/** Revokes the API session (best effort) and always clears the cookies. */
export async function POST(req: NextRequest) {
  if (!csrfOk(req)) return deny();
  await callAuthed(req, 'POST', 'auth/logout').catch(() => undefined);
  const res = new NextResponse(null, { status: 204 });
  clearSessionCookies(res);
  return res;
}
