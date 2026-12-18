# Referência executável do Exlab

A pasta superior guarda a árvore original da main. Este diretório adicional preserva a validação do Exlab, que incluía alterações locais da linha horus/openrouter ausentes naquela árvore. A lista SHA256SUMS registra os 18 arquivos de execução e do motor instalados na validação. O restante reúne a aplicação, dependências declaradas e testes para reprodução independente.

Verifique a origem a partir deste diretório.

```sh
(cd apps/frontend/navegacao && sha256sum -c ../../../SHA256SUMS)
npm ci --prefix apps/frontend
(cd apps/frontend && npx playwright install chromium)
HORUS_TESTAR_BOTS=1 HORUS_TESTAR_IANA=1 make test
```

Use Node 22.22.3 ou mais recente, Python 3, Linux com Chromium, Xvfb e xauth. A suíte de navegador usa o protótipo de teste e respostas simuladas. O teste opcional da IANA requer rede. As variáveis acima não iniciam participações reais no Exlab. Credenciais, convites, saldo e relatórios de operação ficam sob guarda privada. A cópia de referência não deve ser servida pela aplicação da raiz.
