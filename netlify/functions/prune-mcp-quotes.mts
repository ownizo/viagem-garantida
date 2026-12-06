import { getStore } from '@netlify/blobs';

// Deletes MCP quote sessions (trip parameters and offers) older than 6 hours from Netlify Blobs.
// Retention stated in the privacy policy (section 6). Store written by src/lib/mcp/tools.ts.
const TTL_MS = 6 * 60 * 60 * 1000;

export default async () => {
    const store = getStore({ name: 'vg-mcp-quotes', consistency: 'strong' });
    const { blobs } = await store.list();
    let deleted = 0;
    for (const { key } of blobs) {
        const s = (await store.get(key, { type: 'json' }).catch(() => null)) as { createdAt?: number } | null;
        if (!s?.createdAt || Date.now() - s.createdAt > TTL_MS) {
            await store.delete(key);
            deleted++;
        }
    }
    console.log(`[prune-mcp-quotes] checked ${blobs.length}, deleted ${deleted}`);
};

export const config = { schedule: '@hourly' };
