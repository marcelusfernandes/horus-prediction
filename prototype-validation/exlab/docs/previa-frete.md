# Prévia do estudo de frete

Gere a versão autocontida na raiz do repositório.

```sh
npm ci --prefix apps/frontend
npm --prefix apps/frontend run build:horus
```

Abra `apps/frontend/dist-horus/index.html` no navegador. O HTML contém os estilos
e scripts, e funciona sem servidor. Na interface existente, a tela fica em
`/produto/#/horus`.

O exemplo começa com seis participantes, perfis Cauteloso e Prático e regiões
Sudeste e Nordeste. É possível executar de 1 a 60 participantes por estudo.
Ajuste a configuração e inicie o estudo para acompanhar a loja e os passos da
sessão ativa. A seleção manual fica disponível quando o estudo terminar ou for
interrompido. No relatório, selecione um participante para abrir seu motivo e as
evidências registradas. O progresso fica na página até recarregar ou iniciar outra
execução.

A prévia roda na loja de demonstração incluída em `demo://loja`. Cada participante
usa uma sessão local com uma raiz própria da loja. Nenhuma compra é concluída e
nenhuma URL externa é carregada. Os resultados descrevem a simulação e devem ser
interpretados no contexto da tarefa de frete.

Os arquétipos do Horus orientam a primeira decisão de cada perfil. A prévia usa
regras locais para consultar o que a loja exibe a cada passo. As transições
afetivas do motor Python e as sessões persistidas ficam no laboratório original.

Para verificar o fluxo no HTML gerado, execute
`node apps/frontend/tests/horus-e2e.mjs --jsdom` na raiz do repositório.
O teste abre o arquivo com DOM simulado e verifica reexecução, interrupção,
bloqueio de URLs externas e links para os passos.
