// Passeios, ingressos, bate-voltas e traslados (catálogo Viator): todos os textos da página, em português do Brasil.

type Idea = { t: string; b: string; q: string };

const Q = { transfer: 'traslado aeroporto', food: 'gastronomia', day: 'bate-volta', tickets: 'ingresso sem fila', boat: 'passeio de barco', walk: 'walking tour' };

export const PASSEIOS = {
    nav: 'Passeios',
    meta: {
        title: 'Passeios, ingressos e traslados no exterior',
        description: 'Reserve passeios, ingressos de atrações, bate-voltas e traslados do aeroporto em mais de 2.500 destinos, com a Viator. Preços em reais e cancelamento grátis na maioria das atividades.'
    },
    hero: {
        eyebrow: 'Passeios e atividades',
        title: 'Seguro garantido?',
        accent: 'Agora planeje os passeios',
        intro: 'Mais de 300 mil passeios, ingressos, bate-voltas e traslados do aeroporto no mundo todo, da Viator (empresa do grupo Tripadvisor). Preços em reais, cancelamento grátis na maioria deles, e reserva, ingressos e reembolsos feitos pela própria Viator.'
    },
    search: { placeholder: 'Para onde você vai? Ou tente “passeio de barco”', button: 'Buscar', all: 'Ver todos os passeios para “{q}”', clear: 'Limpar', popular: 'Populares:' },
    ideasTitle: 'Ideias para uma viagem mais tranquila',
    ideas: [
        { t: 'Traslados do aeroporto', b: 'Motorista esperando no desembarque, com plaquinha com o seu nome e ajuda com as malas.', q: Q.transfer },
        { t: 'Bate-voltas', b: 'Conheça os pontos famosos da região sem se preocupar com trens e horários.', q: Q.day },
        { t: 'Ingressos sem fila', b: 'Menos tempo na fila, mais tempo no museu ou no parque.', q: Q.tickets },
        { t: 'Passeios de barco', b: 'Litorais, rios e pores do sol, sem pressa.', q: Q.boat },
        { t: 'Passeios a pé', b: 'Grupos pequenos, guias locais e o tênis certo no pé.', q: Q.walk },
        { t: 'Gastronomia e vinhos', b: 'Degustações e mercados com quem conhece os melhores lugares.', q: Q.food }
    ] as Idea[],
    how: 'Escolha o destino e o passeio e faça a reserva na Viator: ela recebe o pagamento, envia os ingressos e cuida de alterações e reembolsos. Antes de viajar, confira se o seu seguro viagem cobre as atividades que você reservou.',
    results: { heading: 'Passeios em {place}', count: '{n} passeios e atividades', currency: 'Moeda', sort: 'Ordenar', budget: 'Qualquer valor', upTo: 'Até {x}', didYouMean: 'Procurando um destino?', prev: 'Anterior', next: 'Próxima', page: 'Página {p} de {n}' },
    sorts: { recommended: 'Recomendados', rating: 'Mais bem avaliados', 'price-asc': 'Menor preço', 'price-desc': 'Maior preço', 'duration-asc': 'Mais curtos primeiro', newest: 'Novidades' },
    flags: { FREE_CANCELLATION: 'Cancelamento grátis', SKIP_THE_LINE: 'Sem fila', PRIVATE_TOUR: 'Privativo', SPECIAL_OFFER: 'Oferta especial', LIKELY_TO_SELL_OUT: 'Costuma esgotar', NEW_ON_VIATOR: 'Novidade', RATING4: '4★ ou mais' },
    states: {
        offTitle: 'Os passeios não estão disponíveis no momento.',
        offBody: 'Volte daqui a pouco. Enquanto isso, você pode comparar o seguro viagem da sua viagem.',
        errTitle: 'O catálogo não respondeu.',
        errBody: 'Tente de novo em instantes ou mude os filtros.',
        emptyTitle: 'Nenhum passeio com esses filtros.',
        emptyBody: 'Tire um filtro ou tente outro destino.',
        goneTitle: 'Este passeio não está mais disponível.',
        goneBody: 'Há muitos outros no mesmo destino.',
        other: 'Ver outros passeios'
    },
    card: { from: 'a partir de', seePrices: 'Ver preços' },
    detail: {
        back: 'Todos os passeios',
        reviews: '{n} avaliações na Viator',
        about: 'Sobre este passeio',
        included: 'Incluído',
        excluded: 'Não incluído',
        start: 'Ponto de encontro',
        info: 'Bom saber',
        perPerson: 'por pessoa',
        perGroup: 'por grupo',
        pickDate: 'Escolha uma data na Viator para ver o preço.',
        book: 'Ver disponibilidade e reservar',
        bookNote: 'A reserva e o pagamento são feitos na Viator, que emite os ingressos e cuida de alterações e reembolsos. A Viagem Garantida pode receber uma comissão, sem custo extra para você.',
        showIn: 'Mostrar preços em'
    },
    booking: {
        title: 'Datas e preços',
        loadingDates: 'Carregando datas…',
        noDates: 'Nenhuma data publicada aqui. Confira na Viator.',
        bands: { ADULT: 'Adultos', SENIOR: 'Idosos', YOUTH: 'Jovens', CHILD: 'Crianças', INFANT: 'Bebês', TRAVELER: 'Viajantes' },
        pickDate: 'Escolha uma data para ver o preço exato para o seu grupo.',
        asking: 'Consultando disponibilidade…',
        error: 'Não foi possível consultar esta data. Tente outra data ou confira na Viator.',
        none: 'Nada disponível nesta data para este grupo. Tente outro dia.',
        starts: 'Início às {t}',
        flexible: 'Horário flexível',
        spotsLeft: 'Restam {n} vagas',
        unavailable: 'Indisponível',
        bookFor: 'Reservar por {x} na Viator',
        pickDateBasic: 'As datas destacadas têm disponibilidade. Escolha a data e os viajantes na Viator para ver o preço final.',
        onViatorBasic: 'Na Viator, escolha {date} e o número de viajantes para ver o preço final, com impostos e taxas.',
        onViator: 'Na Viator, escolha {date}{time} e os mesmos viajantes. O total inclui os impostos e taxas mostrados pela Viator.',
        at: ' às {t}',
        prev: 'Mês anterior',
        next: 'Próximo mês'
    },
    reviews: { title: 'O que dizem os viajantes', total: '{n} avaliações na Viator e no Tripadvisor', more: 'Mais avaliações', loading: 'Carregando…', translated: 'tradução automática', traveller: 'Viajante' },
    nudge: {
        kicker: 'Antes de embarcar',
        title: 'Reservou um passeio? Confira se o seu seguro viagem cobre.',
        body: 'Alguns seguros excluem passeios de barco, trilhas, mergulho ou esportes de aventura, ou têm limites por idade. Compare as coberturas antes de viajar.',
        cta: 'Comparar seguro viagem'
    },
    disclaimer:
        'Os passeios, ingressos, bate-voltas e traslados são vendidos pela Viator, empresa do grupo Tripadvisor, e realizados por fornecedores independentes. A Viator cuida do pagamento, dos ingressos, das alterações, dos cancelamentos e dos reembolsos, de acordo com as condições dela. A Viagem Garantida não é agência de viagens nem operadora de turismo e pode receber uma comissão da Viator; o preço que você paga é o mesmo. Os valores são preços “a partir de” e podem mudar conforme a data e as opções escolhidas.',
    footer: 'Passeios, ingressos e traslados vendidos pela Viator (grupo Tripadvisor), que cuida do pagamento, dos ingressos e dos reembolsos. A Viagem Garantida não é agência de viagens e pode receber comissão da Viator, sem custo extra para você.'
};

export type PasseiosStrings = typeof PASSEIOS;

/** Destinos populares entre brasileiros, oferecidos como atalhos (nomes em português, como a Viator os devolve em pt-BR). */
export const POPULAR_PLACES = ['Orlando', 'Lisboa', 'Buenos Aires', 'Santiago', 'Paris', 'Roma', 'Nova York', 'Cancún', 'Madri', 'Londres'];
