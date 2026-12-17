# Horus Prediction

O objetivo é observar como diferentes perfis percorrem uma interface e onde encontram dificuldades.
Quem conduz o estudo escolhe perfis, quantidade de participantes, distribuição por região, URL e tarefa.
O relatório deve mostrar o que aconteceu em cada sessão e quais hipóteses de usabilidade vale investigar.

**Base disponível** — criação de perfis, sessões, motor comportamental PHB, histórico e interface React.
A geração em lote, a navegação autônoma por URL e a síntese de evidências fazem parte do
[primeiro marco](https://github.com/marcelusfernandes/horus-prediction/milestones).

## Exemplo de estudo planejado

Em uma loja de demonstração, simular seis participantes, três do Norte e três do Sul,
distribuídos entre compradores novos e recorrentes. A tarefa é descobrir o custo do frete
sem finalizar a compra. O relatório deve distinguir quem encontrou o preço, quem desistiu
e quais sessões tiveram falha técnica, com links para os passos de cada tentativa.
As percepções são simuladas. Para inferir o comportamento de pessoas reais, valide as hipóteses
com pesquisa de campo.

## Origem e desenvolvimento

A [base experimental](https://github.com/marcelusfernandes/synthetic-users/tree/5faa43179b69bd9a4e93eeab63e837ec9a416840)
foi importada sem histórico Git. Consulte o [fluxo com Relentless](docs/relentless.md) antes de contribuir.
Os experimentos abaixo documentam a base de pesquisa que deu origem ao projeto.

## Laboratório de pesquisa PHB

O projeto original é um **laboratório de pesquisa** da metodologia **PHB (Parameterized Hierarchical Behavior Framework)**, apresentada no artigo [Synthetic Users: From static personas to emergent dynamic behavior](https://medium.com/design-bootcamp/synthetic-users-from-static-personas-to-emergent-dynamic-behavior-ae7237a8ae71) (Marcelus Fernandes, Bootcamp, jan/2026).

Usuários Sintéticos são representações simuladas de consumidores reais, operados por agents com **MCP (Model Context Protocol)**. Aqui eles são usados em experimentos de pesquisa — testes de usabilidade, benchmarks e entrevistas simuladas — que investigam hipóteses de produto **e** validam a própria metodologia a cada teste (consistência, rastreabilidade, emergência). Ver [`testes/`](testes/) para o ciclo completo de experimento.

## Novo frontend

A experiência React + TypeScript + StyleX vive em `apps/frontend/`, separada da API Python.
Ela permite criar/selecionar perfis, abrir/retomar sessões, conversar ou aplicar eventos
manuais e inspecionar histórico/estado por interlocutor.
Instale com `npm ci --prefix apps/frontend` (Node 22.22.3+), valide com `make test` e sirva o build:

```sh
python3 -m app.server --porta 8000 --dados /tmp/phb-core-demo --frontend apps/frontend/dist
```

Abra `http://127.0.0.1:8000/produto/`. O laboratório clássico continua em `/`.
[Comandos, escopo e arquitetura do core](docs/core-experiencia.md) · [Validação técnica e QA](docs/validacao-core.md).

Sem provedor configurado, o modo manual continua disponível. Rascunhos e envios são
acompanhados ao navegar; recarregar descarta rascunhos, enquanto turnos confirmados
permanecem salvos. Para testar conversa e falhas sem chamadas pagas, use
`npm --prefix apps/frontend run qa` após o build: o comando imprime uma URL isolada,
com Python real, provedor HTTP local emulado e dados descartáveis.

## Estado atual — PHB v3 (motor determinístico)

O projeto tem duas frentes:

1. **Origem** — usuários sintéticos dinâmicos para pesquisa de produto/UX (o artigo acima).
2. **/goal atual** — [`docs/opacidade-entre-mentes.md`](docs/opacidade-entre-mentes.md): individuação, afeto com consequência e **opacidade entre mentes** — um sistema cujo estado interno é real, multidimensional, path-dependent, fiel a si mesmo e opaco ao exterior.

A grande virada desta linha de pesquisa foi **tirar a matemática do LLM**. Depois que os testes 002 e 003 mostraram que fórmulas rodando dentro do prompt produziam deriva, colinearidade e artefatos semânticos (um pedido de desculpas que *esfriava* a relação), o comportamento passou a ser calculado por um **motor determinístico** ([`phb/engine_v3.py`](phb/engine_v3.py)):

```
mensagem → ① LLM interpreta em EVENTOS (só semântica + intensidade)
         → ② MOTOR calcula o estado (determinístico, auditável)
         → ③ LLM narra a resposta, fiel ao snapshot
```

O motor implementa afeto **forkado por interlocutor** (warmth, confiança, respeito, irritação, vigilância + goodwill + cicatrizes), força de retorno por canal, histerese de ruptura e consentimento formal. Está **calibrado** — `phb/test_engine_v3.py` valida 11/11 critérios de aceitação na config ideal ([`phb/config_v3_ideal.json`](phb/config_v3_ideal.json)) — e **validado em produção** (teste 005). Ver [`docs/funcionamento-v3.md`](docs/funcionamento-v3.md) para o guia técnico, [`docs/pipeline-phb-v3.html`](docs/pipeline-phb-v3.html) para o pipeline visual e [`docs/aprendizados-e-descobertas.md`](docs/aprendizados-e-descobertas.md) para a jornada completa.

> As seções abaixo descrevem a **fundação da metodologia** (schema v1/v2), que o motor v3 preserva como camada de identidade e evolui na camada de dinâmica afetiva.

## Por que PHB?

Métodos tradicionais embedam pesquisa qualitativa em sistemas RAG e pedem ao LLM para "agir como" uma persona. Isso produz saídas consistentes, porém previsíveis — um "teatro" performático que confirma vieses existentes sem revelar *unknown unknowns*, sem causalidade real, rastreabilidade ou descoberta emergente.

O PHB trata humanos como **sistemas dinâmicos influenciados por contexto**, gerando mudanças de comportamento imprevisíveis, porém rastreáveis. O framework enfatiza:

- **Rastreabilidade causal** — cadeias de raciocínio explícitas e camadas de observabilidade
- **Decisões auditáveis** — thresholds parametrizados e guardrails derivados de pesquisa real
- **Comportamentos emergentes** — interações em tempo real que revelam insights novos (ex.: abandono induzido por fricção em fluxos de UX)

> "Synthetic users are not for hearing what we already know, but for illuminating what we don't — to validate with real users. We gain density and scale, without replacing people."

O objetivo não é substituir usuários reais, mas fornecer **densidade** (variação individual rica), **escala** (testes paralelos massivos) e **emergência** (comportamentos inesperados) para gerar hipóteses novas, validadas depois no mundo real.

## Arquitetura em camadas (analogia RPG)

O sistema constrói agentes através de camadas hierárquicas com precedência estrita:

| Camada | Analogia RPG | Função |
|---|---|---|
| Personalidade | Player | Identidade única, variação individual (±1 dentro do range) |
| Arquétipo | Classe | Kit de comportamentos, ranges de parâmetros e limites |
| Padrões de Compra | Situações | Modificadores contextuais cumulativos (com clamp 1–10) |
| Pesquisas Reais | Canon/Lore | Guardrails e referências autênticas |

**Princípio fundamental:** assim como um Bárbaro não invoca magia de alto nível, um Caçador de Ofertas não ignora preços. Camadas superiores variam a expressão, mas nunca quebram os boundaries das camadas inferiores.

## Observabilidade em três camadas

Cada usuário sintético gera três níveis de registro auditáveis:

| Camada | O que captura | Função de auditoria |
|---|---|---|
| **Reasoning** | Processo decisório interno | Por que decidiu |
| **Externalização** | Resposta/comunicação verbal | O que disse |
| **Ação (MCP)** | Navegação e interações reais | O que fez |

A consistência entre as três camadas valida se o agente opera dentro dos parâmetros definidos — espelhando métodos de auditoria de alinhamento para detecção de comportamentos desalinhados.

## Estrutura do repositório

```
├── documentacao.md          # Especificação completa do sistema (v1/v2)
├── phb/                     # Motor v3 determinístico
│   ├── engine_v3.py         #   step(): estado afetivo por interlocutor
│   ├── config_v3_ideal.json #   hiperparâmetros calibrados (ver "Rodar e validar" abaixo)
│   ├── calibrar_v3.py       #   bateria de critérios + busca
│   ├── run_turn.py          #   interface LLM ↔ motor (CLI)
│   └── test_engine_v3.py    #   suíte de testes do motor (unitários + regressão)
├── app/                     # Front: servidor HTTP stdlib sobre o motor v3
│   ├── server.py            #   `python3 -m app.server` — CLI + ThreadingHTTPServer
│   ├── handler.py           #   rotas da API (personas, sessões, turnos, mensagem, estáticos)
│   ├── llm.py               #   turno com LLM opcional (interpreta em eventos, narra)
│   ├── estatico.py          #   resolve `app/static/` com segurança (mime por extensão)
│   ├── store.py             #   persistência em JSON (personas/, sessoes/)
│   ├── validacao.py         #   valida payloads HTTP (persona, turno)
│   ├── static/              #   index.html — três áreas: Personas, Sessões, Turno
│   └── tests/               #   testes de integração (sobem o servidor real)
├── personas/                # Personas v3 seed em JSON (ex.: mariana.json)
├── docs/                    # Documento norte, proposta v3, guias e pipeline visual
├── arquetipos/              # 7 arquétipos com parâmetros e specs de decisão
├── pesquisas/               # Entrevistas reais (canon/guardrails) por arquétipo
├── padroes_compra/          # Reposição, Abastecimento, Ocasião, Indulgência
├── modificadores/           # Sazonais, eventos de vida, contexto social
├── dual_class/              # Gatilhos e regras de transição entre arquétipos
├── exemplos/                # Instâncias .mdc — Marcelo (v1), Mariana (v2 e v3)
└── testes/                  # Research tests: protocolos, sessões e relatórios
    ├── templates/           # Modelos de protocolo, sessão e relatório
    └── 00N-.../             # Um diretório por experimento (001 … 005)
```

## Rodar e validar o motor v3

`make test` valida motor, aplicação, tipos, testes de interface e compilação.
Consulte o [contrato HTTP](contracts/http-atual.md) e o [guia da interface](docs/core-experiencia.md).

```bash
make test                            # motor + app/tests

python3 phb/test_engine_v3.py        # só o motor: unitários + regressão dos 11
                                      # critérios na config ideal (phb/config_v3_ideal.json)
python3 phb/calibrar_v3.py --check   # valida a `Config` default (não a config ideal,
                                      # ver phb/calibrar_v3.py:11) contra os mesmos
                                      # critérios — hoje falha em C4_estado_misto
python3 phb/run_turn.py --catalogo   # lista os eventos que o LLM pode emitir

# operar um turno:
python3 phb/run_turn.py --estado sessao.json --init
python3 phb/run_turn.py --estado sessao.json --quem dan \
  --eventos '[{"tipo":"elogio_especifico","intensidade":0.6}]'
```

## Front (`app/`)

Um servidor HTTP em Python stdlib (sem dependências, sem build) para criar
personas, abrir sessões e rodar turnos num navegador — mesma matemática do
motor v3, mesma identidade v2 por default (Mariana). A página em `/` cobre
as três áreas — Personas, Sessões, Turno — no fluxo persona → sessão →
turno, e, com a chave do provedor no ambiente, o turno com LLM (ver "Turno
com LLM" abaixo).

```bash
make run                      # sobe em http://localhost:8000 (dados: raiz do repo)
python3 -m app.server --porta 0 --dados /tmp/dados-teste   # porta livre, dados isolados
```

Rotas:

| Rota | Descrição |
|---|---|
| `GET /api/config` | `{"llm": true\|false, "modelo": "<PHB_MODEL>"\|null}` — `llm` reflete se provedor, chave e modelo estão configurados no servidor |
| `GET /api/catalogo` | Eventos do motor (`tipo`, `eixos`, `valencia`) |
| `GET /api/personas` · `POST /api/personas` | Lista/cria personas (`nome`, `bio`, `voz`, `ocean_base`) |
| `GET /api/personas/{id}` | Uma persona |
| `GET /api/sessoes` · `POST /api/sessoes` | Lista/abre sessões (`persona_id`) |
| `GET /api/sessoes/{id}` | Persona, relações por interlocutor e turnos da sessão |
| `POST /api/sessoes/{id}/turno` | Executa um turno (`quem`, `eventos`) via `engine_v3.step()` |
| `POST /api/sessoes/{id}/mensagem` | Turno com LLM: interpreta `texto` em eventos, roda `step()`, narra — ver "Turno com LLM" abaixo |
| `GET /` · `GET /static/<arquivo>` | Página e estáticos de `app/static/` (`.js` como `application/javascript`) |

Personas ficam em `personas/*.json` (versionadas — `mariana.json` é a seed);
sessões ficam em `sessoes/*.json` (ignorado pelo git — estado de execução).

### Turno com LLM (`app/llm.py`)

Opcional: usa Anthropic por default e só ativa quando a chave correspondente
ao `PHB_LLM_PROVIDER` está no ambiente do servidor
que roda `python3 -m app.server`. Com a chave, o ciclo completo do PHB v3
fica disponível pela página — um campo "Conversa" no bloco Turno, além do
turno manual por checkbox — e por `POST /api/sessoes/{id}/mensagem`
(`{"quem", "texto"}`): o LLM interpreta a mensagem em eventos do catálogo,
`engine_v3.step()` calcula o novo estado (o LLM nunca calcula), e o LLM
narra a resposta na voz da persona, proporcional ao snapshot. Sem a chave,
o front funciona exatamente como antes (eventos escolhidos à mão) e mostra
uma nota explicando como habilitar; a chave nunca aparece em arquivo, log
ou resposta HTTP.

Respostas sem texto ou marcadas pelo OpenRouter como incompletas são tratadas como
falha; o turno e seu estado não são persistidos parcialmente.

Variáveis de ambiente:

| Variável | Default | Descrição |
|---|---|---|
| `PHB_LLM_PROVIDER` | `anthropic` | `anthropic` ou `openrouter`; a seleção nunca é inferida pela chave presente |
| `ANTHROPIC_API_KEY` | — | chave usada somente quando o provedor é `anthropic` |
| `OPENROUTER_API_KEY` | — | chave usada somente quando o provedor é `openrouter` |
| `PHB_LLM_URL` | endpoint oficial do provedor | override do endpoint, inclusive para testes locais |
| `PHB_MODEL` | `claude-sonnet-5` no Anthropic | modelo literal; obrigatório no OpenRouter, sem fallback silencioso |
| `PHB_MAX_TOKENS` | `600` | inteiro positivo; no OpenRouter, o orçamento também pode ser consumido por reasoning |
| `PHB_LLM_TIMEOUT` | `60` | timeout HTTP em segundos, inteiro positivo |

```bash
ANTHROPIC_API_KEY=sk-... make run   # turno com LLM habilitado

# OpenRouter (exemplo de configuração; não executa chamada ao configurar)
PHB_LLM_PROVIDER=openrouter OPENROUTER_API_KEY=... \
  PHB_MODEL=z-ai/glm-5.3-flash PHB_MAX_TOKENS=1200 make run
```

## Como rodar um research test

1. **Protocolo** — copie `testes/templates/protocolo.md`, declare hipóteses e escolha instâncias (pré-registro antes de executar)
2. **Execução** — rode sessões turno a turno registrando o output obrigatório das 3 camadas (`testes/templates/sessao.md`)
3. **Auditoria** — valide a consistência Reasoning × Externalização × Ação em cada turno
4. **Relatório** — classifique achados em Confirmação, **Emergência** (vira hipótese para validar com usuários reais) ou **Violação** (bug de simulação) — `testes/templates/relatorio.md`

O teste [`001-marcelo-compra-presente`](testes/001-marcelo-compra-presente/) serve de exemplo preenchido.

## Instâncias executáveis

Instâncias concretas vivem em [`exemplos/`](exemplos/) no formato `.mdc`, uma por versão de schema — Marcelo (v1), Mariana (v2) e Mariana v3. Ver [`exemplos/README.md`](exemplos/README.md) para a tabela completa.

Nas **v1/v2**, a personalidade é modelada via OCEAN (Big Five) e a propagação roda dentro do LLM, com um output estruturado por turno (contexto interpretado → cálculos OCEAN → propagação → comportamento → narrativa):

```
Contexto afeta OCEAN → OCEAN modula parâmetros → Comportamento emerge
```

Na **v3**, o LLM só interpreta a mensagem em eventos e narra a resposta — o cálculo do estado é do motor determinístico (ver [Estado atual — PHB v3](#estado-atual--phb-v3-motor-determinístico) acima). Em ambos os casos, a cadeia causal permanece auditável.

## Limitações reconhecidas

Estados "emocionais" emergentes (ansiedade, frustração, felicidade) surgem do feedback de interação e influenciam reasoning e externalização — mas permanecem **simulações**. LLMs não possuem embodiment, experiência vivida ou qualia; emoções servem como proxies úteis para direcionamento comportamental, sem equivaler a afeto humano.

## Referências

1. Park et al. (2023). *Generative Agents: Interactive Simulacra of Human Behavior.* https://arxiv.org/abs/2304.03442
2. Zhang et al. (2025). *Decoding Emotion in the Deep: A Systematic Study of How LLMs Represent, Retain, and Express Emotion.* https://arxiv.org/abs/2510.04064v2
3. Surveys relacionados sobre limitações emocionais de LLMs (ACM/arXiv 2025).
4. Anthropic (2025). *Agentic Misalignment: How LLMs Could Be Insider Threats.* https://www.anthropic.com/research/agentic-misalignment
