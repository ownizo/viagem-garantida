// API de parceiros Viator v2 (afiliado). Só no servidor: a chave nunca chega ao navegador.
// Env (Netlify, escopo Functions): VIATOR_API_KEY e, opcionalmente, VIATOR_API_BASE_URL (padrão: produção).
// Especificação: OpenAPI Viator Partner API (https://api.viator.com/partner e https://api.sandbox.viator.com/partner).
// Mesma integração da Voyelis, adaptada: conteúdo em português do Brasil (Accept-Language pt-BR) e preços em reais.
import { env } from './insurance/env';

const DEFAULT_BASE = 'https://api.viator.com/partner';

/** Língua dos textos da Viator para todo o site (português do Brasil). */
export const VIATOR_LANG = 'pt-BR';
/** Moeda padrão: o público da Viagem Garantida mora no Brasil. */
export const DEFAULT_CURRENCY = 'BRL';

/** Moedas aceitas por /products/search e /search/freetext (especificação Viator). */
export const CURRENCIES = ['AED', 'ARS', 'AUD', 'BRL', 'CAD', 'CHF', 'CLP', 'CNY', 'COP', 'DKK', 'EUR', 'FJD', 'GBP', 'HKD', 'IDR', 'ILS', 'INR', 'ISK', 'JPY', 'KRW', 'MXN', 'MYR', 'NOK', 'NZD', 'PEN', 'PHP', 'PLN', 'SEK', 'SGD', 'THB', 'TRY', 'TWD', 'USD', 'VND', 'ZAR'] as const;

export class ViatorError extends Error {
    constructor(
        message: string,
        public status: number
    ) {
        super(message);
    }
}

export const viatorConfigured = () => Boolean(env('VIATOR_API_KEY'));

export async function viator<T>(path: string, init: { method?: 'GET' | 'POST'; body?: unknown; lang?: string } = {}): Promise<T> {
    const key = env('VIATOR_API_KEY');
    if (!key) throw new ViatorError('Viator API key is not configured', 503);
    const base = (env('VIATOR_API_BASE_URL') ?? DEFAULT_BASE).replace(/\/$/, '');
    const res = await fetch(`${base}${path}`, {
        method: init.method ?? 'GET',
        headers: {
            'exp-api-key': key,
            Accept: 'application/json;version=2.0',
            'Accept-Language': init.lang ?? VIATOR_LANG,
            'Accept-Encoding': 'gzip',
            ...(init.body ? { 'Content-Type': 'application/json' } : {})
        },
        body: init.body ? JSON.stringify(init.body) : undefined,
        signal: AbortSignal.timeout(20_000)
    });
    if (!res.ok) {
        const text = await res.text().catch(() => '');
        console.error(`[viator] ${init.method ?? 'GET'} ${path} -> ${res.status} ${text.slice(0, 300)}`);
        throw new ViatorError(`Viator responded ${res.status}`, res.status);
    }
    return (await res.json()) as T;
}

/* ---------- Types (only the fields used) ---------- */

type ImageVariant = { url: string; width: number; height: number };
type RawImage = { isCover?: boolean; variants?: ImageVariant[] };
type RawDuration = { fixedDurationInMinutes?: number; variableDurationFromMinutes?: number; variableDurationToMinutes?: number; unstructuredDuration?: string };
type RawSummary = {
    productCode: string;
    title: string;
    description?: string;
    images?: RawImage[];
    reviews?: { totalReviews?: number; combinedAverageRating?: number };
    duration?: RawDuration;
    pricing?: { summary?: { fromPrice?: number; fromPriceBeforeDiscount?: number }; currency?: string };
    productUrl?: string;
    flags?: string[];
};

export type ExperienceCard = {
    code: string;
    title: string;
    blurb: string;
    image: string | null;
    rating: number | null;
    reviews: number;
    minutes: [number, number] | null;
    durationText: string | null;
    price: number | null;
    priceBefore: number | null;
    currency: string;
    url: string | null;
    flags: string[];
};

export type Destination = { id: string; name: string; type: string; path: string };

/* ---------- Mappers ---------- */

function pickImage(images: RawImage[] | undefined, minWidth: number): string | null {
    if (!images?.length) return null;
    const img = images.find((i) => i.isCover) ?? images[0];
    const variants = [...(img.variants ?? [])].sort((a, b) => a.width - b.width);
    return (variants.find((v) => v.width >= minWidth) ?? variants[variants.length - 1])?.url ?? null;
}

