import type { APIRoute } from 'astro';
import { productReviews } from '../../../lib/viator';
import { VIATOR_LANG } from '../../../lib/viator';
import { failure, json } from './_shared';

export const prerender = false;

/**
 * Traveller reviews, loaded in the browser only (never in the page source) and kept out of search engines
 * (robots.txt Disallow: /api/ for every crawler, X-Robots-Tag noindex), as Viator requires. Not stored.
 */
export const GET: APIRoute = async ({ url }) => {
    const code = url.searchParams.get('code') ?? '';
    if (!/^[A-Za-z0-9_-]{2,40}$/.test(code)) return json({ error: 'bad_code' }, 400);
    const start = Math.max(1, Math.min(500, Number(url.searchParams.get('start')) || 1));
    try {
        return json(await productReviews(code, VIATOR_LANG, start, 6), 200, 'public, max-age=300, s-maxage=600');
    } catch (e) {
        return failure(e, 'reviews_failed');
    }
};
