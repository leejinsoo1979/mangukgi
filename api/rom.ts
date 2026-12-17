import {route, json} from './_lib/http.js';
import {hasRom, saveRom, ownerRom} from './_lib/runs.js';

/** Whether the server can check scores yet. With the admin token: the owner's board data, for the owner's devices. */
export const GET = route(async req => {
  const token = req.headers.get('x-admin-token');
  if (token) return json({ready: await hasRom(), parts: await ownerRom(token)});
  return json({ready: await hasRom()});
});

/** The owner uploads the board data once: {parts: {name: base64}}, with the ADMIN_TOKEN header. */
export const POST = route(async req => {
  const body = await req.json().catch(() => null) as {parts?: Record<string, string>} | null;
  await saveRom(req.headers.get('x-admin-token'), body?.parts ?? {});
  return json({ok: true});
});