const stripTags = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

/** Duration as minutes (formatted in the page's language by the browser); free text when Viator gives no numbers. */
function minutes(d: RawDuration | undefined): Pick<ExperienceCard, 'minutes' | 'durationText'> {
    if (!d) return { minutes: null, durationText: null };
    if (d.fixedDurationInMinutes) return { minutes: [d.fixedDurationInMinutes, d.fixedDurationInMinutes], durationText: null };
    if (d.variableDurationFromMinutes) return { minutes: [d.variableDurationFromMinutes, d.variableDurationToMinutes ?? d.variableDurationFromMinutes], durationText: null };
    return { minutes: null, durationText: d.unstructuredDuration ?? null };
}

export function toCard(p: RawSummary, currency: string): ExperienceCard {
    const desc = stripTags(p.description ?? '');
    return {
        code: p.productCode,
        title: p.title,
        blurb: desc.length > 180 ? `${desc.slice(0, 177).replace(/\s\S*$/, '')}…` : desc,
        image: pickImage(p.images, 480),
        rating: p.reviews?.combinedAverageRating ? Math.round(p.reviews.combinedAverageRating * 10) / 10 : null,
        reviews: p.reviews?.totalReviews ?? 0,
        ...minutes(p.duration),
        price: p.pricing?.summary?.fromPrice ?? null,
        priceBefore: p.pricing?.summary?.fromPriceBeforeDiscount ?? null,
        currency: p.pricing?.currency ?? currency,
        url: p.productUrl ?? null,
        flags: p.flags ?? []
    };
}

/* ---------- Destinations (cached per language for 12 h per function instance) ---------- */

type RawDestination = { destinationId: number; name: string; type: string; parentDestinationId?: number };
const destCache = new Map<string, { at: number; list: Destination[] }>();

