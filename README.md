# Horus Prediction

Ambiente de pesquisa para planejar testes sintéticos, acompanhar agentes e revisar evidências. O fluxo de produto e os limites da simulação estão em [Pesquisa de produto](docs/pesquisa-produto.md).

## Organização

- `web/` contém a aplicação React com Vite e componentes affectUI Pro. A interface usa Agent Findings para acompanhar decisões, Agent Trail para o percurso individual, Agent Timing para a sobreposição temporal, Number Input e Segmented Control.
- `api/` contém o serviço Node em TypeScript, os registros de pesquisa e uma cópia executável do motor em JavaScript e Python. A aplicação roda sem ler o protótipo. A suíte verifica a correspondência dos arquivos com a validação.
- `shared/` consolida os eventos da execução para a API e para a interface.
- [prototype-validation](prototype-validation/) preserva todos os arquivos rastreados da base 7a2eb7f. [exlab](prototype-validation/exlab/) acrescenta a validação independente com manifesto de integridade e testes. O histórico anterior continua no Git.

## Preparação

Use Node 22.22.3 ou mais recente, npm, Python 3, unzip e Linux com os requisitos do Chromium. O modo com janela usa Xvfb e xauth. Para compilar, obtenha o ZIP de componentes em Downloads da conta licenciada do affectUI. A [documentação de integração](https://www.affectui.com/docs/ai) descreve o catálogo MCP. A compilação usa o arquivo privado em vez de consultar o catálogo. Se a distribuição mudar, o build interrompe para revisão do formato e da assinatura esperada em web/build.mjs.

```sh
npm ci
npx playwright install chromium
npm run typecheck
npm test
export AFFECTUI_ZIP=/caminho/privado/affectui-components.zip
npm run build
```

Não publique o ZIP, credenciais, arquivos de execução ou o código dos componentes no repositório. O teste de interface requer o build. Os testes automáticos da raiz não chamam serviços pagos.

Com `HORUS_TESTAR_IANA=1 npm test`, a API também abre a página pública da IANA, segue um link real e verifica a evidência no relatório salvo. O modelo é simulado. Esse teste depende da rede e do conteúdo da página.

## Modos de teste

- **Convite do Exlab** — a persona observa imagens, escolhe controles e rola a tela do protótipo. O enunciado observado fica separado da interpretação da persona. Apenas o resultado aceito pelo Exlab confirma sucesso. O painel só exibe a captura da decisão correspondente.
- **Página pública HTTPS** — a persona recebe texto e links do HTML e navega dentro da mesma origem. O objetivo pode ser localizar um trecho de informação. A confirmação indica correspondência textual. Esse modo não avalia a aparência visual, não executa JavaScript, não preenche formulários e não opera áreas autenticadas.

## Serviço

Configure o ambiente de execução com segredos fornecidos pelo operador. Inicie com `npm start` na raiz.

| Variável | Uso |
|---|---|
| HORUS_PUBLICO | Origem HTTPS completa, sem caminho ou barra final |
| HORUS_DADOS | Diretório privado, gravável e fora do repositório. Um processo por diretório |
| HORUS_PORTA | Porta em 127.0.0.1, padrão 44852 |
| HORUS_LIMITE_CHAMADAS | Limite inteiro de chamadas acumuladas no diário local. Cada decisão reserva duas chamadas |
| OPENROUTER_API_KEY | Credencial do modelo no servidor |
| EXLAB_SINTETICO | Credencial sintética do Exlab para habilitar os convites |
| HORUS_EQUIPE | Lista JSON de objetos com nome, papel e codigo individuais e exclusivos, configurada pelo gestor de segredos |
| HORUS_ACCESS_CODE | Alternativa apenas para uso individual quando HORUS_EQUIPE está ausente. A autoria aparece como Equipe |

Use códigos aleatórios de alta entropia. O papel `leitura` consulta e exporta. O papel `pesquisa` planeja, executa e escreve achados em revisão. O papel `revisao` também altera os estados. Cada instalação atende uma equipe com acesso aos mesmos projetos. Use ambientes separados para equipes sem acesso mútuo. Os códigos de acesso e a chave do provedor devem ser distintos.

O proxy HTTPS deve passar a origem do navegador e reescrever Host para 127.0.0.1 com a porta do serviço. Desabilite o armazenamento em cache, a retenção do corpo das requisições e o buffering de respostas em fluxo. Restrinja a rede de saída do servidor, use um usuário sem privilégios e proteja os backups. Cookies de sessão expiram em duas horas. Reiniciar encerra sessões.

## Operação e auditoria

A prévia calcula perfis e nomes no servidor sem acessar a página. Um estudo do Exlab exige novo aceite, abre até dez sessões isoladas em paralelo e limita cada uma a dez decisões. O agente recebe dados de tarefa, perfil e contexto. Pergunta e critério de pesquisa ficam fora do pedido ao modelo. A seleção de sites HTML opera com texto e links. Mantenha a aba aberta. O servidor admite uma rodada por vez e encerra a execução em caso de desconexão.

O diretório de dados separa o diário de consumo em uso-url.jsonl, os eventos em relatorios-horus e as revisões em pesquisa. O nome, perfil e conteúdo textual podem ser sensíveis. Use dados fictícios e limite acesso e retenção. O convite fornecido como endereço é ocultado no arquivo. Não insira credenciais nos campos livres. Capturas nunca vão ao arquivo de relatórios. Antes de migrar, copie e verifique o diário e os relatórios em ambiente isolado. Nunca compartilhe o diretório entre dois serviços ativos nem reinicie o orçamento durante a migração.

A rota de estudo transmite um objeto por linha. O JSON da rodada preserva eventos e o resumo. O JSON da aba Achados preserva o histórico editorial com autor, horário, estado, versão e SHA-256 do turno. As revisões são gravadas em arquivos separados e uma versão desatualizada recebe erro 409. Um achado só pode ser criado quando a participação de origem se encerra. A consulta confere a assinatura da decisão. Se a evidência mudar ou ficar indisponível, o estado anterior aparece apenas como histórico. Um revisor pode descartar esse achado com uma justificativa, mantendo a assinatura original. O alerta acompanha o achado descartado. Se o relatório não estiver disponível, abra o achado pela Biblioteca para consultar as revisões ou justificar o descarte. Para analisar a nova evidência, crie um novo achado na decisão correspondente.

A duplicação mantém a faixa manual de digitalização. Se um arquivo antigo perdeu os valores da faixa, a duplicação é interrompida com um aviso para evitar trocar o grupo de participantes sem intenção.

A integridade dos registros depende das permissões do servidor. A aplicação não fornece trilha inviolável.

## Desenvolvimento

O [Relentless](prototype-validation/docs/relentless.md) organiza o trabalho por marco, épico e tarefas ligadas. Os comandos ativos estão em .relentless/config.json. A integração na main é humana. A publicação requer configuração privada, aprovação e teste de aceitação no ambiente de destino. O protótipo validado continua separado.
