import {route, json, HttpError} from './_lib/http.js';
import {currentUser, requireUser} from './_lib/session.js';
import {leaderboard, submitRun} from './_lib/runs.js';

/** The ranking: each player's best verified session. */
export const GET = route(async req => json(await leaderboard(await currentUser(req))));

/** Send a session (its input log and the score it claims); the server replays it before it counts. */
export const POST = route(async req => {
  const user = await requireUser(req);
  const len = Number(req.headers.get('content-length') ?? 0);
  if (len > 8e6) throw new HttpError(413, '기록이 너무 커요.');
  return json(await submitRun(user, await req.json()));
});
