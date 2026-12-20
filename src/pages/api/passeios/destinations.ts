import type { APIRoute } from 'astro';
import { destinations, matchDestinations } from '../../../lib/viator';
import { VIATOR_LANG } from '../../../lib/viator';
import { failure, json } from './_shared';

export const prerender = false;

/** Autocompletar destinos: GET /api/passeios/destinations?q=lisb → até 10 resultados (nomes em português). */
export const GET: APIRoute = async ({ url }) => {
    const q = (url.searchParams.get('q') ?? '').slice(0, 60);
    if (q.trim().length < 2) return json({ results: [] });
    try {
        const list = await destinations(VIATOR_LANG);
        const results = matchDestinations(list, q).map((d) => ({ id: d.id, name: d.name, path: d.path, type: d.type }));
        return json({ results }, 200, 'public, max-age=600, s-maxage=86400');
    } catch (e) {
        return failure(e, 'destinations_unavailable');
    }
};
