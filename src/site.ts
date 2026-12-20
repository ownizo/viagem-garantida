// Dados centrais da marca, do operador da plataforma e do parceiro que vende os seguros.
// Alterar aqui propaga para cabeçalho, rodapé, páginas legais e dados estruturados.

export const SITE = {
    name: 'Viagem Garantida',
    url: 'https://viagemgarantida.com',
    tagline: 'Compare seguros viagem e encontre experiências pelo mundo.',
    description:
        'Compare seguro viagem internacional para residentes no Brasil. Veja preços em reais e confira as coberturas médicas, de bagagem e de cancelamento. Encontre também passeios, ingressos e traslados.',
    email: 'geral@viagemgarantida.com'
} as const;

/** Redes sociais oficiais (ícones no rodapé e sameAs nos dados estruturados). */
export const SOCIAL = [
    { network: 'instagram', label: 'Instagram', href: 'https://www.instagram.com/viagem.garantida.seguros/' },
    { network: 'facebook', label: 'Facebook', href: 'https://www.facebook.com/viagemgarantidaseguros' },
    { network: 'linkedin', label: 'LinkedIn', href: 'https://www.linkedin.com/company/viagem-garantida/' }
] as const;

/** Entidade que explora a plataforma (marketing e informação; não vende seguros neste site). */
export const OPERATOR = {
    legalName: 'Ownizo, Unipessoal Lda.'
} as const;

/** Parceiro que comercializa os seguros (contratação, pagamento e apoio pós-venda). */
export const PARTNER = {
    name: 'HelloSafe',
    legalName: 'HELLO SAFE SAS',
    registry: 'RCS de Rennes n.º 883 069 593',
    address: '5 allée de la Grande Treille, 35200 Rennes, França',
    orias: '21008038',
    oriasUrl: 'https://www.orias.fr',
    website: 'https://hellosafe.com'
} as const;

export const LEGAL_UPDATED = '4 de dezembro de 2026';

export const NAV = [
    { href: '/passeios', label: 'Passeios' },
    { href: '/seguro-viagem', label: 'Destinos' },
    { href: '/coberturas', label: 'Coberturas' },
    { href: '/seguro-cancelamento', label: 'Cancelamento' },
    { href: '/blog', label: 'Guias' },
    { href: '/planejar', label: 'Planejar' },
    { href: '/sobre', label: 'Quem somos' }
] as const;

export const CATEGORIES = {
    familias: 'Famílias',
    estudantes: 'Estudantes',
    destinos: 'Destinos',
    coberturas: 'Coberturas',
    cancelamento: 'Cancelamento',
    tipos: 'Tipos de seguro'
} as const;

export const REGIONS = {
    europa: 'Europa',
    americas: 'Américas',
    caraibas: 'Caribe',
    'medio-oriente': 'Oriente Médio',
    asia: 'Ásia',
    oceania: 'Oceania',
    africa: 'África'
} as const;

export type CategoryKey = keyof typeof CATEGORIES;
