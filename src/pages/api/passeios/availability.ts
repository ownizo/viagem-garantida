import type { APIRoute } from 'astro';
import { availableDates, checkAvailability, safeCurrency } from '../../../lib/viator';
import { failure, json } from './_shared';

export const prerender = false;

const CODE = /^[A-Za-z0-9_-]{2,40}$/;
const BANDS = new Set(['ADULT', 'SENIOR', 'YOUTH', 'CHILD', 'INFANT', 'TRAVELER']);

/** GET ?code=X → bookable dates. GET ?code=X&date=YYYY-MM-DD&pax=ADULT:2,SENIOR:1&cur=BRL → exact prices for that date. */
export const GET: APIRoute = async ({ url }) => {
    const p = url.searchParams;
    const code = p.get('code') ?? '';
    if (!CODE.test(code)) return json({ error: 'bad_code' }, 400);
    try {
        const date = p.get('date');
        if (!date) return json({ dates: await availableDates(code) }, 200, 'public, max-age=900, s-maxage=1800');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json({ error: 'bad_date' }, 400);
        const pax = (p.get('pax') ?? 'ADULT:2')
            .split(',')
            .map((x) => x.split(':'))
            .filter(([b, n]) => BANDS.has(b) && /^\d{1,2}$/.test(n ?? ''))
            .map(([b, n]) => ({ band: b, count: Math.min(30, Number(n)) }));
        if (!pax.some((x) => x.count > 0)) return json({ error: 'bad_pax' }, 400);
        return json(await checkAvailability(code, date, pax, safeCurrency(p.get('cur'))), 200, 'public, max-age=120, s-maxage=300');
    } catch (e) {
        return failure(e, 'availability_failed');
    }
};
