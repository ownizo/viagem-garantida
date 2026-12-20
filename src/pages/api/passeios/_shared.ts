import { ViatorError } from '../../../lib/viator';

export const json = (body: unknown, status = 200, cache = 'public, max-age=300, s-maxage=900') =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': status === 200 ? cache : 'no-store', 'X-Robots-Tag': 'noindex' }
    });

export function failure(e: unknown, fallback: string) {
    const status = e instanceof ViatorError ? e.status : 500;
    if (status === 503) return json({ error: 'not_configured' }, 503);
    if (status === 404) return json({ error: 'not_found' }, 404);
    // Endpoints fora do nível de acesso da conta Viator (ex.: disponibilidade exata) respondem 401/403.
    if (status === 401 || status === 403) return json({ error: 'not_allowed' }, 403);
    return json({ error: fallback }, 502);
}
