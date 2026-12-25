import { getCollection } from 'astro:content';
import { CLUSTERS, DESTINATIONS, EDITORIAL, GUIDES, decisionMarkdown, isActiveGuide } from './editorial';
import { PARTNER, SITE } from '../site';
import { EXPERIENCE_DESTINATIONS } from '../data/experiencias';

export const PAGES = [
    ...Object.entries(CLUSTERS).map(([id,c]) => ({path:'/guias/'+id, title:c.title, desc:c.intro+' Opinião de '+EDITORIAL.reviewer.name+': “'+c.expertQuote+'”'})),
    {path:EDITORIAL.reviewer.url,title:'Responsável editorial',desc:EDITORIAL.reviewer.name+' — '+EDITORIAL.reviewer.role+'; revisão humana indicada apenas quando aprovada.'},
    { path:'/viagens-internacionais', title:'Planejamento de viagens internacionais para brasileiros', desc:'Guias por tema: documentos, custos, roteiros, cruzeiros, parques, feriados e viagens em família.' },
    { path:'/calculadora-viagem', title:'Calculadora de orçamento em reais', desc:'Calculadora de passagens, hospedagem, despesas diárias, seguro e câmbio PTAX. Usa os valores informados pelo viajante.' },
    { path:'/calculadora-schengen', title:'Calculadora de estadias Schengen', desc:'Estimativa informativa de dias em janela móvel de 180 dias com base nas estadias fornecidas; confirmar na fonte oficial.' },
    { path: '/passeios', title: 'Passeios, ingressos e traslados', desc: 'Mais de 300 mil passeios, ingressos de atrações, bate-voltas e traslados do aeroporto em mais de 2.500 destinos, da Viator (grupo Tripadvisor), com preços em reais. A Viator vende e cuida de pagamento, ingressos e reembolsos; a Viagem Garantida não é agência de viagens e pode receber comissão.' },
    ...EXPERIENCE_DESTINATIONS.map(d => ({path: '/passeios/'+d.slug, title: 'Passeios em '+d.city, desc: d.intro})),
    { path: '/planejar', title: 'Planejador de viagem', desc: 'Calculadora de cancelamento, verificação de documentos, comparação de benefícios e checklist.' },
    { path: '/', title: 'Página inicial', desc: 'Formulário de cotação de seguro de viagem: destinos, datas, idades dos viajantes, cancelamento. Compara ofertas de várias seguradoras disponibilizadas pela HelloSafe.' },
    { path: '/cotacao', title: 'Comparar seguros', desc: 'Comparador com ofertas da HelloSafe; aparecem na ordem recomendada pela HelloSafe, podem ser ordenadas por preço ou cobertura médica e são contratadas em uma janela da HelloSafe na própria página.' },
    { path: '/seguro-viagem', title: 'Seguro de viagem por destino', desc: 'Requisitos de entrada e coberturas a comparar por país: Estados Unidos, Brasil, Cuba, Japão, Tailândia, Cabo Verde, México, Canadá, Reino Unido.' },
    { path: '/coberturas', title: 'Coberturas', desc: 'Despesas médicas, repatriação, assistência 24h, cancelamento, bagagem, responsabilidade civil e acidentes pessoais.' },
    { path: '/seguro-cancelamento', title: 'Seguro de cancelamento', desc: 'O que cobre, exclusões habituais e porque deve ser contratado no dia da reserva.' },
    { path: '/assistentes-ia', title: 'Viagem Garantida nos assistentes de IA (servidor MCP)', desc: 'Servidor MCP público em https://viagemgarantida.com/mcp (Streamable HTTP, sem autenticação): cotações HelloSafe em tempo real em reais, coberturas e franquias, link de contratação e guias. Passo a passo para Claude, ChatGPT, Grok e Cursor.' },
    { path: '/precos-seguro-viagem', title: 'Preço e valor do seguro viagem', desc: 'Índice semanal de preço e valor em reais (mínimo e mediana) por destino, duração e idade, com a data da coleta. O passo a passo da cotação está no guia de seguro viagem internacional em reais.' },
    { path: '/sobre', title: 'Quem somos', desc: 'Plataforma de informação e marketing; os seguros são comercializados pela HelloSafe.' },
    { path: '/termos', title: 'Termos e condições', desc: 'Natureza do serviço, quem vende os seguros, critérios de ordenação, remuneração e reclamações.' },
    { path: '/privacidade', title: 'Política de privacidade', desc: 'Dados tratados na comparação e papel da HelloSafe como responsável independente.' }
];

