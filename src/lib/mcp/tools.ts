// Ferramentas expostas aos assistentes de IA pelo servidor MCP da Viagem Garantida (/mcp).
// Nomes das ferramentas em inglês (iguais aos da Voyelis); descrições e respostas em português do Brasil.
// Cotações e links de compra vêm da API HelloSafe Atlas; pagamento, dados pessoais e apólice ficam na HelloSafe.
//
// REGRA: nunca omitir franquias nem coberturas. Os campos `franchise` e `franchiseDetails` de cada garantia são passados
// tal como a HelloSafe os devolve, mesmo quando vêm em francês ou inglês (o assistente pode traduzi-los, não omiti-los).
import { getCollection } from 'astro:content';
import { getStore } from '@netlify/blobs';
import { randomBytes } from 'node:crypto';
import { AtlasError, atlasCredentials, atlasRequest, isSandboxKey } from '../insurance/atlas/client';
import { DEFAULT_RESIDENCE, quoteCurrency } from '../insurance/currency';
import { COUNTRY_CODES } from '../countries';
import { SITE, PARTNER, OPERATOR } from '../../site';
import { env } from '../insurance/env';
import { makeClickRef, withUtm } from './clients';

export const DISCLOSURE =
    `A ${SITE.name} (${SITE.url}) é uma plataforma de informação, marketing e comparação de seguros de viagem explorada pela ${OPERATOR.legalName}; não vende seguros nem dá aconselhamento personalizado. ` +
    `As ofertas, a contratação, o pagamento, os dados pessoais e o atendimento pós-venda são da ${PARTNER.legalName} (${PARTNER.name}), intermediário de seguros registrado na França no ORIAS sob o n.º ${PARTNER.orias}. ` +
    `A ${SITE.name} recebe uma comissão da ${PARTNER.name} pelas apólices contratadas através dos seus links; o viajante paga o mesmo preço.`;

/** Aviso sobre textos das seguradoras que podem chegar noutra língua (nunca omitir). */
export const LANGUAGE_NOTE =
    'Algumas descrições de coberturas e franquias vêm da seguradora através da HelloSafe e podem estar em francês ou inglês. Mostre-as sempre ao viajante: pode traduzi-las, mas não as omita nem resuma ao ponto de perder valores ou condições.';

/** Línguas do funil de cotação e contratação da HelloSafe. */
const ATLAS_LANGUAGES = ['bg', 'cs', 'da', 'de', 'el', 'en', 'es', 'et', 'fi', 'fr', 'hr', 'hu', 'is', 'it', 'lt', 'lv', 'mt', 'nl', 'no', 'pl', 'pt', 'ro', 'sk', 'sl', 'sv', 'tr'];

/** Tipos de viagem (mesmos valores da Voyelis) → intents da HelloSafe. */
const TRIP_TYPES: Record<string, string> = {
    holiday: 'forTourism',
    business: 'forTourism',
    schengen_visa: 'schengenArea',
    annual_multi_trip: 'annual',
    cancellation_only: 'cancellation',
    study_internship: 'studyInternship',
    working_holiday: 'whv',
    cruise: 'cruise',
    digital_nomad: 'digitalNomad',
    expat: 'expat',
    group: 'groupTravel',
    humanitarian: 'humanitarian',
    au_pair: 'auPair'
};

export class ToolInputError extends Error {}

type Json = Record<string, any>;
export interface ToolResult {
    text: string;
    structured?: Json;
    isError?: boolean;
    /** Factos anónimos para o contador (códigos de país, língua, referência de compra); nunca dados pessoais. */
    usage?: { residence?: string; destinations?: string[]; language?: string; ref?: string };
}
/** Contexto do pedido: que assistente está a chamar (ver clients.ts). */
export interface ToolContext {
    client: string;
}
export interface Tool {
    name: string;
    title: string;
    description: string;
    inputSchema: Json;
    annotations: Json;
    run(args: Json, ctx?: ToolContext): Promise<ToolResult>;
}

