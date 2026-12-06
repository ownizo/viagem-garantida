// Pure aggregation of MCP usage events (no imports, tested with `npm test`).

/** One tool call. No IP, no user agent, no conversation, no names: only these fields are ever stored. */
export interface UsageEvent {
    /** UTC day, YYYY-MM-DD */
    d: string;
    /** MCP tool name, or "initialize" when an assistant connects */
    t: string;
    /** assistant, see clients.ts */
    c: string;
    /** residence country (ISO alpha-2), when the call has one */
    r?: string;
    /** destination countries (ISO alpha-2) */
    to?: string[];
    /** language of the request (quotes/guides) */
    l?: string;
    /** false when the tool returned an error */
    ok: boolean;
    /** clickRef of the purchase link created by get_purchase_link (random id, links the click to a HelloSafe sale) */
    ref?: string;
}

const inc = (m: Record<string, number>, k: string | undefined, by = 1) => {
    if (k) m[k] = (m[k] ?? 0) + by;
};
const sorted = (m: Record<string, number>, top = 50): Record<string, number> => {
    const e = Object.entries(m).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const out = Object.fromEntries(e.slice(0, top));
    const rest = e.slice(top).reduce((n, [, v]) => n + v, 0);
    if (rest) out['(other)'] = rest;
    return out;
};

export interface UsageSummary {
    total_events: number;
    tool_calls: number;
    initializations: number;
    errors: number;
    by_tool: Record<string, number>;
    by_client: Record<string, number>;
    by_day: Record<string, number>;
    by_language: Record<string, number>;
    by_residence: Record<string, number>;
    by_destination: Record<string, number>;
    /** per assistant: searches → details → purchase links, plus connections */
    funnel_by_client: Record<string, { initialize: number; searches: number; offer_details: number; purchase_links: number; errors: number }>;
}

export function summarize(events: UsageEvent[]): UsageSummary {
    const s: UsageSummary = { total_events: events.length, tool_calls: 0, initializations: 0, errors: 0, by_tool: {}, by_client: {}, by_day: {}, by_language: {}, by_residence: {}, by_destination: {}, funnel_by_client: {} };
    const by: Record<string, Record<string, number>> = { by_tool: s.by_tool, by_client: s.by_client, by_day: s.by_day, by_language: s.by_language, by_residence: s.by_residence, by_destination: s.by_destination };
    for (const e of events) {
        const f = (s.funnel_by_client[e.c] ??= { initialize: 0, searches: 0, offer_details: 0, purchase_links: 0, errors: 0 });
        if (e.t === 'initialize') {
            s.initializations++;
            f.initialize++;
        } else {
            s.tool_calls++;
            if (e.t === 'search_travel_insurance') f.searches++;
            else if (e.t === 'get_offer_details') f.offer_details++;
            else if (e.t === 'get_purchase_link') f.purchase_links++;
        }
        if (!e.ok) {
            s.errors++;
            f.errors++;
        }
        inc(by.by_tool, e.t);
        inc(by.by_client, e.c);
        inc(by.by_day, e.d);
        inc(by.by_language, e.l);
        inc(by.by_residence, e.r);
        for (const d of e.to ?? []) inc(by.by_destination, d);
    }
    s.by_tool = sorted(s.by_tool);
    s.by_client = sorted(s.by_client);
    s.by_day = Object.fromEntries(Object.entries(s.by_day).sort());
    s.by_language = sorted(s.by_language);
    s.by_residence = sorted(s.by_residence, 30);
    s.by_destination = sorted(s.by_destination, 30);
    return s;
}

/** Sales webhook events (stored by /api/webhooks/hellosafe) → confirmed sales and commission per source/assistant, from data.clickRef. */
export function salesBySource(
    sales: any[],
    parse: (ref: unknown) => { source: string; client: string } | undefined,
    inRange: (e: any) => boolean
): Record<string, { confirmed: number; cancelled: number; commission: Record<string, number> }> {
    const out: Record<string, { confirmed: number; cancelled: number; commission: Record<string, number> }> = {};
    for (const e of sales) {
        if (e?.liveMode === false || e?.livemode === false || !inRange(e)) continue;
        const p = parse(e?.data?.clickRef);
        const key = p ? `${p.source}:${p.client}` : 'other (widget and other channels)';
        const o = (out[key] ??= { confirmed: 0, cancelled: 0, commission: {} });
        if (e.type === 'sale.confirmed') {
            o.confirmed++;
            const c = e.data?.commission;
            if (c?.amount != null) o.commission[c.currency ?? '?'] = Math.round(((o.commission[c.currency ?? '?'] ?? 0) + Number(c.amount)) * 100) / 100;
        } else if (e.type === 'sale.cancelled') o.cancelled++;
    }
    return out;
}
