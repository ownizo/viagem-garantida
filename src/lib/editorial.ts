import data from '../data/editorial.json';
export type ClusterId = keyof typeof data.clusters;
export type Decision = {
    cluster: ClusterId; title?: string; intro: string; checks: string[]; example: string;
    cta: string; sources: string[]; destinations: string; purpose: string;
    cancellation: boolean; reviewedAt: string | null;
};
export const EDITORIAL = data;
export const CLUSTERS = data.clusters;
export const GUIDES = data.guides as unknown as Record<string, Decision>;
export const DESTINATIONS = data.destinations as unknown as Record<string, Decision>;
export const REDIRECTS = data.redirects as Record<string, string>;
export const DESTINATION_REDIRECTS = (data as Record<string, unknown>).destinationRedirects as Record<string, string> ?? {};
export const SOURCES = data.sources as Record<string, { name: string; url: string }>;
export const isActiveGuide = (slug: string) => Object.hasOwn(GUIDES, slug);
export const reviewLabel = (decision: Decision) => decision.reviewedAt
    ? 'Revisado por Hugo Gonçalves' : 'Supervisão editorial: Hugo Gonçalves';
export const guideTitle = (slug: string, fallback: string) => GUIDES[slug]?.title ?? fallback;
export const quotePath = (d: Decision) => {
    const params = new URLSearchParams({ residencia: 'BR' });
    if (d.destinations) params.set('destinos', d.destinations);
    if (d.purpose) params.set('purpose', d.purpose);
    if (d.cancellation) params.set('cancelamento', '1');
    return '/cotacao?' + params.toString();
};
export function decisionMarkdown(d: Decision) {
    return [
        d.intro,
        '## O que conferir antes de contratar',
        ...d.checks.map(c => '- ' + c),
        '## Exemplo ilustrativo (não é uma cotação nem um caso real)',
        d.example,
        'As garantias, franquias, elegibilidade e exclusões dependem da documentação da oferta. A SUSEP é uma referência educativa brasileira; não implica que os produtos da HelloSafe sejam registrados na SUSEP.',
        '## Fontes consultadas em ' + EDITORIAL.updatedAt,
        ...d.sources.map(key => '- [' + SOURCES[key].name + '](' + SOURCES[key].url + ')'),
        reviewLabel(d) + ' (' + EDITORIAL.reviewer.role + ')' + (d.reviewedAt ? ' — ' + d.reviewedAt : ''),
        '[Diretriz do responsável editorial sobre este tema](https://viagemgarantida.com/guias/' + d.cluster + '#opiniao-editorial)',
        '[' + d.cta + '](https://viagemgarantida.com' + quotePath(d) + ')'
    ].join('\n\n');
}