export async function destinations(lang: string = VIATOR_LANG): Promise<Destination[]> {
    const hit = destCache.get(lang);
    if (hit && Date.now() - hit.at < 12 * 3600_000) return hit.list;
    const data = await viator<{ destinations: RawDestination[] }>('/destinations', { lang });
    const byId = new Map(data.destinations.map((d) => [d.destinationId, d]));
    const path = (d: RawDestination) => {
        const names: string[] = [];
        let cur: RawDestination | undefined = d;
        let guard = 0;
        while (cur && guard++ < 8) {
            names.push(cur.name);
            cur = cur.parentDestinationId && cur.parentDestinationId !== cur.destinationId ? byId.get(cur.parentDestinationId) : undefined;
        }
        return names.length > 2 ? `${names[0]}, ${names[names.length - 2]}` : names.join(', ');
    };
    const list = data.destinations.map((d) => ({ id: String(d.destinationId), name: d.name, type: d.type, path: path(d) }));
    destCache.set(lang, { at: Date.now(), list });
    return list;
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const RANK: Record<string, number> = { CITY: 0, TOWN: 1, VILLAGE: 2, ISLAND: 3, NEIGHBORHOOD: 4, REGION: 5, NATIONAL_PARK: 6, STATE: 7, PROVINCE: 7, COUNTRY: 8 };

/** Autocomplete: exact name, then prefix, then contains; cities before regions and countries. */
export function matchDestinations(list: Destination[], query: string, limit = 10): Destination[] {
    const q = norm(query.trim());
    if (q.length < 2) return [];
    return list
        .map((d) => {
            const n = norm(d.name);
            const score = n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : norm(d.path).includes(q) ? 3 : 9;
            return { d, score: score * 10 + (RANK[d.type] ?? 6) };
        })
        .filter((x) => x.score < 90)
        .sort((a, b) => a.score - b.score || a.d.name.length - b.d.name.length)
        .slice(0, limit)
        .map((x) => x.d);
}

/* ---------- Product search ---------- */

export const SORTS = {
    recommended: { sort: 'DEFAULT' },
    rating: { sort: 'TRAVELER_RATING', order: 'DESCENDING' },
    'price-asc': { sort: 'PRICE', order: 'ASCENDING' },
    'price-desc': { sort: 'PRICE', order: 'DESCENDING' },
    'duration-asc': { sort: 'ITINERARY_DURATION', order: 'ASCENDING' },
    newest: { sort: 'DATE_ADDED', order: 'DESCENDING' }
} as const;
export type SortKey = keyof typeof SORTS;
export const FLAGS = ['FREE_CANCELLATION', 'SKIP_THE_LINE', 'PRIVATE_TOUR', 'SPECIAL_OFFER', 'LIKELY_TO_SELL_OUT', 'NEW_ON_VIATOR'] as const;

export type SearchInput = {
    destination: string;
    sort: SortKey;
    flags: string[];
    minPrice?: number;
    maxPrice?: number;
    minRating?: number;
    maxDuration?: number;
    page: number;
    perPage: number;
    currency: string;
    lang: string;
};

export async function searchProducts(input: SearchInput): Promise<{ total: number; items: ExperienceCard[] }> {
    const filtering: Record<string, unknown> = { destination: input.destination };
    if (input.flags.length) filtering.flags = input.flags;
    if (input.minPrice != null) filtering.lowestPrice = input.minPrice;
    if (input.maxPrice != null) filtering.highestPrice = input.maxPrice;
    if (input.minRating) filtering.rating = { from: input.minRating, to: 5 };
    if (input.maxDuration) filtering.durationInMinutes = { from: 0, to: input.maxDuration };
    const data = await viator<{ products?: RawSummary[]; totalCount?: number }>('/products/search', {
        method: 'POST',
        lang: input.lang,
        body: { filtering, sorting: SORTS[input.sort], pagination: { start: (input.page - 1) * input.perPage + 1, count: Math.min(50, input.perPage) }, currency: input.currency }
    });
    return { total: data.totalCount ?? 0, items: (data.products ?? []).map((p) => toCard(p, input.currency)) };
}

export async function freeText(term: string, currency: string, page: number, perPage: number, lang: string) {
    const data = await viator<{
        products?: { totalCount?: number; results?: RawSummary[] };
        destinations?: { totalCount?: number; results?: { id: number | string; name: string; parentDestinationName?: string }[] };
    }>('/search/freetext', {
        method: 'POST',
        lang,
        body: {
            searchTerm: term,
            searchTypes: [
                { searchType: 'PRODUCTS', pagination: { start: (page - 1) * perPage + 1, count: Math.min(50, perPage) } },
                { searchType: 'DESTINATIONS', pagination: { start: 1, count: 6 } }
            ],
            currency
        }
    });
    return {
        total: data.products?.totalCount ?? 0,
        items: (data.products?.results ?? []).map((p) => toCard(p, currency)),
        destinations: (data.destinations?.results ?? []).map((d) => ({ id: String(d.id), name: d.name, path: d.parentDestinationName ? `${d.name}, ${d.parentDestinationName}` : d.name }))
    };
}

/* ---------- Exchange rates (cached 6 h) ---------- */

const rateCache = new Map<string, { at: number; rate: number }>();
export async function exchangeRate(from: string, to: string): Promise<number | null> {
    if (from === to) return 1;
    const key = `${from}>${to}`;
    const hit = rateCache.get(key);
    if (hit && Date.now() - hit.at < 6 * 3600_000) return hit.rate;
    try {
        const data = await viator<{ rates?: { sourceCurrency: string; targetCurrency: string; rate: number }[] }>('/exchange-rates', {
            method: 'POST',
            body: { sourceCurrencies: [from], targetCurrencies: [to] }
        });
        const rate = data.rates?.find((r) => r.sourceCurrency === from && r.targetCurrency === to)?.rate;
        if (!rate || !Number.isFinite(rate)) return null;
        rateCache.set(key, { at: Date.now(), rate });
        return rate;
    } catch {
        return null;
    }
}

/* ---------- Product detail ---------- */

type Item = { otherDescription?: string; typeDescription?: string; description?: string };
type RawProduct = RawSummary & {
    inclusions?: Item[];
    exclusions?: Item[];
    additionalInfo?: { description?: string }[];
    cancellationPolicy?: { description?: string };
    itinerary?: { duration?: RawDuration };
    logistics?: { start?: { description?: string }[]; travelerPickup?: { additionalInfo?: string } };
    pricingInfo?: { type?: string; ageBands?: { ageBand: string; startAge?: number; endAge?: number; minTravelersPerBooking?: number; maxTravelersPerBooking?: number }[] };
    productOptions?: { productOptionCode: string; title?: string; description?: string }[];
    languageGuides?: { language?: string }[];
};

export type ExperienceDetail = ExperienceCard & {
    description: string;
    images: string[];
    inclusions: string[];
    exclusions: string[];
    info: string[];
    cancellation: string | null;
    meetingPoint: string | null;
    perPerson: boolean;
    languages: string[];
    ageBands: AgeBand[];
    options: ProductOption[];
};

const itemText = (i: Item) => stripTags(i.otherDescription || i.description || i.typeDescription || '');

export async function productDetail(code: string, wanted: string, lang: string): Promise<ExperienceDetail> {
    const p = await viator<RawProduct>(`/products/${encodeURIComponent(code)}`, { lang });
    // Schedules give the "from" price in the supplier's currency: convert it to the visitor's.
    let price: { fromPrice?: number } | undefined;
    let currency = wanted;
    try {
        const sched = await viator<{ summary?: { fromPrice?: number }; currency?: string }>(`/availability/schedules/${encodeURIComponent(code)}`);
        const supplier = sched.currency ?? wanted;
        const from = sched.summary?.fromPrice;
        if (from != null) {
            const rate = await exchangeRate(supplier, wanted);
            if (rate != null) price = { fromPrice: Math.round(from * rate * 100) / 100 };
            else {
                price = { fromPrice: from };
                currency = supplier;
            }
        }
    } catch {
        /* price stays unknown; the Viator page shows it */
    }
    const card = toCard({ ...p, duration: p.itinerary?.duration ?? p.duration, pricing: price ? { summary: price, currency } : undefined }, currency);
    const images = (p.images ?? [])
        .map((img) => {
            const v = [...(img.variants ?? [])].sort((a, b) => a.width - b.width);
            return (v.find((x) => x.width >= 900) ?? v[v.length - 1])?.url;
        })
        .filter((u): u is string => Boolean(u))
        .slice(0, 12);
    return {
        ...card,
        description: stripTags(p.description ?? ''),
        images,
        inclusions: (p.inclusions ?? []).map(itemText).filter(Boolean),
        exclusions: (p.exclusions ?? []).map(itemText).filter(Boolean),
        info: (p.additionalInfo ?? []).map((i) => stripTags(i.description ?? '')).filter(Boolean).slice(0, 10),
        cancellation: p.cancellationPolicy?.description ? stripTags(p.cancellationPolicy.description) : null,
        meetingPoint:
            p.logistics?.start?.map((s) => stripTags(s.description ?? '')).filter(Boolean)[0] ??
            (p.logistics?.travelerPickup?.additionalInfo ? stripTags(p.logistics.travelerPickup.additionalInfo) : null),
        perPerson: p.pricingInfo?.type !== 'UNIT',
        languages: [...new Set((p.languageGuides ?? []).map((l) => l.language).filter((l): l is string => Boolean(l)))],
        ageBands: (p.pricingInfo?.ageBands ?? []).map((a) => ({ band: a.ageBand, startAge: a.startAge ?? null, endAge: a.endAge ?? null, min: a.minTravelersPerBooking ?? 0, max: a.maxTravelersPerBooking ?? 15 })),
        options: (p.productOptions ?? []).map((o) => ({ code: o.productOptionCode, title: stripTags(o.title ?? ''), description: stripTags(o.description ?? '') }))
    };
}

export function safeCurrency(c: unknown): string {
    return typeof c === 'string' && (CURRENCIES as readonly string[]).includes(c.toUpperCase()) ? c.toUpperCase() : DEFAULT_CURRENCY;
}

/* ---------- Availability calendar, exact price for a date, traveller reviews (Full Access) ---------- */

export type AgeBand = { band: string; startAge: number | null; endAge: number | null; min: number; max: number };
export type ProductOption = { code: string; title: string; description: string };

type Season = {
    startDate: string;
    endDate?: string;
    pricingRecords?: { daysOfWeek?: string[]; timedEntries?: { startTime: string; unavailableDates?: { date: string }[] }[]; unavailableDates?: { date: string }[] }[];
};
const DOW = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Bookable dates (next `days` days) from the product's availability schedules. */
export async function availableDates(code: string, days = 240): Promise<string[]> {
    const data = await viator<{ bookableItems?: { seasons?: Season[] }[] }>(`/availability/schedules/${encodeURIComponent(code)}`);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const limit = new Date(today.getTime() + days * 86400_000);
    const out = new Set<string>();
    for (const item of data.bookableItems ?? []) {
        for (const season of item.seasons ?? []) {
            const start = new Date(`${season.startDate}T00:00:00Z`);
            const end = season.endDate ? new Date(`${season.endDate}T00:00:00Z`) : limit;
            for (const rec of season.pricingRecords ?? []) {
                const dows = new Set(rec.daysOfWeek ?? DOW);
                const closed = new Set((rec.unavailableDates ?? []).map((u) => u.date));
                for (let d = new Date(Math.max(start.getTime(), today.getTime())); d <= end && d <= limit; d = new Date(d.getTime() + 86400_000)) {
                    const day = iso(d);
                    if (out.has(day) || closed.has(day) || !dows.has(DOW[d.getUTCDay()])) continue;
                    const entries = rec.timedEntries ?? [];
                    // Timed products: the day is bookable when at least one start time is not blocked.
                    if (!entries.length || entries.some((e) => !(e.unavailableDates ?? []).some((u) => u.date === day))) out.add(day);
                }
            }
        }
    }
    return [...out].sort();
}

export type OptionPrice = {
    optionCode: string;
    startTime: string | null;
    available: boolean;
    reason: string | null;
    total: number | null;
    totalBefore: number | null;
    remaining: number | null;
};

/** Exact price and availability for one date and one group of travellers. */
export async function checkAvailability(code: string, date: string, pax: { band: string; count: number }[], currency: string): Promise<{ currency: string; items: OptionPrice[] }> {
    type Price = { recommendedRetailPrice?: number };
    const data = await viator<{
        currency?: string;
        bookableItems?: {
            productOptionCode?: string;
            startTime?: string;
            available?: boolean;
            unavailableReason?: string;
            capacity?: { remainingCapacity?: number };
            totalPrice?: { price?: Price; priceBeforeDiscount?: Price };
        }[];
    }>('/availability/check', {
        method: 'POST',
        body: { productCode: code, travelDate: date, currency, paxMix: pax.filter((p) => p.count > 0).map((p) => ({ ageBand: p.band, numberOfTravelers: p.count })) }
    });
    const items = (data.bookableItems ?? []).map((b) => ({
        optionCode: b.productOptionCode ?? '',
        startTime: b.startTime ?? null,
        available: b.available === true,
        reason: b.unavailableReason ?? null,
        total: b.totalPrice?.price?.recommendedRetailPrice ?? null,
        totalBefore: b.totalPrice?.priceBeforeDiscount?.recommendedRetailPrice ?? null,
        remaining: b.capacity?.remainingCapacity ?? null
    }));
    items.sort((a, b) => Number(b.available) - Number(a.available) || (a.startTime ?? '').localeCompare(b.startTime ?? ''));
    return { currency: data.currency ?? currency, items };
}

export type Review = { rating: number; title: string; text: string; author: string; date: string; provider: string; photos: string[]; translated: boolean };

/** Traveller reviews and photos. Not cached and not stored: always the latest Viator response (Viator rules). */
export async function productReviews(code: string, lang: string, start: number, count: number): Promise<{ total: number; counts: Record<string, number>; reviews: Review[] }> {
    const data = await viator<{
        reviews?: { rating?: number; title?: string; text?: string; userName?: string; publishedDate?: string; provider?: string; machineTranslated?: boolean; photosInfo?: { photoVersions?: { width: number; url: string }[] }[] }[];
        totalReviewsSummary?: { totalReviews?: number; reviewCountTotals?: { rating: number; count: number }[] };
        filteredReviewsSummary?: { totalReviews?: number };
    }>('/reviews/product', {
        method: 'POST',
        lang,
        body: { productCode: code, provider: 'ALL', start, count, sortBy: 'MOST_RECENT', reviewsForNonPrimaryLocale: true, showMachineTranslated: true }
    });
    const pickPhoto = (v: { width: number; url: string }[] = []) => [...v].sort((a, b) => a.width - b.width).find((x) => x.width >= 300)?.url ?? v[v.length - 1]?.url;
    return {
        total: data.filteredReviewsSummary?.totalReviews ?? data.totalReviewsSummary?.totalReviews ?? 0,
        counts: Object.fromEntries((data.totalReviewsSummary?.reviewCountTotals ?? []).map((c) => [String(c.rating), c.count])),
        reviews: (data.reviews ?? []).map((r) => ({
            rating: r.rating ?? 0,
            title: r.title ?? '',
            text: (r.text ?? '').replace(/<[^>]+>/g, ' ').trim(),
            author: r.userName ?? '',
            date: (r.publishedDate ?? '').slice(0, 10),
            provider: r.provider ?? '',
            photos: (r.photosInfo ?? []).map((p) => pickPhoto(p.photoVersions)).filter((u): u is string => Boolean(u)).slice(0, 6),
            translated: r.machineTranslated === true
        }))
    };
}
