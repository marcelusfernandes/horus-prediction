# Exlab no Horus

## Execução automática no servidor

Com EXLAB_SINTETICO configurada pelo cofre no processo do servidor, cole o convite, liste perfis e regiões, escolha de 1 a 10 participantes, confira o máximo de decisões e autorize o lote. **Iniciar teste automático** abre um contexto isolado por persona em paralelo. Mantenha a página aberta e baixe o relatório ao final. A interrupção encerra o lote. A versão com a chave dispensa a extensão.

O runtime exige o Playwright do projeto e o Chromium correspondente. Instale com `npm ci` e `npx playwright install chromium --only-shell` em apps/frontend. A chave segue somente para o convite e o endpoint de sessão correspondentes em exlab.tech. O navegador recebe só o ambiente de execução mínimo. O servidor verifica a identificação sintética antes do aceite. Não preencha chaves no formulário.

Os controles do Exlab de abertura da sessão e apresentação do enunciado são automáticos. No protótipo, o Gemini recebe o enunciado visível, imagens, controles e histórico, e escolhe uma ação por vez. Uma rolagem também consome uma decisão. O questionário fica fora do estudo. A confirmação de sucesso exige que o Exlab aceite o evento de desfecho positivo. Uma repetição de tela interrompe a persona para evitar ciclos. O tempo inclui espera pelo modelo.

Para verificar com navegador real e dados simulados, execute `HORUS_TESTAR_BOTS=1 npm test -- navegacao/exlab.test.mjs` em apps/frontend. O teste não registra sessões externas.

## Modo anterior sem chave sintética

O formulário detecta convites HTTPS de exlab.tech com o caminho /t/ e um identificador. Use uma sessão sintética identificável e autorizada por vez. A pesquisa pode contabilizar a visita junto com as respostas humanas. Prefira uma cópia para validação.

## Leitura visual com a extensão

1. Instale a versão 1.1.0 da extensão descompactada vinculada ao endereço atual do Horus. Recarregue o Horus e informe o convite. Confira se a opção de leitura visual aparece.
2. Abra o convite na mesma janela. A verificação e o consentimento são pessoais. Deixe a tarefa e o protótipo visíveis. Não use a captura se houver informações privadas na área visível da aba.
3. No Horus, escolha o perfil fictício e a região. Selecione até quatro decisões, reserve uma delas para verificar o efeito final e marque o aceite do envio de imagens. O modo visual dispensa a digitação da tarefa.
4. Selecione **Preparar navegação visual**. Volte ao Exlab e clique no ícone do Horus. A permissão temporária de captura é concedida nessa aba. A troca de aba ou outro clique no ícone interrompe o fluxo.
5. Confira a conclusão no relatório. Uma tela diferente ou uma frase citada pelo modelo não bastam para comprovar o resultado do estudo.

A captura JPEG cobre o conteúdo visível da aba, incluindo o enunciado externo ao quadro. A extensão envia a imagem e as coordenadas dos controles ao Horus. O Gemini 4 Carbon recebe esses dados pelo OpenRouter, junto com o perfil, a região e, nas rodadas seguintes, o objetivo lido e os nomes dos controles acionados. As capturas não são gravadas no diário do Horus nem exportadas. O provedor pode retê-las conforme suas políticas. A imagem pode conter informações que os filtros de texto não conseguem detectar.

A seleção pertence ao modelo. A extensão mapeia a escolha para um único controle HTML visível no quadro do protótipo. Ela confere a aba, documentos, textos, geometria e imagem novamente antes do clique. Animações ou mudanças de layout podem interromper a execução. Ao detectar a ausência do quadro ou um questionário, a extensão para. A intervenção humana depois de um clique não conta como navegação autônoma. Não há rolagem automática, preenchimento de campos nem suporte a alvos desenhados em canvas no Exlab.

A opção **Testar a leitura visual com uma tarefa fictícia** permite variar só o enunciado em uma imagem mantendo a posição dos três controles. O teste usa o serviço real, com um simulador local de seleção. Não valida o funcionamento da extensão no Exlab.

## Sessão assistida por texto

Desmarque a leitura visual ou use o formulário sem a extensão.

1. Abra o convite, faça a verificação e leia os termos. Se aceitar, pare na tarefa. Se já houver uma sessão na tela de agradecimento, não a repita sem autorização.
2. Informe a tarefa, um perfil e uma região. Confirme o aceite e prepare a sessão. Essa etapa não chama o modelo.
3. Copie os textos e os nomes dos controles ou use a extensão opcional. Revise dados pessoais e informações privadas. Pressione **Pedir decisão ao Gemini** uma vez por tela.
4. Aplique a escolha no protótipo e confira a mudança antes de enviar a tela seguinte. O botão da extensão só tenta clicar na opção única que ainda esteja visível e corresponda à tela que foi lida.
5. Registre o desfecho observado e baixe o relatório. A indicação de objetivo pelo modelo é uma hipótese apoiada por um trecho da tela. Não equivale ao resultado medido pelo Exlab.

