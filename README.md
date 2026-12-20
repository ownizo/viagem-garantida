# Viagem Garantida

Comparador de seguros de viagem — [viagemgarantida.com](https://viagemgarantida.com). Marca da Ownizo, Unipessoal Lda.: plataforma de informação e marketing; os seguros são comercializados pela HelloSafe.

Astro 6 + Tailwind 4, publicado na Netlify. Páginas estáticas; o comparador é o widget da HelloSafe (ver `docs/integracao-api.md`). `/api/geo`, os webhooks e o servidor MCP (`/mcp`) correm como funções serverless.

## Comandos

| Comando | Ação |
| --- | --- |
| `npm install` | Instalar dependências |
| `npm run dev` | Servidor local em `localhost:4321` |
| `npm run build` | Build para `./dist/` |
| `npm test` | Testes do servidor MCP (atribuição e contadores) |

Para testar o Netlify Blobs localmente use `netlify dev`.

## Conteúdo

- Páginas: `src/pages/` (início, cotação, coberturas, cancelamento, quem somos, informação legal, privacidade)
- Guias/blog: ficheiros Markdown em `src/content/blog/` — para publicar um novo artigo basta criar um `.md` com o mesmo frontmatter dos existentes (`category`: familias, estudantes, destinos, coberturas, cancelamento ou tipos)
- Páginas por destino: ficheiros Markdown em `src/content/destinos/` → `/seguro-viagem/[slug]` (frontmatter com país, código ISO, checklist e FAQ)
- Dados da marca e do mediador: `src/site.ts`
- Passeios, ingressos, bate-voltas e traslados (Viator, afiliado): página `src/pages/passeios.astro`, textos em `src/data/passeios.ts`, cliente `src/lib/viator.ts` e rotas `src/pages/api/passeios/` (a chave `VIATOR_API_KEY` fica só no servidor; conteúdo pedido em `pt-BR`, preços em BRL por padrão). A conta atual é de acesso básico de afiliado: o calendário mostra as datas disponíveis e o preço final é visto na Viator. Com acesso completo, definir `VIATOR_FULL_ACCESS=true` para ativar o preço exato por data e as avaliações (carregadas só no navegador; `/api/` está bloqueado no `robots.txt`, como a Viator exige)

## Integração com seguradoras

Integração com a API HelloSafe Atlas: ver [`docs/integracao-api.md`](docs/integracao-api.md) e [`.env.example`](.env.example).

## Servidor MCP para assistentes de IA

`https://viagemgarantida.com/mcp` é um servidor [Model Context Protocol](https://modelcontextprotocol.io) (Streamable HTTP, stateless, sem autenticação) que permite a assistentes de IA (Claude, ChatGPT, Grok, Cursor, agentes próprios) comparar ofertas reais e entregar ao viajante o link de contratação HelloSafe. Portado do servidor da Voyelis: mesmos nomes de ferramentas, descrições e respostas em português do Brasil, residência padrão BR e preços em BRL. Código: `src/pages/mcp.ts`, `src/lib/mcp/`.

| Ferramenta | O que faz |
| --- | --- |
| `search_travel_insurance` | Cotações reais (`/api/v1/travel/quotes`), residência padrão BR, moeda BRL; devolve `session_id` e os guias do destino |
| `get_offer_details` | Todas as garantias com capital e franquia (`franchise`, `franchiseDetails`), incluído/excluído, IPID e condições |
| `get_purchase_link` | Link HelloSafe (`/api/v1/travel/links`, `clickRef` = `mcp:<assistente>:<aleatório>`, `utm_source=mcp`) |
| `search_travel_insurance_guides` | Pesquisa nos guias (`src/content/blog`) e páginas de destino (`src/content/destinos`) |
| `get_travel_insurance_guide` | Texto completo de um guia ou página de destino |
| `search_experiences` | Passeios, ingressos, bate-voltas e traslados num destino (Viator), com avaliações, preços "a partir de" em BRL e links de reserva |
| `get_experience` | Detalhes de um passeio (descrição, incluído, ponto de encontro, cancelamento, preço, link de reserva) |

- **Franquias:** nunca são omitidas nem resumidas; os textos da HelloSafe passam tal como chegam (às vezes em francês) com uma nota a dizer que o assistente pode traduzi-los.
- **Credenciais:** as mesmas do índice de preços (`ATLAS_KEY_ID`, `ATLAS_SIGNING_SECRET`). Uma chave sandbox só é aceite em Deploy Previews com `ATLAS_ALLOW_SANDBOX=true`.
- **Sessões de cotação:** Netlify Blobs `vg-mcp-quotes`, apagadas ao fim de 6 h por `netlify/functions/prune-mcp-quotes.mts`.
- **Medição:** um blob por chamada em `vg-mcp-usage` (ferramenta, assistente, dia, códigos de país, língua, erro, `clickRef`; sem IP nem conversa), apagado ao fim de 400 dias (`prune-mcp-usage.mts`). Relatório: `GET /api/mcp-usage?days=7` com `Authorization: Bearer <REPORT_TOKEN>`, inclui as vendas por assistente (webhooks HelloSafe em `vendas`). Opcional: `ATLAS_MCP_LINK_CODE`.
- **Verificação de saúde:** `/api/mcp-selftest?token=<MCP_SELFTEST_TOKEN>` (cotação real BR → Portugal, sem criar link).
- **Descoberta:** `/.well-known/mcp.json`, `/llms.txt`, página `/assistentes-ia` e o registro oficial MCP como `io.github.ownizo/viagem-garantida` (`server.json`, publicado por `.github/workflows/mcp-registry.yml` via GitHub OIDC quando `server.json` muda na `main`; aumentar `version` em cada atualização).
