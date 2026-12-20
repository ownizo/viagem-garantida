// Ferramentas MCP de passeios, ingressos, bate-voltas e traslados do aeroporto (catálogo Viator de afiliado).
// A Viator vende e realiza as reservas; a Viagem Garantida pode receber comissão. Nenhum dado pessoal é usado ou guardado.
// Nomes das ferramentas iguais aos da Voyelis; descrições e respostas em português do Brasil, preços em reais por padrão.
import { SITE } from '../../site';
import { ViatorError, destinations, freeText, matchDestinations, productDetail, safeCurrency, searchProducts, viatorConfigured, type ExperienceCard, type SortKey } from '../viator';
import { ToolInputError, type Tool, type ToolResult } from './tools';

const PAGE = `${SITE.url}/passeios`;

const NOTE =
    'Mostre cada passeio com o título, a avaliação, a duração e o preço "a partir de" exatamente como vieram, e dê booking_url como link clicável. ' +
    'A reserva, o pagamento, os ingressos, as alterações e os reembolsos são feitos na Viator (grupo Tripadvisor), não na Viagem Garantida; os preços são "a partir de" e podem mudar conforme a data. ' +
    'Se o viajante reservar uma atividade (passeio de barco, trilha, mergulho, esqui, esportes de aventura), sugira conferir se o seguro viagem cobre essa atividade e ofereça search_travel_insurance.';

const SORT_KEYS = ['recommended', 'rating', 'price-asc', 'price-desc', 'duration-asc', 'newest'] as const;

const duration = (c: ExperienceCard) => (c.minutes ? (c.minutes[0] === c.minutes[1] ? `${c.minutes[0]} min` : `${c.minutes[0]}-${c.minutes[1]} min`) : c.durationText);
const shape = (c: ExperienceCard) => ({
    product_code: c.code,
    title: c.title,
    rating: c.rating,
    reviews: c.reviews,
    duration: duration(c),
    from_price: c.price,
    currency: c.currency,
    free_cancellation: c.flags.includes('FREE_CANCELLATION'),
    booking_url: c.url
});
const line = (e: ReturnType<typeof shape>) =>
    `- ${e.title}${e.rating ? ` (${e.rating}★, ${e.reviews} avaliações)` : ''}${e.duration ? `, ${e.duration}` : ''}${e.from_price != null ? `, a partir de ${e.from_price} ${e.currency}` : ''}${e.free_cancellation ? ', cancelamento grátis' : ''}. Reservar: ${e.booking_url} [código ${e.product_code}]`;

function unavailable(e?: unknown): ToolResult {
    if (e) console.error('[mcp] falha Viator', e);
    return { text: `O catálogo de passeios não está disponível no momento. O viajante pode consultá-lo em ${PAGE}.`, isError: true };
}

