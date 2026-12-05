// Cloudflare Pages Function: every request to /api/* comes here.
// The real code lives in ../../lib/ (bundled automatically by Cloudflare).
import { route } from "../../lib/router.js";

export const onRequest = (context) => route(context.request, context.env);
