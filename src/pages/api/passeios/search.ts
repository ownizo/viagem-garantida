import type { APIRoute } from 'astro';
import { FLAGS, SORTS, freeText, safeCurrency, searchProducts, type SortKey } from '../../../lib/viator';
import { VIATOR_LANG } from '../../../lib/viator';
import { failure, json } from './_shared';

export const prerender = false;

const num = (v: string | null, min: number, max: number) => {
    if (v == null || v === '') return undefined;
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : undefined;
};

/** Passeios: ?d=<destinationId> (filterable catalogue) or ?q=<free text>; plus cur, page, sort, flags, max, rating. */
export const GET: APIRoute = async ({ url }) => {
    const p = url.searchParams;
    const currency = safeCurrency(p.get('cur'));
    const lang = VIATOR_LANG;
    const page = num(p.get('page'), 1, 200) ?? 1;
    const perPage = 24;
    try {
        const d = p.get('d');
        if (d && /^\d{1,8}$/.test(d)) {
            const s = p.get('sort') ?? 'recommended';
            const res = await searchProducts({
                destination: d,
                sort: (s in SORTS ? s : 'recommended') as SortKey,
                flags: (p.get('flags') ?? '').split(',').filter((f) => (FLAGS as readonly string[]).includes(f)),
                maxPrice: num(p.get('max'), 0, 1_000_000),
                minRating: num(p.get('rating'), 0, 5),
                page,
                perPage,
                currency,
                lang
            });
            return json({ ...res, page, perPage });
        }
        const q = (p.get('q') ?? '').trim().slice(0, 80);
        if (q.length >= 2) return json({ ...(await freeText(q, currency, page, perPage, lang)), page, perPage });
        return json({ error: 'missing_query' }, 400);
    } catch (e) {
        return failure(e, 'search_failed');
    }
};
