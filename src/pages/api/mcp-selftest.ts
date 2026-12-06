import type { APIRoute } from 'astro';
import { handleBody } from '../../lib/mcp/server';
import { env } from '../../lib/insurance/env';

export const prerender = false;

/**
 * Health check of the MCP server with a real (read-only) quote: GET /api/mcp-selftest?token=<MCP_SELFTEST_TOKEN>
 * Prices a sample trip (Brazil resident, Portugal, 2 adults, in 60 days) and returns a summary. Creates no purchase link.
 */
export const GET: APIRoute = async ({ url }) => {
    const token = env('MCP_SELFTEST_TOKEN');
    if (!token || url.searchParams.get('token') !== token) return new Response('Not found', { status: 404 });
    const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
    const started = Date.now();
    const call = async (name: string, args: object) => (await handleBody(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }), { client: 'selftest' })) as any;
    const quote = await call('search_travel_insurance', {
        residence_country: url.searchParams.get('residence') ?? 'BR',
        destination_countries: [url.searchParams.get('destination') ?? 'PT'],
        start_date: day(60),
        end_date: day(74),
        traveller_ages: [35, 33],
        max_offers: 3
    });
    const r = quote?.result;
    const sc = r?.structuredContent;
    const details = sc?.offers?.[0] ? await call('get_offer_details', { session_id: sc.session_id, offer_id: sc.offers[0].offer_id }) : null;
    const guides = await call('search_travel_insurance_guides', { query: 'Portugal', limit: 2 });
    const body = {
        ok: !r?.isError,
        ms: Date.now() - started,
        quote: r?.isError ? r.content?.[0]?.text : { mode: sc?.mode, offers_total: sc?.offers_total, sample: sc?.offers?.map((o: any) => `${o.insurer} · ${o.name}: ${o.price?.amount} ${o.price?.currency}`) },
        details_ok: details ? !details.result?.isError : null,
        details_error: details?.result?.isError ? details.result.content?.[0]?.text : undefined,
        guides: guides?.result?.structuredContent?.results?.map((g: any) => g.url)
    };
    return new Response(JSON.stringify(body, null, 2), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
};
