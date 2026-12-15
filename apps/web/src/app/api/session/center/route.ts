import { NextResponse, type NextRequest } from 'next/server';
import { UUID_RE } from '@/server/bff-rules';
import { csrfOk, deny, readJson } from '@/server/handlers';
import { setCenterCookie } from '@/server/upstream';

/** Switches the active center. The API re-checks membership on every request, so this only picks the header. */
export async function POST(req: NextRequest) {
  if (!csrfOk(req)) return deny();
  const body = await readJson(req);
  if (!body || typeof body.centerId !== 'string' || !UUID_RE.test(body.centerId)) return deny('VALIDATION_FAILED', 400);
  const res = new NextResponse(null, { status: 204 });
  setCenterCookie(res, body.centerId);
  return res;
}