O convite fica no navegador. O serviço recebe por POST autenticado em /api/passo a tarefa, o perfil fictício, a região, os textos revisados e o histórico de escolhas. O limite global do motor é compartilhado com o fluxo de links públicos. A extensão não recebe credenciais da API. Para gerar o pacote, execute em apps/frontend/navegacao o comando abaixo com a origem HTTPS do túnel e um destino privado fora do repositório.

```bash
python3 pacote.py "$HORUS_PUBLICO" "$HORUS_EXTENSAO"
```

Defina HORUS_EXTENSAO no processo do servidor para habilitar o download. Recrie o pacote e remova a extensão anterior se mudar de túnel. O manifesto restringe a integração ao endereço do Horus e aos hosts exlab.tech e run.exlab.tech. O leitor experimental depende de uma única aba do convite e de um único quadro /p/ com controles HTML. No modo de texto, não interpreta canvas ou imagens. Não automatiza consentimento, desafios humanos, formulários nem o envio de respostas. Se houver bloqueio, a entrada manual continua disponível. O protótipo pode associar efeitos a qualquer botão, por isso no modo assistido cada clique é confirmado pelo operador.

O teste local usa páginas fictícias. Para aceite real, confira manualmente a importação e cada clique em uma sessão autorizada, o custo no registro do servidor e o resultado na pesquisa.

Em uma tabela com versões na primeira coluna, a extensão acrescenta a versão a cada botão da linha. Quando ainda houver nomes repetidos, identifique as seções manualmente e aplique a escolha na aba do protótipo. Se houver mais de 24 controles, selecione a área da tarefa manualmente. Uma janela de diálogo visível tem prioridade sobre o texto de fundo.

Se o teste avançar para a avaliação de facilidade, registre o efeito visível da última ação antes de encerrar. A abertura do questionário não comprova que a alteração ocorreu. O relatório distingue a observação do operador da conclusão do modelo.

## Diagnóstico e comparação

**Personalidade e repetição do grupo** permite repetir uma amostra. O código do grupo e a posição da pessoa determinam o sorteio do nome fictício e dos cinco traços OCEAN de 0 a 10 em décimos. Perfis e regiões são atribuídos na ordem das listas, em ciclos independentes. Eles entram no contexto do modelo sem determinar personalidade. Repita o código, a quantidade e as listas na mesma ordem para comparar navegadores. O modelo pode variar mesmo com a mesma entrada.

Os dois modos usam Playwright e uma área de 1280 × 900. A janela gráfica usa Chromium completo em display virtual isolado, com uma captura na aba por decisão. Instale também o Chromium completo com `npx playwright install chromium`, xvfb, xauth e Python 3. O modo sem janela usa o shell do Chromium. Os dois enviam as imagens ao modelo. A captura não vai para os arquivos.

Para cada turno, o Gemini recebe o estado anterior e interpreta clareza, esforço e um evento do catálogo interpessoal. O PHB v3 aplica o evento depois da decisão para o turno seguinte. A intensidade baixa, média ou alta vale 0,25, 0,50 ou 0,75. Neutro sempre vale zero. A identidade parte dos valores padrão do motor, compartilhados como referência inicial. Cada participante tem estado próprio. Navegar, rolar, sentir dificuldade ou concluir não basta para inferir um evento interpessoal. As avaliações de clareza e esforço são qualitativas e separadas do PHB.

**Baixar JSON** organiza por participante e turno os estados antes e depois, diferenças, log do motor, efeitos observados, custo, latência e eventos originais. Os deltas relacionais do log são anteriores ao retorno do motor. A diferença dos estados exibidos é a variação efetiva. A coordenada do alvo é normalizada de 0 a 1000 e o identificador da tela representa o mapa de controles e texto. Um resultado só conta como sucesso quando o Exlab confirma o evento.

Com o arquivamento ligado, o servidor grava um documento por execução no diretório privado `relatorios-horus` ao lado do registro de uso. A senha compartilhada do Horus dá acesso aos 30 relatórios mais recentes. Relatórios mais antigos continuam em disco. O histórico contém textos e perfis fictícios. O arquivo dispensa imagens e identificadores do convite. Nenhum estado é calculado retroativamente para execuções antigas.

No servidor de comparação, as 62 decisões iniciais esgotadas bloqueiam novas chamadas por padrão. Apenas um novo lote Exlab autorizado na interface pode reutilizar a sobra monetária, até 40 decisões adicionais no total, com reserva de US$ 0,03 por decisão dentro dos mesmos US$ 1,86 cumulativos. Não ocorre recarga ou execução automática.
