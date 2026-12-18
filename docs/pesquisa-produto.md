# Horus para pesquisa e design

## Qual decisão a equipe consegue tomar?

Um estudo deve ajudar alguém a decidir o que mudar, apontar o que sustenta essa decisão e permitir que outra pessoa conteste a interpretação. Para organizar o Horus, separei o trabalho em três áreas. **Novo estudo** guarda o plano e prepara os agentes. **Biblioteca** reúne rascunhos, rodadas e achados. **Resultado** abre a execução e permite seguir cada evidência.

Esta é uma pesquisa documental sobre fluxos de trabalho. Os manuais públicos orientam o método. A documentação dos produtos mostra padrões de interação. A adequação ao cotidiano de uma equipe ainda precisa de observação com pesquisadores e designers.

## Fontes e escolhas de produto

| Necessidade | Referência consultada | Decisão no Horus |
|---|---|---|
| Explicar por que testar | O [manual de planejamento do Department for Education](https://user-research.education.gov.uk/guidance/planning) relaciona objetivos, perguntas e evidências anteriores. | Separar a pergunta de pesquisa da instrução que o agente vê. Registrar projeto, critério e versão antes da execução. A hipótese da equipe não entra no pedido ao modelo. |
| Conferir o desenho antes de consumir recursos | O [Maze oferece prévia de estudos](https://help.maze.co/articles/8978723413-previewing-draft-and-live-unmoderated-studies?lang=en). | Conferir quantidade, perfis, regiões, nomes, traços e digitalização disponível antes de executar. A prévia é local ao servidor e não abre um convite. Níveis que dependem do modelo ficam pendentes. |
| Investigar onde percursos divergem | O [Maze organiza resultados por caminhos e participantes](https://help.maze.co/articles/6580904349-prototype-test-understanding-your-prototype-test-results). | Agrupar sequências de ações, filtrar resultado, região e familiaridade digital, buscar fala e abrir a decisão. Exibir o tamanho do recorte e do grupo original. |
| Separar observação, interpretação e encaminhamento | O [Service Manual britânico](https://www.gov.uk/service-manual/user-research/analyse-a-research-session) orienta registrar a observação, agrupar padrões, construir achados e escolher ações. | Manter o evento original intacto. Registrar o achado, a próxima ação, a prioridade e o responsável em uma camada de revisão. |
| Recuperar a fonte de uma afirmação | O [repositório do Dovetail](https://dovetail.com/research-repository-software/) combina busca, vínculo à fonte e permissões. | Localizar estudos por projeto, pergunta, autor e versão. Buscar recomendações e responsáveis entre rodadas. Voltar do achado à persona e ao turno. |
| Avaliar o agente e a interface separadamente | O [Langfuse permite revisar sessões e observações específicas](https://langfuse.com/docs/evaluation/evaluation-methods/annotation-queues). | Manter leitura, escolha, execução, efeito e desfecho separados. Registrar modelo, versão do motor, grupo e mudanças de estado. Uma pessoa pode discordar do diagnóstico automático. |
| Compartilhar decisões com outras áreas | O [GOV.UK descreve a comunicação dos achados](https://www.gov.uk/service-manual/user-research/sharing-user-research-findings). | Permitir consulta em modo leitura, exportar a rodada e o histórico de revisão e registrar o que será retestado. |

## Um percurso de trabalho

1. **Pesquisa** abre um projeto e dá nome ao estudo. Registra qual decisão depende do teste, um critério observável e a versão do protótipo. Salva um rascunho para revisão. O endereço e o aceite ficam de fora.
2. **Design** confere o público na prévia. Um perfil de baixa familiaridade deve continuar reconhecível em seus atos e falas. Um nível sorteado ou inferido é um parâmetro da simulação. A coerência precisa ser avaliada no percurso.
3. **Pesquisa** insere o convite, verifica a reserva e inicia a rodada. Acompanha progressos individuais e separa uma falha do navegador de uma tentativa encerrada pela persona.
4. **Análise** começa em Caminhos. Filtra pedidos de ajuda, abre uma decisão, lê a fala simulada e confere o que foi executado. Confirma se o efeito foi observado. Compara também uma tentativa bem-sucedida que passou pela mesma dificuldade.
5. **Revisão** registra uma interpretação e uma ação testável. A pessoa revisora pode validar o achado para uso interno, descartá-lo ou marcá-lo como resolvido. As versões anteriores permanecem disponíveis.
6. **Reteste** duplica a rodada, mantém o código e a ordem dos perfis, muda a versão e fornece um novo endereço. Na biblioteca, seleciona duas execuções. Antes de atribuir uma diferença ao design, verifica objetivo, composição do grupo, modelo, motor e interrupções.

### Exemplo ilustrativo

O agente relata que não encontra a confirmação e pede ajuda. Essa fala caracteriza uma dificuldade simulada. Para testar a interpretação de que a ação ficou fora da área visível, o time examina os controles registrados, procura rolagens em outros percursos e inspeciona o protótipo. Uma hipótese de redesign é manter a confirmação visível em um rodapé. Na rodada seguinte, acompanhar pedidos de ajuda e conclusões, além de verificar se o rodapé encobre conteúdo em telas menores.

### O que auditar

| Pergunta | Onde conferir | Limite |
|---|---|---|
| Quem participou e com quais condições? | Plano, grupo, perfil, região, OCEAN, digitalização inicial e atual | Repetir o grupo não garante respostas idênticas do modelo. |
| O que ocorreu na interface? | Persona, decisão, ação executada e efeito observado | Um clique ou mudança de conteúdo isolado não prova sucesso. Imagens ao vivo não são arquivadas. |
| Como foi calculado o resultado? | Desfecho da sessão, denominadores, solicitações de ajuda, custos e JSON | No Exlab, o sucesso depende da confirmação do serviço. Em HTML, a evidência é textual. Uma sessão parcial não equivale a desistência. |
| Quem interpretou e alterou o achado? | Histórico de revisões, horário do servidor, autor, responsável, estado, referência e resumo criptográfico do turno | A identificação é individual com códigos separados. Acesso compartilhado identifica apenas a equipe. O histórico não é inviolável contra administradores do servidor. |
| Qual parte da evidência é humana? | Revisões escritas pela equipe e metadados da execução | Pensa e Fala são simulações. Contagens não estimam prevalência na população. Validar com pessoas reais antes de generalizar. |

## Próximas prioridades

| Ordem | Lacuna de uso | Como avaliar a entrega |
|---|---|---|
| 1 | Recuperar execuções após fechar a aba, com fila, cancelamento e reconexão | Duas pessoas retomam a mesma rodada sem duplicar chamadas. A desconexão preserva os registros e o custo. |
| 2 | Unir diversas evidências a um achado, com temas e contrapontos | A pessoa revisora chega às ocorrências favoráveis e contrárias em duas versões e identifica possíveis falhas do agente. |
| 3 | Governança por projeto, retenção e acesso externo | Uma pessoa convidada vê só o projeto autorizado. A equipe consegue expirar acesso e aplicar descarte auditável. |
| 4 | Reprodução visual opcional com consentimento, ocultação e prazo de retenção | Revisar o instante de uma ação sem expor convites, dados pessoais ou credenciais. Até lá, sem mapas de calor ou reprodução histórica. |
| 5 | Comparação por tarefa e segmento, avaliação de coerência e integração com tickets | A tela sinaliza mudanças de composição e separa regressão do produto de mudança do agente. Uma correção liga o achado ao reteste. |

## Como validar o próprio Horus

Convidar pessoas de pesquisa, design e revisão para três tarefas sem orientação. Preparar uma rodada sem entregar a hipótese ao agente. Rastrear uma recomendação até o evento e identificar uma interpretação alternativa. Comparar duas versões e explicar por que uma diferença pode ser inconclusiva. Observar erros, pedidos de ajuda, tempo para encontrar a evidência, recuperação após interrupção e quais dados saem da ferramenta para planilhas. Revisar a prioridade das lacunas conforme as dificuldades observadas.
