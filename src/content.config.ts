import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

/**
 * Seguros destacados no topo de um guia (src/components/ProductPicks.astro). O widget da HelloSafe não mostra os
 * mesmos seguros em todos os países: 'br' = residentes no Brasil, 'intl' = outros países, 'all' = qualquer residência.
 */
const picks = z
    .object({
        title: z.string(),
        intro: z.string().optional(),
        button: z.string(),
        groups: z.array(
            z.object({
                market: z.enum(['br', 'intl', 'all']),
                items: z.array(z.object({ name: z.string(), insurer: z.string(), badge: z.string().optional(), points: z.array(z.string()).max(5) })).max(3),
                note: z.string().optional()
            })
        )
    })
    .optional();

const blog = defineCollection({
    loader: glob({ pattern: '**/*.md', base: './src/content/blog' }),
    schema: z.object({
        title: z.string(),
        /** Título curto para o Google (máx. 60 caracteres); o H1 mantém `title`. */
        seoTitle: z.string().max(60).optional(),
        description: z.string().max(200),
        category: z.enum(['familias', 'estudantes', 'destinos', 'coberturas', 'cancelamento', 'tipos']),
        pubDate: z.coerce.date(),
        updatedDate: z.coerce.date().optional(),
        readingTime: z.number().int(),
        kicker: z.string().optional(),
        travelTopic: z.enum(["documentos", "orcamento", "roteiros", "aereo", "cruzeiros", "parques", "calendario", "religioso", "luxo", "eventos", "familia"]).optional(),
        quoteDestinations: z.string().regex(/^[A-Z]{2}(,[A-Z]{2})*$/).optional(),
        featured: z.boolean().default(false),
        /** Tipo de viagem com que o comparador abre a partir deste guia (?purpose=), ex.: estudos, nomada. */
        purpose: z.string().optional(),
        /** Resposta direta (40 a 60 palavras) mostrada logo abaixo do título. */
        answer: z.string().optional(),
        /** Mostra o comparador da HelloSafe na própria página, logo abaixo da resposta direta. */
        quoteWidget: z.boolean().default(false),
        /** Título do comparador na página. Sem isto, o componente usa o título padrão. */
        quoteHeading: z.string().optional(),
        /** Mostra a tabela de preços de referência em reais (src/data/preco-referencia.ts). */
        priceRef: z.boolean().default(false),
        picks,
        faqs: z.array(z.object({ q: z.string(), a: z.string() })).default([])
    })
});

// Páginas de seguro de viagem por destino: /seguro-viagem/[slug]
const destinos = defineCollection({
    loader: glob({ pattern: '**/*.md', base: './src/content/destinos' }),
    schema: z.object({
        country: z.string(),
        code: z.string().length(2),
        region: z.enum(['europa', 'americas', 'asia', 'africa', 'caraibas', 'medio-oriente', 'oceania']),
        title: z.string(),
        seoTitle: z.string().max(60).optional(),
        description: z.string().max(200),
        mandatory: z.boolean().default(false),
        /** Resposta direta (40 a 60 palavras) mostrada logo abaixo do título. */
        answer: z.string().optional(),
        /** Mostra a tabela de preços de referência em reais (src/data/preco-referencia.ts) depois do conteúdo. */
        priceRef: z.boolean().default(false),
        summary: z.string(),
        checklist: z.array(z.string()),
        faqs: z.array(z.object({ q: z.string(), a: z.string() })).default([]),
        related: z.array(z.string()).default([]),
        updatedDate: z.coerce.date(),
        order: z.number().int().default(100)
    })
});

export const collections = { blog, destinos };
