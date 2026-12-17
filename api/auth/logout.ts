import {route, json} from '../_lib/http.js';
import {clearSession} from '../_lib/session.js';

export const POST = route(async () => json({ok: true}, 200, {'set-cookie': clearSession()}));
