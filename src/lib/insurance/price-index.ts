import { createHash } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { env } from './env';
import { hellosafeProvider } from './providers/hellosafe';
import type { QuoteOffer, TravelQuoteRequest } from './types';

/**
 * Índice de preços de seguro viagem para residentes no Brasil.
 *
 * Uma função em segundo plano (netlify/functions/indice-precos-background) pede cotações reais
 * à HelloSafe Atlas para uma grelha fixa de destinos, durações e idades, e guarda só estatísticas
 * agregadas (mínimo, mediana, n.º de ofertas) no Netlify Blobs. A página /precos-seguro-viagem lê
 * o último índice. Nunca são publicados preços de uma chave sandbox.
 */

export const INDEX_STORE = 'indice-precos';
export const INDEX_KEY = 'latest';
/** Idade do índice a partir da qual a função agendada pede uma nova recolha. */
export const MAX_AGE_DAYS = 7;

export const INDEX_DESTINATIONS: { code: string; name: string; slug: string }[] = [
    { code: 'US', name: 'Estados Unidos', slug: 'estados-unidos' },
    { code: 'AR', name: 'Argentina', slug: 'argentina' },
    { code: 'PT', name: 'Portugal', slug: 'portugal' },
    { code: 'CL', name: 'Chile', slug: 'chile' },
    { code: 'FR', name: 'França', slug: 'franca' },
    { code: 'IT', name: 'Itália', slug: 'italia' },
    { code: 'ES', name: 'Espanha', slug: 'espanha' },
    { code: 'JP', name: 'Japão', slug: 'japao' },
    { code: 'MX', name: 'México', slug: 'mexico' },
    { code: 'GB', name: 'Reino Unido', slug: 'reino-unido' },
    { code: 'UY', name: 'Uruguai', slug: 'uruguai' },
    { code: 'CA', name: 'Canadá', slug: 'canada' }
];
export const INDEX_DURATIONS = [7, 15, 30];
/** Idade de referência para todas as durações e idade sénior (só na duração de 15 dias). */
export const BASE_AGE = 35;
export const SENIOR_AGE = 65;
export const SENIOR_DURATION = 15;
/** Antecedência da viagem simulada em relação à data da recolha. */
const LEAD_DAYS = 45;

export interface IndexCell {
    destination: string;
    days: number;
    age: number;
    offers: number;
    currency: string;
    min: number | null;
    median: number | null;
    /** Maior limite de despesas médicas entre as ofertas, na moeda de garantia (quando comparável). */
    maxMedical: { value: number; currency: string } | null;
}

export interface PriceIndex {
    collectedAt: string;
    departureDate: string;
    residence: 'BR';
    mode: 'live';
    cells: IndexCell[];
}

export function indexToken(): string | undefined {
    const secret = env('ATLAS_SIGNING_SECRET');
    return secret ? createHash('sha256').update(`indice-precos:${secret}`).digest('hex') : undefined;
}

function store() {
    return getStore({ name: INDEX_STORE, consistency: 'strong' });
}

export async function loadPriceIndex(): Promise<PriceIndex | null> {
    try {
        return ((await store().get(INDEX_KEY, { type: 'json' })) as PriceIndex | null) ?? null;
    } catch (err) {
        console.warn('[indice] Netlify Blobs indisponível:', (err as Error).message);
        return null;
    }
}

export function isStale(index: PriceIndex | null): boolean {
    if (!index) return true;
    return Date.now() - new Date(index.collectedAt).getTime() > MAX_AGE_DAYS * 86_400_000;
}

function isoDate(d: Date): string {
    return d.toISOString().slice(0, 10);
}

function median(values: number[]): number | null {
    if (!values.length) return null;
    const s = [...values].sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : Math.round(((s[m - 1] + s[m]) / 2) * 100) / 100;
}

function summarise(destination: string, days: number, age: number, offers: QuoteOffer[]): IndexCell {
    const prices = offers.filter((o) => o.price.currency === 'BRL').map((o) => o.price.amount);
    const medical = offers
        .map((o) => ({ g: o.guarantees.hospitalFeesAbroad, currency: o.guaranteeCurrency }))
        .filter((x) => x.g?.state === 'value' && typeof x.g.value === 'number');
    const top = medical.sort((a, b) => (b.g!.value as number) - (a.g!.value as number))[0];
    return {
        destination,
        days,
        age,
        offers: offers.length,
        currency: 'BRL',
        min: prices.length ? Math.min(...prices) : null,
        median: median(prices),
        maxMedical: top ? { value: top.g!.value as number, currency: top.currency } : null
    };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Pede as cotações da grelha (sequencialmente, abaixo da quota de 60 pedidos/minuto) e guarda o índice. */
export async function collectPriceIndex(): Promise<PriceIndex | null> {
    if (!hellosafeProvider.isConfigured()) {
        console.warn('[indice] HelloSafe não configurada: recolha cancelada.');
        return null;
    }
    const start = new Date(Date.now() + LEAD_DAYS * 86_400_000);
    const departureDate = isoDate(start);
    const jobs: { destination: string; days: number; age: number }[] = [];
    for (const d of INDEX_DESTINATIONS) {
        for (const days of INDEX_DURATIONS) jobs.push({ destination: d.code, days, age: BASE_AGE });
        jobs.push({ destination: d.code, days: SENIOR_DURATION, age: SENIOR_AGE });
    }

    const cells: IndexCell[] = [];
    let sandbox = false;
    for (const job of jobs) {
        const end = new Date(start.getTime() + (job.days - 1) * 86_400_000);
        const req: TravelQuoteRequest = {
            residence: 'BR',
            destinations: [job.destination],
            departureDate,
            returnDate: isoDate(end),
            purpose: 'lazer',
            travellers: [{ age: job.age }],
            cancellation: false,
            extremeSports: false
        };
        try {
            const { result } = await hellosafeProvider.quote(req, `IDX-${job.destination}-${job.days}-${job.age}`);
            if (result.status === 'offers') {
                if (result.mode !== 'live') sandbox = true;
                cells.push(summarise(job.destination, job.days, job.age, result.offers));
            } else {
                cells.push(summarise(job.destination, job.days, job.age, []));
            }
        } catch (err) {
            console.error(`[indice] ${job.destination} ${job.days}d ${job.age}a falhou:`, (err as Error).message);
        }
        await sleep(1500);
    }

    if (sandbox) {
        console.warn('[indice] Chave sandbox: índice não publicado.');
        return null;
    }
    if (cells.filter((c) => c.min !== null).length < jobs.length / 2) {
        console.warn(`[indice] Poucas cotações válidas (${cells.length}/${jobs.length}): índice anterior mantido.`);
        return null;
    }

    const index: PriceIndex = { collectedAt: new Date().toISOString(), departureDate, residence: 'BR', mode: 'live', cells };
    await store().setJSON(INDEX_KEY, index);
    await store().setJSON(`historico/${index.collectedAt.slice(0, 10)}`, index);
    console.log(`[indice] Índice guardado: ${cells.length} células.`);
    return index;
}
