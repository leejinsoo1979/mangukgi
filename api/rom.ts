import {route, json} from './_lib/http.js';
import {hasRom, saveRom} from './_lib/runs.js';

/** Whether the server can check scores yet. */
export const GET = route(async () => json({ready: await hasRom()}));

/** The operator uploads the board program once (raw 64 KB body), with the ADMIN_TOKEN header. */
export const POST = route(async req => {
  await saveRom(req.headers.get('x-admin-token'), new Uint8Array(await req.arrayBuffer()));
  return json({ok: true});
});
