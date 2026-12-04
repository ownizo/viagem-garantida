import type { APIRoute } from 'astro';
import { COUNTRY_CODES } from '../../lib/countries';

export const prerender = false;

/**
 * País do visitante (ISO 3166-1 alfa-2) pela geolocalização do Netlify, usado como país de residência por omissão
 * no widget da HelloSafe (src/components/QuoteForm.astro). Nenhum IP é guardado nem devolvido.
 *   GET /api/geo  →  { "country": "US" }  or  { "country": null }
 */
export const GET: APIRoute = async ({ request, locals }) => {
    let code: string | undefined = (locals as any)?.netlify?.context?.geo?.country?.code;

    if (!code) {
        // Alternativas: cabeçalhos que o Netlify junta aos pedidos às funções.
        const header = request.headers.get('x-country') ?? undefined;
        if (header) code = header;
        else {
            const nfGeo = request.headers.get('x-nf-geo');
            if (nfGeo) {
                try {
                    code = JSON.parse(atob(nfGeo))?.country?.code;
                } catch {
                    /* ignore */
                }
            }
        }
    }

    const country = code && COUNTRY_CODES.has(code.toUpperCase()) ? code.toUpperCase() : null;
    return new Response(JSON.stringify({ country }), {
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'private, no-store',
            'X-Robots-Tag': 'noindex'
        }
    });
};
