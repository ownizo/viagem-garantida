import type { APIRoute } from 'astro';
import { AtlasError } from '../../lib/insurance/atlas/client';
import { QuoteInputError, webQuote } from '../../lib/insurance/web-quotes';

export const prerender = false;

/**
 * Ofertas de seguro viagem em tempo real para o comparador do site (src/components/QuoteForm.astro), pela API HelloSafe Atlas.
 *   POST /api/cotacao  { residence, destinations[], departureDate, returnDate, travellers[{age}], purpose, cancellation, tripPrice?, extremeSports }
 *   → { key, purpose, residence, expiresAt, offers[] }  |  400 { error: 'invalid', field }  |  502/503 { error }
 * Só parâmetros da viagem: nenhum nome, email ou outro dado pessoal.
 */
const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

export const POST: APIRoute = async ({ request }) => {
    let input: unknown;
    try {
        input = await request.json();
    } catch {
        return json({ error: 'invalid', field: 'body' }, 400);
    }
    try {
        return json(await webQuote((input ?? {}) as Record<string, unknown>));
    } catch (e) {
        if (e instanceof QuoteInputError) return json({ error: 'invalid', field: e.field }, 400);
        if (e instanceof AtlasError) {
            console.error('[cotacao] atlas', e.status, e.code, e.detail);
            if (e.status === 400) return json({ error: 'invalid', field: 'trip' }, 400);
            return json({ error: e.status === 429 ? 'busy' : 'unavailable' }, 502);
        }
        console.error('[cotacao]', (e as Error).message);
        return json({ error: 'unavailable' }, (e as Error).message === 'NOT_CONFIGURED' ? 503 : 502);
    }
};
