import {route, json, HttpError} from './_lib/http.js';
import {requireUser} from './_lib/session.js';
import {getBoard, saveBoard} from './_lib/boards.js';

/** My cabinet: the memory to switch it on with, and its verified credits. */
export const GET = route(async req => json(await getBoard(await requireUser(req))));

/** Save the session in progress ({log, claim}); the server replays it on my stored board first. */
export const POST = route(async req => {
  const user = await requireUser(req);
  if (Number(req.headers.get('content-length') ?? 0) > 8e6) throw new HttpError(413, '기록이 너무 커요.');
  return json(await saveBoard(user, await req.json()));
});
