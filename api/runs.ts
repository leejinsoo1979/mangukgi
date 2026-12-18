import {route, json} from './_lib/http.js';
import {currentUser} from './_lib/session.js';
import {boardRanking} from './_lib/boards.js';

/** The ranking: each player's best verified winnings on their own cabinet (saved through /api/board). */
export const GET = route(async req => json(await boardRanking(await currentUser(req))));
