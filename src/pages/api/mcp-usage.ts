import type { APIRoute } from 'astro';
import { env } from '../../lib/insurance/env';
import { listSales } from '../../lib/insurance/store';
import { readUsage } from '../../lib/mcp/usage';
import { summarize, salesBySource } from '../../lib/mcp/usage-aggregate';
import { parseClickRef } from '../../lib/mcp/clients';

export const prerender = false;

/**
 * Usage of the MCP server (https://viagemgarantida.com/mcp) and the sales that came through it, for the weekly report.
 *   GET /api/mcp-usage                         last 7 days (UTC days, including today)
 *   GET /api/mcp-usage?days=30                 last N days (1-366)
 *   GET /api/mcp-usage?from=2026-12-01&to=2026-12-07
 *   header  Authorization: Bearer <REPORT_TOKEN>   
 * Counts only: tool, assistant, UTC day, country codes, language, error flag. No IP addresses, no conversation, no personal data.
 * `sales_by_source` comes from the HelloSafe sale webhooks: sales whose clickRef is "mcp:<assistant>:…" were made through an AI assistant.
 * Our own health checks (assistant "selftest") are left out unless ?include_selftest=1.
 */
export const GET: APIRoute = async ({ request, url }) => {
    const token = env('REPORT_TOKEN');
    if (!token) return json({ error: 'Not configured (REPORT_TOKEN)' }, 503);
    if (request.headers.get('authorization') !== `Bearer ${token}`) return json({ error: 'Unauthorized' }, 401);

    const day = (t: number) => new Date(t).toISOString().slice(0, 10);
    const isDay = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
    const q = (k: string) => url.searchParams.get(k);
    let from: string, to: string;
    if (q('from') || q('to')) {
        if (!isDay(q('from')) || !isDay(q('to') ?? day(Date.now()))) return json({ error: 'from/to must be YYYY-MM-DD' }, 400);
        from = q('from')!;
        to = q('to') ?? day(Date.now());
        if (from > to || Date.parse(to) - Date.parse(from) > 366 * 864e5) return json({ error: 'invalid range (max 366 days)' }, 400);
    } else {
        const n = Math.min(Math.max(parseInt(q('days') ?? '7', 10) || 7, 1), 366);
        to = day(Date.now());
        from = day(Date.now() - (n - 1) * 864e5);
    }

    try {
        const { events, truncated } = await readUsage(from, to);
        const kept = q('include_selftest') === '1' ? events : events.filter((e) => e.c !== 'selftest');
        const sales = await listSales<any>().catch(() => null);
        const inRange = (e: any) => {
            const when = String(e?.data?.occurredAt ?? e?.createdAt ?? e?.receivedAt ?? '').slice(0, 10);
            return when >= from && when <= to;
        };
        const summary = summarize(kept);
        const body = {
            period: { from, to, timezone: 'UTC' },
            ...summary,
            // purchase links created through MCP (a link is not a sale: HelloSafe reports sales by webhook)
            purchase_links_by_client: Object.fromEntries(Object.entries(summary.funnel_by_client).map(([c, f]) => [c, f.purchase_links]).filter(([, n]) => (n as number) > 0)),
            sales_by_source: sales ? salesBySource(sales, parseClickRef, inRange) : 'unavailable',
            notes: [
                'Events are counted per tool call; "initialize" is an assistant connecting.',
                'sales_by_source: key "mcp:<assistant>" = sale through an AI assistant (clickRef set by the MCP server); "other" = widget and other channels. Live sales only.',
                ...(truncated ? ['Result truncated at 50,000 events.'] : [])
            ]
        };
        return json(body, 200);
    } catch (err) {
        return json({ error: `Storage unavailable: ${(err as Error).message}` }, 503);
    }
};

const json = (b: unknown, status: number) => new Response(JSON.stringify(b, null, 2), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
