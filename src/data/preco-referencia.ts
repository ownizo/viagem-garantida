// Preços de referência em reais para residentes no Brasil, copiados do índice de preços da página
// /precos-seguro-viagem (cotações reais pedidas à HelloSafe Atlas, coleta de 20 de dezembro de 2026).
// Um viajante de 35 anos, 15 dias, sem cobertura de cancelamento. Mínimo e mediana das ofertas devolvidas.
// São preços de referência de uma data, não uma proposta. Para atualizar, copie os valores da página
// /precos-seguro-viagem e mude `collectedAt` e `collectedLabel`.
export const PRECO_REF = {
    collectedAt: '2026-12-20',
    collectedLabel: '20 de dezembro de 2026',
    days: 15,
    age: 35,
    rows: [
        { name: 'Argentina, Chile, México e Uruguai', min: 192, median: 349 },
        { name: 'Portugal, França, Itália, Espanha e Reino Unido', min: 271, median: 419 },
        { name: 'Japão', min: 271, median: 456 },
        { name: 'Estados Unidos e Canadá', min: 407, median: 721 }
    ],
    age65: { europa: 517, americaLatina: 517, eua: 1335 }
} as const;