// ---------- validação ----------
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
function country(v: unknown, field: string): string {
    const c = typeof v === 'string' ? v.trim().toUpperCase() : '';
    if (!COUNTRY_CODES.has(c)) throw new ToolInputError(`${field} tem de ser um código de país ISO 3166-1 alfa-2 (ex.: "BR", "PT", "US").`);
    return c;
}
function language(v: unknown): string {
    const l = typeof v === 'string' ? v.trim().toLowerCase().slice(0, 2) : 'pt';
    return ATLAS_LANGUAGES.includes(l) ? l : 'pt';
}

/** Credenciais HelloSafe; uma chave sandbox (preços fictícios) só é aceite em Deploy Previews com ATLAS_ALLOW_SANDBOX=true. */
function credentials() {
    const creds = atlasCredentials();
    if (!creds) return undefined;
    if (isSandboxKey(creds.keyId) && (env('ATLAS_ALLOW_SANDBOX') !== 'true' || !['deploy-preview', 'branch-deploy', 'dev'].includes(env('CONTEXT') ?? ''))) return undefined;
    return creds;
}
const NOT_CONFIGURED: ToolResult = { text: 'O serviço de cotações não está configurado neste servidor.', isError: true };

// ---------- cache da sessão de cotação (só parâmetros da viagem e ofertas, sem dados pessoais) ----------
const QUOTES = 'vg-mcp-quotes';
const SESSION_TTL_MS = 6 * 60 * 60 * 1000;
interface Session {
    createdAt: number;
    trip: Json;
    language: string;
    offers: Json[];
    /** assistente que fez a pesquisa (alternativa para a atribuição do link de compra) */
    client?: string;
}
const store = () => getStore({ name: QUOTES, consistency: 'strong' });
const safeKey = (id: string) => id.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 200);
async function saveSession(id: string, s: Session) {
    try {
        await store().setJSON(safeKey(id), s);
    } catch (e) {
        console.error('[mcp] cache de sessões indisponível', e);
    }
}
async function loadSession(id: unknown): Promise<Session> {
    if (typeof id !== 'string' || !id) throw new ToolInputError('session_id é obrigatório: use o session_id devolvido por search_travel_insurance.');
    let s: Session | null = null;
    try {
        s = (await store().get(safeKey(id), { type: 'json' })) as Session | null;
    } catch (e) {
        console.error('[mcp] cache de sessões indisponível', e);
    }
    if (!s || Date.now() - s.createdAt > SESSION_TTL_MS) throw new ToolInputError('Esta sessão de cotação expirou ou não existe. Execute search_travel_insurance de novo para obter preços atualizados.');
    return s;
}

function sessionUsage(s: Session): NonNullable<ToolResult['usage']> {
    return { residence: s.trip?.countryResidence, destinations: s.trip?.arrivalCountries, language: s.language };
}

