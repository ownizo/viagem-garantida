import type { APIRoute } from 'astro';
import { productDetail, safeCurrency } from '../../../lib/viator';
import { VIATOR_LANG } from '../../../lib/viator';
import { failure, json } from './_shared';

export const prerender = false;

/** Um passeio: GET /api/passeios/product?code=5383GOURMET&cur=BRL */
export const GET: APIRoute = async ({ url }) => {
    const code = url.searchParams.get('code') ?? '';
    if (!/^[A-Za-z0-9_-]{2,40}$/.test(code)) return json({ error: 'bad_code' }, 400);
    try {
        const product = await productDetail(code, safeCurrency(url.searchParams.get('cur')), VIATOR_LANG);
        return json({ product });
    } catch (e) {
        return failure(e, 'product_failed');
    }
};
