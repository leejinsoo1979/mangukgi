import {route} from '../_lib/http.js';
import {oauth} from '../_lib/oauth.js';

export const GET = route(req => oauth('google', req));