// ---------- formatação das ofertas ----------
/** Mantém, de cada garantia, o estado, o capital e a franquia (valor e detalhe) exatamente como a HelloSafe os envia. */
function compactGuarantees(g: Json | undefined): Json {
    const out: Json = {};
    for (const [slug, v] of Object.entries(g ?? {})) {
        if (!v || typeof v !== 'object') continue;
        const item: Json = {};
        for (const k of ['state', 'value', 'franchise', 'franchiseDetails']) if (v[k] !== null && v[k] !== undefined && v[k] !== '') item[k] = v[k];
        out[slug] = item;
    }
    return out;
}
function formatOffer(o: Json): Json {
    return {
        offer_id: o.id,
        rank: o.position,
        name: o.name,
        plan: o.plan,
        insurer: o.insurer?.name,
        price: o.price ? { amount: o.price.amount, currency: o.price.currency, is_starting_price: !!o.price.isStartingPrice, period: o.price.period } : undefined,
        cover_currency: o.guaranteeCurrency,
        cover: compactGuarantees(o.guarantees),
        included: o.highlights?.included ?? [],
        excluded: o.highlights?.excluded ?? [],
        documents: { ipid: o.documents?.ipidUrl, terms: o.documents?.cgvUrl }
    };
}
const money = (n: unknown, cur?: string) => (typeof n === 'number' ? `${n.toLocaleString('pt-BR')}${cur ? ` ${cur}` : ''}` : String(n));
function offerLine(o: Json): string {
    const p = o.price ? `${o.price.is_starting_price ? 'a partir de ' : ''}${money(o.price.amount, o.price.currency)}` : 'preço sob consulta';
    return `- [offer_id ${o.offer_id}] ${o.insurer ?? ''} · ${o.name ?? o.plan ?? ''}: ${p}`;
}
/** Uma linha por garantia: estado, capital e franquia (valor e detalhe), sem nada omitido. */
function coverLines(o: Json): string[] {
    return Object.entries((o.cover ?? {}) as Json).map(([slug, g]) => {
        // state "value" = capital em dinheiro; "per_day" = por dia; outros estados ("number"…) trazem um número que não é dinheiro.
        const amount = g.value === undefined ? '' : g.state === 'value' ? `capital ${money(g.value, o.cover_currency)}` : g.state === 'per_day' ? `${money(g.value, o.cover_currency)} por dia` : `valor ${money(g.value)}`;
        const parts = [g.state === 'value' && amount ? '' : g.state, amount, g.franchise !== undefined ? `franquia ${money(g.franchise, o.cover_currency)}` : '', g.franchiseDetails ? `detalhe da franquia: ${g.franchiseDetails}` : ''];
        return `- ${slug}: ${parts.filter(Boolean).join(' · ')}`;
    });
}
function atlasFailure(e: unknown): ToolResult {
    if (e instanceof AtlasError) {
        const hint =
            e.status === 429
                ? 'O serviço de cotações está ocupado; aguarde um minuto e tente de novo.'
                : e.status === 400
                  ? 'Confira os dados da viagem (datas no futuro, retorno depois da partida, códigos de país válidos).'
                  : 'O serviço de cotações está temporariamente indisponível; tente de novo em breve.';
        return { text: `Erro do serviço de cotações (${e.code}). ${hint}${e.detail ? ` Detalhe: ${typeof e.detail === 'string' ? e.detail : JSON.stringify(e.detail)}` : ''}`, isError: true };
    }
    if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')) return { text: 'O serviço de cotações não respondeu a tempo; tente de novo.', isError: true };
    console.error('[mcp] erro inesperado', e);
    return { text: 'Erro inesperado ao obter cotações; tente de novo em breve.', isError: true };
}

