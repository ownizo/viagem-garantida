// Seguros destacados nas páginas fixas (mesmo formato do campo `picks` dos guias, src/content.config.ts).
// Gerado a partir dos dados do comparador em dezembro de 2026.
export const CANCEL_PICKS = {
    "title": "Seguros com cancelamento no nosso comparador",
    "intro": "Para residentes no Brasil, o cancelamento vem incluído em alguns seguros de viagem. Estes são os que o comparador mostra hoje.",
    "button": "Comparar seguros com cancelamento",
    "groups": [
        {
            "market": "br",
            "items": [
                {
                    "name": "WorldSecure Platinum",
                    "insurer": "MGEN",
                    "badge": "Cancelamento incluído",
                    "points": [
                        "Cancelamento até o valor da viagem, no máximo 9.000 €",
                        "Qualquer motivo justificado, com comprovação",
                        "Despesas médicas até 300.000 €",
                        "Para viajantes até 65 anos"
                    ]
                },
                {
                    "name": "World Travel",
                    "insurer": "Mutuaide",
                    "badge": "Até 84 anos",
                    "points": [
                        "Reembolsa a passagem até 1.500 € se não puder viajar",
                        "Motivos listados: hospitalização, falecimento, primeira recusa de visto, entre outros",
                        "Despesas médicas até 300.000 €",
                        "Para viajantes até 84 anos"
                    ]
                }
            ],
            "note": "Para residentes no Brasil, o comparador não mostra hoje seguro só de cancelamento nem cobertura “por qualquer motivo” (CFAR). Compare como viagem de lazer e escolha um destes planos: o cancelamento já vem incluído."
        },
        {
            "market": "intl",
            "items": [],
            "note": "Mora fora do Brasil? O comparador mostra as ofertas do seu país de residência, que podem incluir seguros só de cancelamento."
        }
    ]
};

export const GENERAL_PICKS = {
    "title": "Os seguros mais escolhidos no nosso comparador",
    "intro": "Para uma viagem internacional saindo do Brasil, estes três planos cobrem a maior parte dos perfis. O preço depende do destino, das datas e da idade.",
    "button": "Comparar preços em reais",
    "groups": [
        {
            "market": "br",
            "items": [
                {
                    "name": "WorldSecure Basic",
                    "insurer": "MGEN",
                    "badge": "O mais em conta",
                    "points": [
                        "Despesas médicas até 300.000 €, sem adiantar dinheiro no hospital",
                        "Estadias longas até 12 meses",
                        "Para viajantes até 39 anos",
                        "Sem cobertura de cancelamento"
                    ]
                },
                {
                    "name": "WorldSecure Platinum",
                    "insurer": "MGEN",
                    "badge": "Cancelamento incluído",
                    "points": [
                        "Cancelamento até o valor da viagem, no máximo 9.000 €",
                        "Qualquer motivo justificado, com comprovação",
                        "Despesas médicas até 300.000 €",
                        "Para viajantes até 65 anos"
                    ]
                },
                {
                    "name": "Go Explore +",
                    "insurer": "MGEN",
                    "badge": "Mais despesas médicas",
                    "points": [
                        "Despesas médicas até 500.000 €",
                        "Repatriação pelo custo real e teleconsulta",
                        "Para viajantes até 79 anos",
                        "Sem cobertura de cancelamento"
                    ]
                }
            ],
            "note": "A partir de 40 anos o WorldSecure Basic deixa de aparecer; acima de 65, o Platinum também. O comparador só mostra os planos disponíveis para a idade de cada viajante."
        },
        {
            "market": "intl",
            "items": [],
            "note": "Mora fora do Brasil? O comparador mostra as ofertas do seu país de residência, que podem ser diferentes destas."
        }
    ]
};