const searchExperiences: Tool = {
    name: 'search_experiences',
    title: 'Buscar passeios, ingressos e atividades',
    description:
        'Encontra passeios, ingressos de atrações, bate-voltas, tours gastronômicos, passeios de barco, passeios a pé e traslados do aeroporto num destino, do catálogo Viator (mais de 300 mil atividades em mais de 2.500 destinos). ' +
        'Use quando o viajante perguntar o que fazer em algum lugar, quiser um passeio ou ingresso, ou precisar de traslado do aeroporto. Informe um destino (cidade, região ou país) e, se quiser, uma palavra-chave. ' +
        'Devolve títulos em português, avaliações, durações, preços "a partir de" (em reais por padrão) e links de reserva da Viator. Somente leitura; a reserva e o pagamento são feitos na Viator.',
    inputSchema: {
        type: 'object',
        properties: {
            destination: { type: 'string', description: 'Cidade, região ou país, ex.: "Lisboa", "Orlando", "Buenos Aires".' },
            query: { type: 'string', description: 'Palavra-chave opcional, ex.: "traslado aeroporto", "passeio de barco", "sem fila", "gastronomia".' },
            sort: { type: 'string', enum: [...SORT_KEYS], default: 'recommended' },
            max_price: { type: 'number', description: 'Preço "a partir de" máximo, na moeda escolhida.' },
            free_cancellation_only: { type: 'boolean', default: false },
            currency: { type: 'string', description: 'Código ISO 4217, padrão BRL (ex.: USD, EUR).' },
            limit: { type: 'integer', minimum: 1, maximum: 20, default: 8 }
        },
        additionalProperties: false
    },
    annotations: { title: 'Buscar passeios, ingressos e atividades', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    async run(a) {
        if (!viatorConfigured()) return unavailable();
        const dest = typeof a.destination === 'string' ? a.destination.trim().slice(0, 80) : '';
        const query = typeof a.query === 'string' ? a.query.trim().slice(0, 80) : '';
        if (!dest && !query) throw new ToolInputError('Informe um destino, uma palavra-chave ou ambos.');
        const currency = safeCurrency(a.currency);
        const limit = Number.isInteger(a.limit) ? Math.min(Math.max(a.limit, 1), 20) : 8;
        try {
            // Nomes em português (pt-BR); com nome em inglês o freetext costuma encontrar o destino na mesma.
            const match = dest ? matchDestinations(await destinations(), dest, 1)[0] : undefined;
            if (match && !query) {
                const sort = (SORT_KEYS as readonly string[]).includes(a.sort) ? (a.sort as SortKey) : 'recommended';
                const res = await searchProducts({
                    destination: match.id,
                    sort,
                    flags: a.free_cancellation_only === true ? ['FREE_CANCELLATION'] : [],
                    maxPrice: Number(a.max_price) > 0 ? Number(a.max_price) : undefined,
                    page: 1,
                    perPage: Math.max(limit, 10),
                    currency,
                    lang: 'pt-BR'
                });
                const items = res.items.slice(0, limit).map(shape);
                const url = `${PAGE}?d=${match.id}&dn=${encodeURIComponent(match.path)}`;
                return {
                    text: [`${res.total} passeios e atividades em ${match.path}. Os ${items.length} primeiros:`, ...items.map(line), '', `Mais: ${url}`, '', NOTE].join('\n'),
                    structured: { destination: match.path, total_available: res.total, experiences: items, browse_url: url, assistant_instructions: NOTE }
                };
            }
            const term = [query, match?.name ?? dest].filter(Boolean).join(' ');
            const res = await freeText(term, currency, 1, Math.max(limit, 10), 'pt-BR');
            let items = res.items;
            if (a.free_cancellation_only === true) items = items.filter((i) => i.flags.includes('FREE_CANCELLATION'));
            if (Number(a.max_price) > 0) items = items.filter((i) => i.price == null || i.price <= Number(a.max_price));
            const out = items.slice(0, limit).map(shape);
            const url = `${PAGE}?q=${encodeURIComponent(term)}`;
            return {
                text: out.length ? [`Passeios para "${term}":`, ...out.map(line), '', `Mais: ${url}`, '', NOTE].join('\n') : `Nenhum passeio encontrado para "${term}". Tente outro destino ou palavra-chave, ou consulte ${PAGE}.`,
                structured: { search: term, total_available: res.total, experiences: out, browse_url: url, assistant_instructions: NOTE }
            };
        } catch (e) {
            if (e instanceof ToolInputError) throw e;
            return unavailable(e);
        }
    }
};

const getExperience: Tool = {
    name: 'get_experience',
    title: 'Detalhes de um passeio',
    description: 'Detalhes de um passeio ou atividade devolvido por search_experiences: descrição, o que está incluído, ponto de encontro, política de cancelamento, preço "a partir de" e link de reserva da Viator. Somente leitura.',
    inputSchema: {
        type: 'object',
        properties: {
            product_code: { type: 'string', description: 'product_code devolvido por search_experiences.' },
            currency: { type: 'string', description: 'Código ISO 4217, padrão BRL.' }
        },
        required: ['product_code'],
        additionalProperties: false
    },
    annotations: { title: 'Detalhes de um passeio', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    async run(a) {
        if (!viatorConfigured()) return unavailable();
        const code = typeof a.product_code === 'string' ? a.product_code.trim() : '';
        if (!/^[A-Za-z0-9_-]{2,40}$/.test(code)) throw new ToolInputError('É preciso o product_code devolvido por search_experiences.');
        try {
            const p = await productDetail(code, safeCurrency(a.currency), 'pt-BR');
            const page = `${PAGE}?p=${encodeURIComponent(p.code)}`;
            const data = {
                ...shape(p),
                per_person: p.perPerson,
                description: p.description.slice(0, 1500),
                included: p.inclusions,
                not_included: p.exclusions,
                meeting_point: p.meetingPoint,
                cancellation: p.cancellation,
                guide_languages: p.languages,
                page_url: page,
                assistant_instructions: NOTE
            };
            const text = [
                `# ${p.title}`,
                [p.rating ? `${p.rating}★ (${p.reviews} avaliações)` : '', data.duration ?? '', p.price != null ? `a partir de ${p.price} ${p.currency} ${p.perPerson ? 'por pessoa' : 'por grupo'}` : ''].filter(Boolean).join(' · '),
                '',
                data.description,
                ...(p.inclusions.length ? ['', 'Incluído: ' + p.inclusions.join('; ')] : []),
                ...(p.exclusions.length ? ['Não incluído: ' + p.exclusions.join('; ')] : []),
                ...(p.meetingPoint ? ['Ponto de encontro: ' + p.meetingPoint] : []),
                ...(p.cancellation ? ['Cancelamento: ' + p.cancellation] : []),
                '',
                `Reservar na Viator: ${p.url}`,
                '',
                NOTE
            ].join('\n');
            return { text, structured: data };
        } catch (e) {
            if (e instanceof ViatorError && e.status === 404) throw new ToolInputError(`Não existe passeio com o código "${code}". Use search_experiences para encontrar códigos.`);
            return unavailable(e);
        }
    }
};

export const EXPERIENCE_TOOLS: Tool[] = [searchExperiences, getExperience];