// ---------- conteúdo do site (guias e páginas de destino) ----------
interface Guide {
    kind: 'guide' | 'destination';
    slug: string;
    title: string;
    description: string;
    url: string;
    code?: string;
    country?: string;
}
async function allGuides(): Promise<Guide[]> {
    const dests = (await getCollection('destinos'))
        .sort((a, b) => a.data.order - b.data.order)
        .map((d) => ({ kind: 'destination' as const, slug: d.id, title: d.data.title, description: d.data.description, url: `${SITE.url}/seguro-viagem/${d.id}`, code: d.data.code, country: d.data.country }));
    const posts = (await getCollection('blog'))
        .sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf())
        .map((p) => ({ kind: 'guide' as const, slug: p.id, title: p.data.title, description: p.data.description, url: `${SITE.url}/blog/${p.id}` }));
    return [...dests, ...posts];
}
const absolute = (body: string) => body.trim().replace(/\]\(\//g, `](${SITE.url}/`);
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// ---------- ferramentas ----------
const searchTool: Tool = {
    name: 'search_travel_insurance',
    title: 'Comparar preços de seguro viagem',
    description:
        'Devolve cotações de seguro viagem em tempo real de várias seguradoras para uma viagem, a partir do marketplace HelloSafe. Pensado para residentes no Brasil: por padrão a residência é BR e os preços vêm em reais (BRL). ' +
        'Entradas: países de destino, datas da viagem e a idade de cada viajante; a cobertura de cancelamento precisa do custo total pré-pago da viagem. ' +
        'Cada oferta traz offer_id, preço, capitais e franquias de cada garantia, o que está incluído e excluído e os links para o IPID e as condições gerais. O resultado também devolve um session_id usado por get_offer_details e get_purchase_link.',
    inputSchema: {
        type: 'object',
        properties: {
            residence_country: { type: 'string', default: 'BR', description: 'País de residência do viajante, ISO 3166-1 alfa-2. Padrão "BR" (Brasil).' },
            destination_countries: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 20, description: 'Países de destino, códigos ISO alfa-2 (ex.: ["PT","ES"]).' },
            start_date: { type: 'string', format: 'date', description: 'Data de partida, AAAA-MM-DD.' },
            end_date: { type: 'string', format: 'date', description: 'Data de retorno, AAAA-MM-DD. Para seguro anual multiviagem, qualquer data dentro do ano.' },
            traveller_ages: { type: 'array', items: { type: 'integer', minimum: 0, maximum: 120 }, minItems: 1, maxItems: 50, description: 'Idade de cada viajante na data de partida.' },
            trip_type: { type: 'string', enum: Object.keys(TRIP_TYPES), default: 'holiday', description: 'Tipo de viagem ou de seguro (holiday = lazer, business = trabalho, schengen_visa = visto Schengen, annual_multi_trip = anual, cancellation_only = só cancelamento, study_internship = estudos/estágio, cruise = cruzeiro…).' },
            cancellation_cover: { type: 'boolean', default: false, description: 'Incluir cobertura de cancelamento da viagem (exige trip_cost).' },
            trip_cost: { type: 'number', minimum: 0, description: 'Custo total pré-pago da viagem para todos os viajantes, na moeda `currency`. Obrigatório com cobertura de cancelamento.' },
            trip_booked_date: { type: 'string', format: 'date', description: 'Data em que a viagem foi comprada (opcional, AAAA-MM-DD).' },
            extreme_sports: { type: 'boolean', default: false, description: 'Cobertura para esportes radicais ou de aventura.' },
            currency: { type: 'string', description: 'Moeda ISO 4217 dos preços e do custo da viagem. Padrão: BRL para residentes no Brasil, EUR para os demais.' },
            language: { type: 'string', default: 'pt', description: 'Língua das ofertas e da página de contratação HelloSafe, ISO 639-1. Padrão "pt" (português).' },
            max_offers: { type: 'integer', minimum: 1, maximum: 30, default: 10, description: 'Número máximo de ofertas a devolver.' }
        },
        required: ['destination_countries', 'start_date', 'end_date', 'traveller_ages'],
        additionalProperties: false
    },
    annotations: { title: 'Comparar preços de seguro viagem', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    async run(a, ctx) {
        const residence = a.residence_country === undefined || a.residence_country === null || a.residence_country === '' ? DEFAULT_RESIDENCE : country(a.residence_country, 'residence_country');
        if (!Array.isArray(a.destination_countries) || !a.destination_countries.length) throw new ToolInputError('destination_countries tem de indicar pelo menos um código de país ISO alfa-2.');
        const destinations = [...new Set(a.destination_countries.slice(0, 20).map((c: unknown) => country(c, 'destination_countries')))] as string[];
        if (!isDate(a.start_date) || !isDate(a.end_date)) throw new ToolInputError('start_date e end_date têm de ser datas no formato AAAA-MM-DD.');
        if (a.end_date < a.start_date) throw new ToolInputError('end_date tem de ser igual ou posterior a start_date.');
        if (!Array.isArray(a.traveller_ages) || !a.traveller_ages.length || a.traveller_ages.length > 50 || a.traveller_ages.some((n: unknown) => !Number.isInteger(n) || (n as number) < 0 || (n as number) > 120))
            throw new ToolInputError('traveller_ages tem de indicar a idade de cada viajante como número inteiro entre 0 e 120.');
        const tripType = typeof a.trip_type === 'string' && TRIP_TYPES[a.trip_type] ? a.trip_type : 'holiday';
        const cancellation = !!a.cancellation_cover || tripType === 'cancellation_only';
        if (cancellation && !(typeof a.trip_cost === 'number' && a.trip_cost >= 0)) throw new ToolInputError('trip_cost (custo total pré-pago da viagem) é obrigatório quando se pede cobertura de cancelamento. Pergunte esse valor ao viajante.');
        const currency = typeof a.currency === 'string' && /^[A-Za-z]{3}$/.test(a.currency) ? a.currency.toUpperCase() : quoteCurrency(residence);
        const lang = language(a.language);
        const max = Number.isInteger(a.max_offers) ? Math.min(Math.max(a.max_offers, 1), 30) : 10;

        const trip: Json = {
            intent: TRIP_TYPES[tripType],
            startDate: a.start_date,
            endDate: a.end_date,
            countryResidence: residence,
            arrivalCountries: destinations,
            travellers: a.traveller_ages.map((age: number) => ({ age })),
            currency,
            shouldCoverCancellation: cancellation,
            shouldCoverExtremeSports: !!a.extreme_sports,
            isAnnual: tripType === 'annual_multi_trip'
        };
        if (cancellation) trip.tripPrice = a.trip_cost;
        if (isDate(a.trip_booked_date)) trip.tripBoughtDate = a.trip_booked_date;

        const creds = credentials();
        if (!creds) return NOT_CONFIGURED;
        let data: Json;
        try {
            data = (await atlasRequest<Json>(creds, 'POST', '/api/v1/travel/quotes', { trip, language: lang })).data;
        } catch (e) {
            return atlasFailure(e);
        }
        const all: Json[] = (data.offers ?? []).map((o: Json) => formatOffer(o)).sort((x: Json, y: Json) => (x.rank ?? 999) - (y.rank ?? 999));
        const sessionId: string = data.sessionId;
        await saveSession(sessionId, { createdAt: Date.now(), trip, language: lang, offers: all, client: ctx?.client });

        // Guias da Viagem Garantida para os destinos pedidos (requisitos de entrada e coberturas a conferir).
        const guides = (await allGuides()).filter((g) => g.kind === 'destination' && g.code && destinations.includes(g.code)).map((g) => ({ country: g.country, title: g.title, url: g.url }));
        const offers = all.slice(0, max);
        const structured = {
            session_id: sessionId,
            mode: data.mode,
            trip: { residence_country: residence, destination_countries: destinations, start_date: a.start_date, end_date: a.end_date, travellers: a.traveller_ages.length, trip_type: tripType, cancellation_cover: cancellation, currency },
            quote_days: data.quote?.days,
            quote_expires_at: data.quote?.expiresAt,
            offers_total: all.length,
            offers,
            destination_guides: guides,
            next_step: 'Mostre ao viajante, para cada oferta, o preço, os capitais e as franquias. Quando ele escolher uma oferta, chame get_purchase_link com este session_id e o offer_id e entregue o URL exatamente como devolvido.',
            language_note: LANGUAGE_NOTE,
            disclosure: DISCLOSURE,
            source: data.meta?.notice
        };
        const text = all.length
            ? [
                  `${all.length} oferta(s) encontrada(s) (a mostrar ${offers.length}). session_id: ${sessionId}`,
                  ...offers.map(offerLine),
                  '',
                  'Os capitais e as franquias de cada garantia estão no resultado estruturado (campo cover) e em get_offer_details.',
                  LANGUAGE_NOTE,
                  ...(guides.length ? ['', 'Guias da Viagem Garantida para o destino:', ...guides.map((g) => `- ${g.title}: ${g.url}`)] : []),
                  '',
                  DISCLOSURE
              ].join('\n')
            : `Nenhuma oferta com preço para esta viagem (${data.unpricedCount ?? 0} sem preço, ${data.redirectOnlyCount ?? 0} só por redirecionamento). Tente outras datas ou outro tipo de viagem, ou envie o viajante para ${SITE.url}/cotacao.\n${DISCLOSURE}`;
        return { text, structured };
    }
};

const detailsTool: Tool = {
    name: 'get_offer_details',
    title: 'Detalhes de uma oferta de seguro viagem',
    description:
        'Devolve todas as coberturas de uma oferta de um resultado anterior de search_travel_insurance: cada garantia com capital e franquia (valor e detalhe), o que está incluído e excluído e os links para o IPID e as condições gerais. Alguns textos podem vir em francês ou inglês da seguradora; traduza-os se precisar, mas não os omita.',
    inputSchema: {
        type: 'object',
        properties: {
            session_id: { type: 'string', description: 'session_id devolvido por search_travel_insurance.' },
            offer_id: { type: 'integer', minimum: 1, description: 'offer_id da oferta.' }
        },
        required: ['session_id', 'offer_id'],
        additionalProperties: false
    },
    annotations: { title: 'Detalhes de uma oferta de seguro viagem', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    async run(a) {
        const s = await loadSession(a.session_id);
        const offer = s.offers.find((o) => o.offer_id === Number(a.offer_id));
        if (!offer) throw new ToolInputError(`O offer_id ${a.offer_id} não está nesta sessão de cotação. Ids válidos: ${s.offers.map((o) => o.offer_id).join(', ')}.`);
        const lines = [
            offerLine(offer),
            `IPID: ${offer.documents?.ipid ?? 'n/d'}`,
            `Condições gerais: ${offer.documents?.terms ?? 'n/d'}`,
            '',
            `Coberturas (capitais e franquias em ${offer.cover_currency ?? 'moeda da apólice'}):`,
            ...coverLines(offer),
            ...(offer.included?.length ? ['', 'Incluído:', ...offer.included.map((x: string) => `- ${x}`)] : []),
            ...(offer.excluded?.length ? ['', 'Excluído:', ...offer.excluded.map((x: string) => `- ${x}`)] : []),
            '',
            LANGUAGE_NOTE,
            'Confira sempre o IPID e as condições gerais antes de contratar.',
            '',
            DISCLOSURE
        ];
        return { text: lines.join('\n'), structured: { session_id: a.session_id, offer, language_note: LANGUAGE_NOTE, disclosure: DISCLOSURE }, usage: sessionUsage(s) };
    }
};

const linkTool: Tool = {
    name: 'get_purchase_link',
    title: 'Obter o link de contratação de uma oferta',
    description:
        'Cria um link de contratação HelloSafe para uma oferta de um resultado de search_travel_insurance. ' +
        'O link abre a página de contratação dessa oferta na HelloSafe, onde o viajante preenche os seus dados e paga; esta ferramenta não compra nem cobra nada. Os links expiram ao fim de 30 dias.',
    inputSchema: {
        type: 'object',
        properties: {
            session_id: { type: 'string', description: 'session_id devolvido por search_travel_insurance.' },
            offer_id: { type: 'integer', minimum: 1, description: 'offer_id escolhido pelo viajante.' }
        },
        required: ['session_id', 'offer_id'],
        additionalProperties: false
    },
    annotations: { title: 'Obter o link de contratação de uma oferta', readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    async run(a, ctx) {
        const s = await loadSession(a.session_id);
        const offer = s.offers.find((o) => o.offer_id === Number(a.offer_id));
        if (!offer) throw new ToolInputError(`O offer_id ${a.offer_id} não está nesta sessão de cotação. Ids válidos: ${s.offers.map((o) => o.offer_id).join(', ')}.`);
        const creds = credentials();
        if (!creds) return NOT_CONFIGURED;
        // Atribuição: a HelloSafe guarda o clickRef na subscrição e devolve-o igual no webhook de venda (data.clickRef),
        // por isso uma venda pode ser ligada ao MCP e ao assistente. Formato mcp:<assistente>:<aleatório> (ver clients.ts).
        const client = ctx?.client && ctx.client !== 'unknown' ? ctx.client : (s.client ?? 'unknown');
        const clickRef = makeClickRef(client, randomBytes(6).toString('hex'));
        // Opcional: link rastreado HelloSafe (painel → links rastreados) para separar também o canal do lado deles.
        const linkCode = env('ATLAS_MCP_LINK_CODE');
        let data: Json;
        try {
            const body = { sessionId: a.session_id, trip: s.trip, language: s.language, offerId: offer.offer_id, clickRef };
            try {
                data = (await atlasRequest<Json>(creds, 'POST', '/api/v1/travel/links', linkCode ? { ...body, linkCode } : body)).data;
            } catch (e) {
                // Um código de link errado ou arquivado nunca pode impedir o viajante de obter o link: repetir sem ele.
                if (linkCode && e instanceof AtlasError && (e.code === 'LINK_NOT_FOUND' || e.code === 'BAD_LINK_CODE')) {
                    console.error('[mcp] ATLAS_MCP_LINK_CODE recusado pela HelloSafe, a continuar sem ele');
                    data = (await atlasRequest<Json>(creds, 'POST', '/api/v1/travel/links', body)).data;
                } else throw e;
            }
        } catch (e) {
            return atlasFailure(e);
        }
        const purchaseUrl: string = typeof data.url === 'string' ? withUtm(data.url, client) : data.url;
        const structured = {
            purchase_url: purchaseUrl,
            offer: { offer_id: offer.offer_id, name: offer.name, insurer: offer.insurer, price: offer.price, documents: offer.documents },
            link_expires_at: data.expiresAt,
            mode: data.mode,
            reference: clickRef,
            disclosure: DISCLOSURE
        };
        return {
            text: [
                `Link de contratação para ${offer.insurer ?? ''} ${offer.name ?? ''} (${money(offer.price?.amount, offer.price?.currency)}):`,
                purchaseUrl,
                `Válido até ${data.expiresAt ?? 'n/d'}. O viajante preenche os seus dados e paga na HelloSafe. Antes de pagar, convém conferir as franquias e as exclusões no IPID: ${offer.documents?.ipid ?? 'n/d'}`,
                '',
                DISCLOSURE
            ].join('\n'),
            structured,
            usage: { ...sessionUsage(s), ref: clickRef }
        };
    }
};

const guidesTool: Tool = {
    name: 'search_travel_insurance_guides',
    title: 'Pesquisar guias de seguro viagem da Viagem Garantida',
    description:
        'Pesquisa os guias da Viagem Garantida para quem viaja saindo do Brasil (em português do Brasil): requisitos de entrada e seguro por destino (Portugal, Europa/Schengen, Estados Unidos, Argentina, Japão…), coberturas médicas, cancelamento, bagagem, famílias, intercâmbio, idosos, reembolso. Devolve títulos, resumos, slugs e URLs.',
    inputSchema: {
        type: 'object',
        properties: {
            query: { type: 'string', description: 'Palavras-chave, ex.: "Portugal", "visto Schengen", "cancelamento", "intercâmbio". Também aceita um código de país (ex.: "PT").' },
            limit: { type: 'integer', minimum: 1, maximum: 20, default: 8, description: 'Número máximo de guias a devolver (1-20, padrão 8).' }
        },
        additionalProperties: false
    },
    annotations: { title: 'Pesquisar guias de seguro viagem da Viagem Garantida', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    async run(a) {
        const raw = String(a.query ?? '');
        const terms = fold(raw)
            .split(/[^\p{L}\p{N}]+/u)
            .filter((t) => t.length > 1);
        const code = /^\s*[A-Za-z]{2}\s*$/.test(raw) ? raw.trim().toUpperCase() : undefined;
        const limit = Number.isInteger(a.limit) ? Math.min(Math.max(a.limit, 1), 20) : 8;
        const scored = (await allGuides())
            .map((it) => {
                const title = fold(it.title);
                const hay = fold(`${it.title} ${it.description} ${it.slug} ${it.country ?? ''}`);
                let score = terms.length ? terms.reduce((n, t) => n + (hay.includes(t) ? (title.includes(t) ? 3 : 1) : 0), 0) : 1;
                if (code && it.code === code) score += 10;
                return { it, score };
            })
            .filter((x) => x.score > 0)
            .sort((x, y) => y.score - x.score)
            .slice(0, limit)
            .map(({ it }) => ({ kind: it.kind, slug: it.slug, title: it.title, description: it.description, url: it.url }));
        return {
            text: scored.length ? scored.map((g) => `- ${g.title} (${g.slug}): ${g.description} ${g.url}`).join('\n') : 'Nenhum guia corresponde a estas palavras-chave.',
            structured: { language: 'pt-BR', results: scored }
        };
    }
};

const guideTool: Tool = {
    name: 'get_travel_insurance_guide',
    title: 'Ler um guia de seguro viagem da Viagem Garantida',
    description: 'Devolve o texto completo (Markdown), as perguntas frequentes, o URL e a data da última atualização de um guia ou página de destino da Viagem Garantida, pelo slug obtido em search_travel_insurance_guides.',
    inputSchema: {
        type: 'object',
        properties: {
            slug: { type: 'string', description: 'Slug do guia, ex.: "portugal" ou "seguro-viagem-europa-brasileiros".' }
        },
        required: ['slug'],
        additionalProperties: false
    },
    annotations: { title: 'Ler um guia de seguro viagem da Viagem Garantida', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    async run(a) {
        const slug = String(a.slug ?? '').trim();
        const dest = (await getCollection('destinos')).find((d) => d.id === slug);
        const post = dest ? undefined : (await getCollection('blog')).find((p) => p.id === slug);
        if (!dest && !post) throw new ToolInputError(`Não existe o guia "${slug}". Use search_travel_insurance_guides para encontrar os slugs.`);
        if (dest) {
            const d = dest.data;
            const url = `${SITE.url}/seguro-viagem/${slug}`;
            const body = [
                `# ${d.title}`,
                '',
                `Fonte: ${url}`,
                `Seguro obrigatório: ${d.mandatory ? 'sim' : 'não (recomendado)'}`,
                '',
                d.description,
                '',
                d.summary,
                '',
                '## O que o seguro deve incluir',
                ...d.checklist.map((c) => `- ${c}`),
                '',
                absolute(dest.body ?? ''),
                ...(d.faqs.length ? ['', '## Perguntas frequentes', '', ...d.faqs.flatMap(({ q, a: ans }) => [`**${q}**`, '', ans, ''])] : [])
            ].join('\n');
            return { text: body, structured: { kind: 'destination', title: d.title, country: d.country, code: d.code, url, language: 'pt-BR', updated: d.updatedDate.toISOString().slice(0, 10) } };
        }
        const p = post!.data;
        const url = `${SITE.url}/blog/${slug}`;
        const body = [`# ${p.title}`, '', `Fonte: ${url}`, '', p.description, '', absolute(post!.body ?? ''), ...(p.faqs.length ? ['', '## Perguntas frequentes', '', ...p.faqs.flatMap(({ q, a: ans }) => [`**${q}**`, '', ans, ''])] : [])].join('\n');
        return { text: body, structured: { kind: 'guide', title: p.title, url, language: 'pt-BR', updated: (p.updatedDate ?? p.pubDate).toISOString().slice(0, 10) } };
    }
};

export const TOOLS: Tool[] = [searchTool, detailsTool, linkTool, guidesTool, guideTool];
