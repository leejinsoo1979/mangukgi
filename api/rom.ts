import {route, json} from './_lib/http.js';
import {hasRom, saveRom, ownerRom, canClaim} from './_lib/runs.js';

/** Whether the server can check scores yet, and whether it still has no owner.
 *  With the owner's token: the owner's board data, for the owner's own devices. */
export const GET = route(async req => {
  const token = req.headers.get('x-admin-token');
  if (token) return json({ready: await hasRom(), parts: await ownerRom(token)});
  return json({ready: await hasRom(), claimable: await canClaim()});
});

/** Store the board data: {parts: {name: base64}}. The owner sends their token; on a server without an owner yet,
 *  the first upload makes that device the owner and returns its token. */
export const POST = route(async req => {
  const body = await req.json().catch(() => null) as {parts?: Record<string, string>} | null;
  const token = await saveRom(req.headers.get('x-admin-token'), body?.parts ?? {});
  return json({ok: true, adminToken: token});
});
