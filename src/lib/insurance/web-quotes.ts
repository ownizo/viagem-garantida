// Cotação e contratação do comparador do site (src/components/QuoteForm.astro), pela API HelloSafe Atlas.
//
// 1. POST /api/cotacao  → ofertas em tempo real para uma viagem, mostradas com o design da Viagem Garantida. Os parâmetros
//                          da viagem ficam 6 horas numa chave aleatória (Netlify Blobs, loja "vg-mcp-quotes", prefixo web_,
//                          apagada pela função agendada prune-mcp-quotes).
// 2. POST /api/checkout → cria o link de contratação da HelloSafe para a oferta escolhida (clickRef web:<aleatório>, para a
//                          venda ser atribuída ao site) e devolve-o com embed=1, para abrir numa janela na mesma página.
// Nenhum dado pessoal passa pela Viagem Garantida: o viajante preenche os dados e paga na HelloSafe.
import { getStore } from '@netlify/blobs';
import { randomBytes } from 'node:crypto';
import { hellosafeProvider } from './providers/hellosafe';
import { quoteRequestSchema, toDomain } from './schema';
import { DEFAULT_RESIDENCE } from './currency';
import type { ProviderSession, QuoteOffer, TripPurpose } from './types';

const STORE = 'vg-mcp-quotes';
const TTL_MS = 6 * 60 * 60 * 1000;
const store = () => getStore({ name: STORE, consistency: 'strong' });

/** Para residentes no Brasil, estes tipos de viagem não têm ofertas próprias (dez. 2026): cotam como lazer. */
export const EMPTY_FOR_BR: readonly string[] = ['cancelamento', 'anual', 'nomada'];

/** Garantias mostradas em cada oferta, por esta ordem (rótulos em QuoteForm.astro). */
export const CARD_COVER = ['hospitalFeesAbroad', 'rapatriationAssistance', 'cancelTrip', 'suitcaseInsurance', 'privateRc'] as const;

interface WebSession {
    createdAt: number;
    session: ProviderSession;
    offerIds: number[];
    link?: Record<number, { url: string; ref: string }>;
}

export class QuoteInputError extends Error {
    constructor(public readonly field: string) {
        super(`invalid ${field}`);
    }
}

export const isWebKey = (k: unknown): k is string => typeof k === 'string' && /^[a-z0-9]{12}$/.test(k);
const newKey = () => {
    const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789';
    return Array.from(randomBytes(12), (b) => alphabet[b % alphabet.length]).join('');
};

function cardOffer(o: QuoteOffer) {
    const cover: Record<string, { state: string; value?: number | null; franchise?: number }> = {};
    for (const slug of CARD_COVER) {
        const g = o.guarantees?.[slug];
        if (g && g.state && !['not_available', 'not_covered', 'excluded'].includes(g.state)) cover[slug] = { state: g.state, value: g.value, franchise: g.franchise };
    }
    const m = o.guarantees?.hospitalFeesAbroad;
    return {
        id: o.offerId,
        rank: o.position,
        insurer: o.insurer,
        name: o.productName ?? o.plan,
        price: { amount: o.price.amount, currency: o.price.currency, is_starting_price: o.price.isStartingPrice },
        coverCurrency: o.guaranteeCurrency,
        medical: m?.state === 'value' && typeof m.value === 'number' ? m.value : m?.state === 'actual_costs' || m?.state === 'unlimited' ? Number.MAX_SAFE_INTEGER : 0,
        cover,
        documents: { ipid: o.documents.ipidUrl ?? undefined, terms: o.documents.cgvUrl ?? undefined }
    };
}

export async function webQuote(input: Record<string, unknown>) {
    const residence = String(input.residence ?? DEFAULT_RESIDENCE).toUpperCase();
    let purpose = String(input.purpose ?? 'lazer');
    if (residence === DEFAULT_RESIDENCE && EMPTY_FOR_BR.includes(purpose)) purpose = 'lazer';
    const parsed = quoteRequestSchema.safeParse({ ...input, residence, purpose });
    if (!parsed.success) throw new QuoteInputError(String(parsed.error.issues[0]?.path?.[0] ?? 'trip'));
    if (!hellosafeProvider.isConfigured()) throw new Error('NOT_CONFIGURED');
    const req = toDomain(parsed.data);
    const key = newKey();
    const { result, session } = await hellosafeProvider.quote(req, `WEB-${key}`);
    const offers = result.status === 'offers' ? [...result.offers].sort((a, b) => a.position - b.position) : [];
    if (offers.length && session) {
        try {
            await store().setJSON(`web_${key}`, { createdAt: Date.now(), session, offerIds: offers.map((o) => o.offerId) } satisfies WebSession);
        } catch (e) {
            console.error('[cotacao] cache indisponível', (e as Error).message);
        }
    }
    return { key, purpose: purpose as TripPurpose, residence, expiresAt: result.status === 'offers' ? (result.expiresAt ?? null) : null, offers: offers.map(cardOffer) };
}

/** Link de contratação HelloSafe para uma oferta; null quando a cotação expirou (6 horas). */
export async function webCheckout(key: string, offerId: number): Promise<{ url: string; embedUrl: string } | null> {
    let s: WebSession | null = null;
    try {
        s = (await store().get(`web_${key}`, { type: 'json' })) as WebSession | null;
    } catch (e) {
        console.error('[checkout] cache indisponível', (e as Error).message);
    }
    if (!s || Date.now() - s.createdAt > TTL_MS || !s.offerIds.includes(offerId)) return null;
    const residence = (s.session.trip as { countryResidence?: string })?.countryResidence;
    const cached = s.link?.[offerId];
    if (cached) return { url: cached.url, embedUrl: await embedUrl(cached.url, residence) };
    const ref = `web:${randomBytes(6).toString('hex')}`;
    const link = await hellosafeProvider.checkout(s.session, offerId, ref);
    try {
        await store().setJSON(`web_${key}`, { ...s, link: { ...(s.link ?? {}), [offerId]: { url: link.url, ref } } } satisfies WebSession);
    } catch {
        /* o link funciona na mesma */
    }
    return { url: link.url, embedUrl: await embedUrl(link.url, residence) };
}

/**
 * O link Atlas (atlas.hellosafe.com/r/…) conta o clique e redireciona para a página de contratação, perdendo parâmetros
 * desconhecidos. Seguimos os redirecionamentos aqui (só domínios HelloSafe) para que embed=1 chegue à própria página.
 * Para residentes no Brasil, page_format=pt-br mostra a página em reais, como em hellosafe.com.br.
 */
async function embedUrl(url: string, residence?: string): Promise<string> {
    let current = url;
    try {
        for (let hop = 0; hop < 4; hop++) {
            const host = new URL(current).hostname;
            if (!host.endsWith('hellosafe.com') || host !== 'atlas.hellosafe.com') break;
            const res = await fetch(current, { redirect: 'manual', signal: AbortSignal.timeout(5000), headers: { 'user-agent': 'Mozilla/5.0 (Viagem Garantida checkout)' } });
            const next = res.headers.get('location');
            if (!next || res.status < 300 || res.status >= 400) break;
            current = new URL(next, current).toString();
        }
    } catch (e) {
        console.error('[checkout] redirecionamento não resolvido', (e as Error).message);
        current = url;
    }
    try {
        const u = new URL(current);
        u.searchParams.set('embed', '1');
        if (residence === DEFAULT_RESIDENCE) u.searchParams.set('page_format', 'pt-br');
        return u.toString();
    } catch {
        return current;
    }
}
