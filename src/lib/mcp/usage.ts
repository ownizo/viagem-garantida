// Privacy-safe usage counting for the MCP server, in Netlify Blobs (same store technology as quote sessions and sales).
// One tiny JSON blob per tool call under events/<UTC day>/<id>; see UsageEvent for the only fields kept.
// Read with GET /api/mcp-usage (bearer REPORT_TOKEN). Old events are deleted by netlify/functions/prune-mcp-usage.mts.
import { getStore } from '@netlify/blobs';
import { randomBytes } from 'node:crypto';
import type { UsageEvent } from './usage-aggregate';

export const USAGE_STORE = 'vg-mcp-usage';
export const USAGE_RETENTION_DAYS = 400;
const store = () => getStore({ name: USAGE_STORE, consistency: 'strong' });

/** Never throws and never blocks a tool answer for more than ~1.5 s. */
export async function recordUsage(e: Omit<UsageEvent, 'd'>): Promise<void> {
    const d = new Date().toISOString().slice(0, 10);
    const key = `events/${d}/${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`;
    try {
        await Promise.race([store().setJSON(key, { d, ...e }), new Promise((_, rej) => setTimeout(() => rej(new Error('usage log timeout')), 1500))]);
    } catch (err) {
        console.error('[mcp] usage log unavailable', (err as Error).message);
    }
}

const days = (from: string, to: string): string[] => {
    const out: string[] = [];
    for (let t = Date.parse(from); t <= Date.parse(to) && out.length < 400; t += 864e5) out.push(new Date(t).toISOString().slice(0, 10));
    return out;
};

/** Events between two UTC days (inclusive, YYYY-MM-DD). Capped at 50,000 events. */
export async function readUsage(from: string, to: string): Promise<{ events: UsageEvent[]; truncated: boolean }> {
    const st = store();
    const events: UsageEvent[] = [];
    let truncated = false;
    for (const day of days(from, to)) {
        const { blobs } = await st.list({ prefix: `events/${day}/` });
        for (let i = 0; i < blobs.length; i += 25) {
            if (events.length >= 50_000) {
                truncated = true;
                break;
            }
            const got = await Promise.all(blobs.slice(i, i + 25).map((b) => st.get(b.key, { type: 'json' }).catch(() => null)));
            for (const g of got) if (g) events.push(g as UsageEvent);
        }
    }
    return { events, truncated };
}

/** Deletes usage events older than the retention period. Returns the number deleted. */
export async function pruneUsage(now = Date.now()): Promise<{ checked: number; deleted: number }> {
    const st = store();
    const cutoff = new Date(now - USAGE_RETENTION_DAYS * 864e5).toISOString().slice(0, 10);
    const { blobs } = await st.list({ prefix: 'events/' });
    let deleted = 0;
    for (const { key } of blobs) {
        const day = key.split('/')[1] ?? '';
        if (day < cutoff) {
            await st.delete(key);
            deleted++;
        }
    }
    return { checked: blobs.length, deleted };
}
