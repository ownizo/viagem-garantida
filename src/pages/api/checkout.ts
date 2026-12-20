import type { APIRoute } from 'astro';
import { isWebKey, webCheckout } from '../../lib/insurance/web-quotes';

export const prerender = false;

/**
 * Link de contratação HelloSafe da oferta escolhida no comparador do site, aberto numa janela na mesma página.
 *   POST /api/checkout  { key, offerId }  →  { url, embedUrl }  |  410 { error: 'expired' }  |  502 { error }
 */
const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

export const POST: APIRoute = async ({ request }) => {
    let a: any;
    try {
        a = await request.json();
    } catch {
        return json({ error: 'invalid' }, 400);
    }
    const offerId = Number(a?.offerId);
    if (!isWebKey(a?.key) || !Number.isInteger(offerId) || offerId < 1) return json({ error: 'invalid' }, 400);
    try {
        const link = await webCheckout(a.key, offerId);
        return link ? json(link) : json({ error: 'expired' }, 410);
    } catch (e) {
        console.error('[checkout]', (e as Error).message);
        return json({ error: 'unavailable' }, 502);
    }
};
