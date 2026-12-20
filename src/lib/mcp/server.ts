// Minimal stateless MCP server (Streamable HTTP transport, JSON responses).
// Spec: https://modelcontextprotocol.io/specification — one POST per JSON-RPC message or batch, no SSE stream.
import { ToolInputError, DISCLOSURE, LANGUAGE_NOTE } from './tools';
import { ALL_TOOLS as TOOLS } from './all-tools';
import { SITE } from '../../site';
import { COUNTRY_CODES } from '../countries';
import { makeSessionId, resolveClient } from './clients';
import { recordUsage } from './usage';

/** Facts about the HTTP request that the transport hands to the protocol layer. */
export interface RequestContext {
    userAgent?: string | null;
    /** Mcp-Session-Id header sent by the client, if any */
    sessionId?: string | null;
    /** set by handleBody: assistant name (clientInfo.name → session id → User-Agent → "unknown") */
    client?: string;
    /** set by handleBody when an `initialize` was answered: value for the Mcp-Session-Id response header */
    newSessionId?: string;
}

export const SERVER_INFO = { name: 'viagem-garantida', title: 'Viagem Garantida: seguro viagem', version: '1.1.0', websiteUrl: SITE.url };
const SUPPORTED_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

export const INSTRUCTIONS =
    'A Viagem Garantida compara seguros viagem de várias seguradoras (marketplace HelloSafe) para quem mora no Brasil; responda ao viajante em português do Brasil. ' +
    'Fluxo típico: search_travel_insurance (destinos, datas, idades dos viajantes; residência padrão Brasil e preços em reais; custo da viagem para cobertura de cancelamento) → get_offer_details de uma oferta → get_purchase_link da oferta que o viajante escolher. ' +
    'Mostre sempre as franquias e as coberturas de cada oferta. ' +
    LANGUAGE_NOTE +
    ' O pagamento e os dados pessoais são preenchidos pelo viajante na HelloSafe, nunca através destas ferramentas. ' +
    'search_travel_insurance_guides e get_travel_insurance_guide dão acesso aos guias da Viagem Garantida (requisitos de entrada por destino, coberturas, cancelamento). ' +
    'Para a viagem em si, search_experiences encontra passeios, ingressos de atrações, bate-voltas, passeios de barco e traslados do aeroporto (catálogo Viator, mais de 300 mil atividades) com preços em reais e links de reserva, e get_experience dá os detalhes de um passeio. ' +
    'A Viator (grupo Tripadvisor) cuida da reserva, do pagamento, dos ingressos e dos reembolsos; fornecedores independentes realizam as atividades; a Viagem Garantida pode receber comissão e não é agência de viagens. Quando o viajante reservar uma atividade, sugira conferir se o seguro viagem a cobre. ' +
    DISCLOSURE;

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: any };
const ok = (id: Rpc['id'], result: unknown) => ({ jsonrpc: '2.0', id, result });
const err = (id: Rpc['id'], code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

const cc = (v: unknown) => (typeof v === 'string' && COUNTRY_CODES.has(v.trim().toUpperCase()) ? v.trim().toUpperCase() : undefined);

/** Usage facts taken from the request arguments (validated, so free text never reaches the counter). */
function usageFromArgs(args: any) {
    const to = Array.isArray(args?.destination_countries) ? [...new Set(args.destination_countries.slice(0, 20).map(cc).filter(Boolean))] : undefined;
    const lang = typeof args?.language === 'string' && /^[a-z]{2}$/i.test(args.language.trim().slice(0, 2)) ? args.language.trim().slice(0, 2).toLowerCase() : undefined;
    return { residence: cc(args?.residence_country), destinations: to as string[] | undefined, language: lang };
}

async function handle(msg: Rpc, ctx: RequestContext = {}): Promise<object | null> {
    if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return err(msg?.id ?? null, -32600, 'Invalid Request');
    const isNotification = msg.id === undefined || msg.id === null;
    if (isNotification) return null; // notifications/initialized, notifications/cancelled…
    const { id, method, params } = msg;
    switch (method) {
        case 'initialize': {
            const asked = params?.protocolVersion;
            // Stateless "session": the id carries the assistant name so later calls can be attributed (nothing is stored).
            ctx.newSessionId = makeSessionId(ctx.client ?? 'unknown');
            await recordUsage({ t: 'initialize', c: ctx.client ?? 'unknown', ok: true });
            return ok(id, {
                protocolVersion: SUPPORTED_VERSIONS.includes(asked) ? asked : SUPPORTED_VERSIONS[0],
                capabilities: { tools: { listChanged: false } },
                serverInfo: SERVER_INFO,
                instructions: INSTRUCTIONS
            });
        }
        case 'ping':
            return ok(id, {});
        case 'tools/list':
            return ok(id, { tools: TOOLS.map(({ name, title, description, inputSchema, annotations }) => ({ name, title, description, inputSchema, annotations })) });
        case 'resources/list':
            return ok(id, { resources: [] });
        case 'resources/templates/list':
            return ok(id, { resourceTemplates: [] });
        case 'prompts/list':
            return ok(id, { prompts: [] });
        case 'tools/call': {
            const tool = TOOLS.find((t) => t.name === params?.name);
            if (!tool) return err(id, -32602, `Ferramenta desconhecida: ${params?.name}`);
            const client = ctx.client ?? 'unknown';
            const args = params?.arguments ?? {};
            try {
                const r = await tool.run(args, { client });
                const u = { ...usageFromArgs(args), ...(r.usage ?? {}) };
                await recordUsage({ t: tool.name, c: client, r: u.residence, to: u.destinations, l: u.language, ok: !r.isError, ref: r.usage?.ref });
                return ok(id, { content: [{ type: 'text', text: r.text }], ...(r.structured ? { structuredContent: r.structured } : {}), isError: !!r.isError });
            } catch (e) {
                const u = usageFromArgs(args);
                await recordUsage({ t: tool.name, c: client, r: u.residence, to: u.destinations, l: u.language, ok: false });
                if (e instanceof ToolInputError) return ok(id, { content: [{ type: 'text', text: e.message }], isError: true });
                console.error('[mcp] tool failure', tool.name, e);
                return ok(id, { content: [{ type: 'text', text: 'Erro interno ao executar a ferramenta.' }], isError: true });
            }
        }
        default:
            return err(id, -32601, `Method not found: ${method}`);
    }
}

/** Handles a raw POST body; returns the JSON response, or null when only notifications were sent (HTTP 202). */
export async function handleBody(raw: string, ctx: RequestContext = {}): Promise<object | null> {
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        return err(null, -32700, 'Parse error');
    }
    const messages = (Array.isArray(parsed) ? parsed : [parsed]) as Rpc[];
    const init = messages.find((m) => m?.method === 'initialize');
    ctx.client ??= resolveClient({ initializeName: init?.params?.clientInfo?.name, sessionId: ctx.sessionId, userAgent: ctx.userAgent });
    if (Array.isArray(parsed)) {
        if (!parsed.length) return err(null, -32600, 'Invalid Request');
        const out = (await Promise.all(parsed.map((m) => handle(m as Rpc, ctx)))).filter(Boolean) as object[];
        return out.length ? out : null;
    }
    return handle(parsed as Rpc, ctx);
}
