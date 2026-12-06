// Which AI assistant is calling the MCP server. Pure functions (no imports) so they can be tested with `npm test`.
//
// The server is stateless: the client name is only sent once, in the `initialize` request (params.clientInfo.name).
// To still know it in later requests we hand the client an `Mcp-Session-Id` that simply carries the name
// (`vg1~<client>~<random>`). Clients that ignore session ids fall back to User-Agent hints, then to "unknown".

/** Known assistants → short, stable names used in reports (matched against clientInfo.name or the User-Agent). */
const FAMILIES: [RegExp, string][] = [
    // our own monitoring (health checks, tests): kept apart from real assistants and left out of usage reports
    [/(voyelis|viagem-?garantida|vg)-(healthcheck|monitor|selftest)|^selftest$/, 'selftest'],
    [/claude[\s_-]*code/, 'claude-code'],
    [/claude|anthropic/, 'claude'],
    [/chatgpt|openai/, 'chatgpt'],
    [/grok|\bxai\b|x\.ai/, 'grok'],
    [/cursor/, 'cursor'],
    [/gemini|bard|google/, 'gemini'],
    [/perplexity|pplx/, 'perplexity'],
    [/copilot|microsoft|bingbot/, 'copilot'],
    [/visual studio code|vscode|vs code/, 'vscode'],
    [/mistral|le chat/, 'mistral'],
    [/deepseek/, 'deepseek'],
    [/windsurf|codeium/, 'windsurf'],
    [/mcp[\s_-]*inspector/, 'mcp-inspector']
];

/** Lower-case, [a-z0-9._-] only, max 32 chars. Never returns an empty string. */
export function slugClient(name: unknown): string {
    const s = typeof name === 'string' ? name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^[-._]+|[-._]+$/g, '').slice(0, 32) : '';
    return s || 'unknown';
}

/** Name from the `initialize` request (params.clientInfo.name): known assistants are normalised, other names are kept as a slug. */
export function clientFromInitialize(name: unknown): string {
    if (typeof name !== 'string' || !name.trim()) return 'unknown';
    const lower = name.toLowerCase();
    for (const [re, id] of FAMILIES) if (re.test(lower)) return id;
    return slugClient(name);
}

/** Only recognises known assistants; generic HTTP libraries and browsers give "unknown". */
export function clientFromUserAgent(ua: unknown): string {
    if (typeof ua !== 'string' || !ua) return 'unknown';
    const lower = ua.toLowerCase();
    for (const [re, id] of FAMILIES) if (re.test(lower)) return id;
    return 'unknown';
}

const SESSION_PREFIX = 'vg1~';
const hex = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('');

/** Stateless "session" id that carries the client name. Nothing is stored server-side. */
export function makeSessionId(client: string): string {
    return `${SESSION_PREFIX}${slugClient(client)}~${hex(12)}`;
}

/** Client name carried by an Mcp-Session-Id issued by makeSessionId, otherwise undefined. */
export function clientFromSessionId(id: unknown): string | undefined {
    if (typeof id !== 'string' || !id.startsWith(SESSION_PREFIX)) return undefined;
    const c = id.slice(SESSION_PREFIX.length).split('~')[0];
    return /^[a-z0-9._-]{1,32}$/.test(c) && c !== 'unknown' ? c : undefined;
}

/** First known value wins: initialize clientInfo, then Mcp-Session-Id, then User-Agent, else "unknown". */
export function resolveClient(opts: { initializeName?: unknown; sessionId?: unknown; userAgent?: unknown }): string {
    const init = clientFromInitialize(opts.initializeName);
    if (init !== 'unknown') return init;
    return clientFromSessionId(opts.sessionId) ?? clientFromUserAgent(opts.userAgent);
}

// ---------- attribution reference sent to HelloSafe as clickRef ----------
// HelloSafe accepts letters, digits and . _ ~ - : / + = (max 200). It comes back unchanged in the sale webhook (data.clickRef)
// and in GET /sales, so a sale can be traced to MCP and to the assistant. Format: mcp:<client>:<random>. Old format: mcp-<random>.

export function makeClickRef(client: string, randomHex: string): string {
    return `mcp:${slugClient(client)}:${randomHex}`;
}

/** Splits a stored clickRef. Anything not starting with "mcp" is not from the MCP server. */
export function parseClickRef(ref: unknown): { source: 'mcp'; client: string } | undefined {
    if (typeof ref !== 'string') return undefined;
    const m = /^mcp:([a-z0-9._-]{1,32}):[A-Za-z0-9]+$/.exec(ref);
    if (m) return { source: 'mcp', client: m[1] };
    if (/^mcp-[0-9a-f]{12}$/.test(ref)) return { source: 'mcp', client: 'unknown' };
    return undefined;
}

/** Adds utm_source=mcp, utm_medium=ai_assistant, utm_campaign=<client> to the purchase URL. HelloSafe's redirect ignores them (the clickRef is what is reported back). */
export function withUtm(url: string, client: string): string {
    try {
        const u = new URL(url);
        u.searchParams.set('utm_source', 'mcp');
        u.searchParams.set('utm_medium', 'ai_assistant');
        u.searchParams.set('utm_campaign', slugClient(client));
        return u.toString();
    } catch {
        return url;
    }
}
