/* Small helpers for Web-standard Vercel Functions (Request in, Response out). */

export class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {status, headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers}});
}

/** Wrap a handler so thrown HttpErrors become JSON answers and anything else a 500 without details. */
export function route(fn: (req: Request) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    try { return await fn(req); }
    catch (e) {
      if (e instanceof HttpError) return json({error: e.message}, e.status);
      console.error(e);
      return json({error: '서버에서 문제가 생겼어요. 잠시 뒤에 다시 해 주세요.'}, 500);
    }
  };
}

export function cookies(req: Request): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (req.headers.get('cookie') ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function cookie(name: string, value: string, maxAge: number): string {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

/** The site's own address, for OAuth redirect URLs. PUBLIC_URL wins if set. */
export function origin(req: Request): string {
  return (process.env.PUBLIC_URL ?? new URL(req.url).origin).replace(/\/$/, '');
}
