/** Where the API is on the internet: the widget and the embed code use it. */
export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

/**
 * With `NEXT_PUBLIC_API_THROUGH_DASHBOARD=true`, the dashboard calls the API at its own
 * address, and next.config.ts passes the calls on. The login cookie then belongs to
 * the dashboard's address, so the two need no shared domain (two onrender.com
 * addresses are two different sites to a browser).
 */
export const API_THROUGH_DASHBOARD =
  process.env.NEXT_PUBLIC_API_THROUGH_DASHBOARD === 'true';

/** Where the dashboard sends its own calls. */
export const DASHBOARD_API_URL = API_THROUGH_DASHBOARD ? '' : API_URL;
