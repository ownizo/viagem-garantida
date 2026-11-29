# Integração HelloSafe Atlas

API de seguros de viagem da HelloSafe (`https://atlas.hellosafe.com`, v1). Servidor a servidor: o segredo nunca chega ao browser.

## Fluxo

```
/cotacao ──POST /api/quote──▶ validação (schema.ts)
                               └▶ HelloSafe POST /api/v1/travel/quotes  → ofertas + sessionId
                                  ├─ ofertas devolvidas ao browser (sem sessionId)
                                  ├─ pedido + sessionId + trip guardados no Netlify Blobs ("pedidos-cotacao")
viajante escolhe oferta ──POST /api/checkout {reference, offerId}──▶
                               └▶ HelloSafe POST /api/v1/travel/links (sessionId, trip, offerId, clickRef = referência VG)
                                  └─ devolve o URL → redirect para o funil HelloSafe (subscrição e pagamento)
HelloSafe ──POST /api/webhooks/hellosafe──▶ sale.confirmed / sale.cancelled
                               └▶ assinatura verificada, evento guardado em Blobs ("vendas") + email interno
```

Uma resposta válida sem ofertas exibe o estado vazio. Credenciais indisponíveis, falha da Atlas ou falha ao salvar a sessão de contratação retornam indisponibilidade temporária.

## Ficheiros

| Ficheiro | Função |
| --- | --- |
| `src/lib/insurance/atlas/client.ts` | Assinatura v2 (`${ts}.${METHOD}.${pathname}.${rawBody}`), pedidos, erros, verificação de webhooks (v1) |
| `src/lib/insurance/providers/hellosafe.ts` | Mapeamento pedido → `trip` Atlas e oferta Atlas → `QuoteOffer`; `/quotes` e `/links` |
| `src/lib/insurance/service.ts` | Escolha do fornecedor, registo, checkout |
| `src/pages/api/quote.ts`, `checkout.ts`, `webhooks/hellosafe.ts` | Endpoints serverless |
| `src/components/QuoteForm.astro` | Formulário, lista de ofertas (ordenação por proteção médica ou preço), escolha |

Mapeamento do tipo de viagem → `intent`: lazer/trabalho → `forTourism`, anual → `annual`, schengen → `schengenArea`, cancelamento (só cancelamento, exige `tripPrice`) → `cancellation`, estudos → `studyInternship`, working-holiday → `whv`, cruzeiro → `cruise`, nómada → `digitalNomad`, expatriação → `expat`, au pair → `auPair`, humanitária → `humanitarian`. O formulário começa com Brasil como país de residência e aceita outro país válido em `?residencia=PT`, por exemplo. O idioma do funil é `pt`. A moeda solicitada nas cotações é `BRL` para residentes no Brasil e `EUR` para os demais. `tripPrice` é o custo total da viagem para todo o grupo, na moeda da solicitação. O link reutiliza a viagem e a moeda gravadas na sessão da cotação. A interface exibe `price.amount` e `price.currency` da Atlas e usa `guaranteeCurrency` para os limites de cobertura.

Diagnóstico: cada cotação regista nos logs da função `[atlas] <ref> mode=<sandbox|live> intent=… residence=… offers=<n>`. Com uma chave sandbox, a API responde com dados fixos de uma seguradora fictícia (normalmente uma só oferta).

## Ativar

1. **Netlify → Environment variables**, contexto *Deploy Previews*: `ATLAS_KEY_ID` (ak_test_…), `ATLAS_SIGNING_SECRET`, `ATLAS_ALLOW_SANDBOX=true`. Testar num deploy preview — aparece a faixa "MODO DE TESTE".
   O link sandbox da versão 2.7.0 abre uma cotação de teste sem pagamento. A chave de teste requer contexto dev, branch-deploy ou deploy-preview.
2. Confirme as condições comerciais e de distribuição diretamente com a HelloSafe antes de ativar a produção.
3. Com a chave `ak_live_…`: definir `ATLAS_KEY_ID` e `ATLAS_SIGNING_SECRET` no contexto *Production* (sem `ATLAS_ALLOW_SANDBOX`).
4. **Webhooks** (painel HelloSafe → Técnico → Webhooks): URL `https://viagemgarantida.com/api/webhooks/hellosafe`; guardar o segredo em `ATLAS_WEBHOOK_SECRET`.

## Regras da HelloSafe a respeitar

- Não guardar preços em cache por muito tempo; nome da seguradora e documentos (IPID, condições) sempre junto da oferta mostrada.
- Nunca mostrar preços ou links sandbox a viajantes reais.
- Quotas sandbox: 200 preços e 50 links por dia, 60 pedidos por minuto.

## Consultar registos

```bash
netlify blobs:list pedidos-cotacao
netlify blobs:get pedidos-cotacao VG-261120-AB12
netlify blobs:list vendas
```

## Eventos de medição

Com consentimento de estatística, o formulário envia ao dataLayer do GTM os eventos `quote_start`, `quote_submit`, `quote_offers`, `quote_no_offers` e `quote_checkout`. O recipiente do GTM deve encaminhá-los à propriedade GA4 do operador. As vendas confirmadas e canceladas chegam pelo webhook assinado, com deduplicação pelo identificador de evento em Blobs. Associe vendas às cotações por `clickRef` e use a comissão da moeda informada no evento. Não some moedas diferentes. Sessões e cliques podem ser analisados no GA4; impressões, CTR e consultas orgânicas exigem acesso à propriedade Search Console do domínio.
