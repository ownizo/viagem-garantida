# Integração HelloSafe

## Comparador (widget)

A cotação e a contratação acontecem no widget oficial da HelloSafe, embutido em `/` e `/cotacao` por `src/components/QuoteForm.astro` (script `https://atlas.hellosafe.com/widget.js`, ref `5n8zk5e2-sbkjnhgg`, idioma `pt`). O site não chama a API para cotar nem para contratar.

- **País de residência:** país do visitante (`/api/geo`, geolocalização do Netlify, guardado por sessão) → `?residencia=XX` → Brasil.
- **Tipo de viagem:** `?purpose=` (ou `?cancelamento=1`) → `intent` do widget: lazer/trabalho/cruzeiro → `forTourism`, anual → `annual`, schengen → `schengenArea`, cancelamento → `cancellation`, estudos → `studyInternship`, working-holiday → `whv`, nomada → `digitalNomad`, expatriacao → `expat`, au-pair → `auPair`, humanitaria → `humanitarian`. Valores que o widget não aceita são ignorados por ele.
- **Altura:** inicial 900 px (mobile) / 1100 px; o widget ajusta-se sozinho por postMessage.
- **Medição:** com consentimento de estatística, os eventos do widget (`hellosafe:embed:event`) vão para o dataLayer do GTM e diretamente para o GA4 (`gtag('event', …)`) como `hellosafe_<nome>` (`hellosafe_quote_viewed`, `hellosafe_offer_clicked`, `hellosafe_sale_confirmed`), mais `widget_residence` com o país usado e a origem (`geo`, `param`, `default`). Cada venda confirmada vai também como `sale_confirmed` (evento-chave do GA4, com `transaction_id`, `value`, `currency`) e como `purchase` do GA4 (`transaction_id`, `value`, `currency`, `items`), que o GA4 conta como conversão e receita. Eventos anteriores à resposta ao banner ficam em espera e só seguem se o visitante aceitar.

O país e a bandeira mostrados dentro do widget pertencem à HelloSafe (iframe de outro domínio) e não podem ser alterados por CSS do site.

## API Atlas (ainda em uso)

A API (`https://atlas.hellosafe.com`) continua a ser usada só no servidor para:

1. **Índice de preços** (`/precos-seguro-viagem`): `netlify/functions/indice-precos-*` pedem cotações reais para uma grelha fixa e guardam estatísticas agregadas em Netlify Blobs (`src/lib/insurance/price-index.ts`, `providers/hellosafe.ts`, `atlas/client.ts`).
2. **Servidor MCP** (`/mcp`, assistentes de IA): cotações, detalhes e links de contratação pedidos por assistentes como Claude ou ChatGPT. Ver README, secção «Servidor MCP».
3. **Webhooks de vendas:** `POST /api/webhooks/hellosafe` (`sale.confirmed` / `sale.cancelled`), assinatura verificada, evento guardado em Blobs (`vendas`, sem repetir entregas) e email interno. Com `GA4_API_SECRET` no Netlify (segredo da API do Measurement Protocol do GA4; `GA4_MEASUREMENT_ID` opcional, por omissão `G-7L21MJD5FK`), cada venda real confirmada vai também para o GA4 como `sale_confirmed` (valor = comissão), sem identificador do navegador. Eventos em modo de teste (`liveMode`/`livemode` = false) não são enviados.
   - **Relatório mensal:** `GET /api/report?month=AAAA-MM` com `Authorization: Bearer <REPORT_TOKEN>`: vendas confirmadas/canceladas e comissão por moeda, só em modo real. Os eventos de teste ficam guardados mas saem dos totais e aparecem em `excluded_test_events`.

Variáveis no Netlify: `ATLAS_KEY_ID`, `ATLAS_SIGNING_SECRET`, `ATLAS_WEBHOOK_SECRET`, `REPORT_TOKEN` (relatório do MCP) e, opcionais, `MCP_SELFTEST_TOKEN` e `ATLAS_MCP_LINK_CODE` (ver `.env.example`).

```bash
netlify blobs:list vendas
```
