/* Optional deploy-time override for the "Copy Results" share link.
 *
 * Leave this EMPTY for normal deployments (Vercel, any static host): the app
 * then builds share links from the current page's own location, which is
 * exactly the public URL you want.
 *
 * Only set a value if you serve the app under a different public origin than
 * the one browsers reach it by (e.g. behind a reverse proxy / fixed hostname).
 *   window.NPC_BASE_URL = "https://example.com/";
 */
window.NPC_BASE_URL = "";
