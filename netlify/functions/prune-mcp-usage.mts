import { pruneUsage, USAGE_RETENTION_DAYS } from '../../src/lib/mcp/usage';

// Deletes MCP usage counters (tool, assistant, countries, language; no personal data) older than the retention period.
// Store written by src/lib/mcp/usage.ts. Runs daily.
export default async () => {
    const r = await pruneUsage();
    console.log(`[prune-mcp-usage] retention ${USAGE_RETENTION_DAYS} days, checked ${r.checked}, deleted ${r.deleted}`);
};

export const config = { schedule: '@daily' };
