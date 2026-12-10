// Preços de referência em reais para residentes no Brasil, copiados do índice de preços da página
// /precos-seguro-viagem (cotações reais pedidas à HelloSafe Atlas, coleta de 6 de dezembro de 2026).
// Um viajante de 35 anos, 15 dias, sem cobertura de cancelamento. Mínimo e mediana das ofertas devolvidas.
// São preços de referência de uma data, não uma proposta. Para atualizar, copie os valores da página
// /precos-seguro-viagem e mude `collectedAt` e `collectedLabel`.
export const PRECO_REF = {
    collectedAt: '2026-12-06',
    collectedLabel: '6 de dezembro de 2026',
    days: 15,
    age: 35,
    rows: [
        { name: 'Argentina, Chile, México e Uruguai', min: 196, median: 355 },
        { name: 'Portugal, França, Itália, Espanha e Reino Unido', min: 276, median: 426 },
        { name: 'Japão', min: 276, median: 465 },
        { name: 'Estados Unidos e Canadá', min: 415, median: 734 }
    ],
    age65: { europa: 526, americaLatina: 526, eua: 1360 }
} as const;
