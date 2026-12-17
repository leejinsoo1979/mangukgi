import {route, json} from '../_lib/http.js';
import {currentUser} from '../_lib/session.js';
import {enabledProviders} from '../_lib/oauth.js';

/** Who is logged in, and which logins are available. */
export const GET = route(async req => json({user: await currentUser(req).catch(() => null), providers: enabledProviders()}));