export async function posts() {
    return (await getCollection('blog')).filter(p=>isActiveGuide(p.id)).sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
}

export function header(): string {
    return `# ${SITE.name}

> ${SITE.name} (${SITE.url}) compara seguros de viagem com foco em residentes no Brasil. A cotação é solicitada em BRL para residentes no Brasil e em EUR para os demais. Entre as coberturas estão despesas médicas, repatriação, assistência 24h e cancelamento.

- A ${SITE.name} é uma plataforma de informação e marketing: não é seguradora, não vende seguros e não atua como mediador nos contratos apresentados.
- Os seguros são comercializados pela ${PARTNER.legalName} (${PARTNER.name}), intermediário de seguros registrado na França no ORIAS com o n.º ${PARTNER.orias}; a contratação, o pagamento e o apoio ao cliente decorrem na plataforma da ${PARTNER.name}.
- A ${SITE.name} é remunerada pela ${PARTNER.name} por cada seguro contratado através do site.
- Contato: ${SITE.email}
- Idioma: português do Brasil.
- Comparação online em ${SITE.url}/cotacao.
- Servidor MCP para assistentes de IA: ${SITE.url}/mcp (Streamable HTTP, sem autenticação; instruções em ${SITE.url}/assistentes-ia). Ferramentas de seguro (HelloSafe) e de passeios: search_experiences e get_experience (catálogo Viator, com links de reserva).
- Passeios, ingressos, bate-voltas e traslados do aeroporto da Viator (grupo Tripadvisor), com preços em reais: ${SITE.url}/passeios. A Viator vende e cuida de pagamento, ingressos e reembolsos; a ${SITE.name} pode receber comissão, sem custo extra.
- As coberturas, capitais e exclusões de cada seguro constam das condições gerais e particulares e do IPID de cada apólice.
`;
}

export async function llmsIndex(): Promise<string> {
    const list = await posts();
    const pages = PAGES.map((p) => `- [${p.title}](${SITE.url}${p.path === '/' ? '' : p.path}): ${p.desc}`).join('\n');
    const guides = list.map((p) => `- [${GUIDES[p.id].title}](${SITE.url}/blog/${p.id}): ${GUIDES[p.id].intro}`).join('\n');
    const dests = (await getCollection('destinos'))
        .sort((a, b) => a.data.order - b.data.order)
        .map((d) => `- [Seguro viagem ${d.data.country}: compare em reais](${SITE.url}/seguro-viagem/${d.id}): ${DESTINATIONS[d.id].intro}`)
        .join('\n');
    return `${header()}
## Páginas principais

${pages}

## Seguro de viagem por destino

${dests}

## Guias de decisão

${guides}

## Opcional

- [Texto integral dos guias](${SITE.url}/llms-full.txt): guias ativos em um único arquivo de texto.
- [Sitemap](${SITE.url}/sitemap-index.xml)
`;
}

export async function llmsFull(): Promise<string> {
    const list = await posts();
    const body = list.map(p => `---\n\n# ${GUIDES[p.id].title}\n\nURL: ${SITE.url}/blog/${p.id}\n\n${decisionMarkdown(GUIDES[p.id])}`).join('\n\n');
    const dests = (await getCollection('destinos'))
        .sort((a,b)=>a.data.order-b.data.order)
        .map(d=>`---\n\n# Seguro viagem ${d.data.country}: compare em reais\n\nURL: ${SITE.url}/seguro-viagem/${d.id}\n\n${decisionMarkdown(DESTINATIONS[d.id])}`).join('\n\n');
    return `${header()}\n${dests}\n${body}`;
}
