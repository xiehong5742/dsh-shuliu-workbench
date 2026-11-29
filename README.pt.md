# 数流工坊 (Shuliu Workbench) — Editor local de fluxos de trabalho de dados de código aberto

[中文](README.md) | [English](README.en.md) | [日本語](README.ja.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português](README.pt.md) | [한국어](README.ko.md)

O 数流工坊 (Shuliu Workbench) é um editor local de fluxos de trabalho de dados de código aberto, além de ser um plugin Cordis do DeepSeek Harness. Fontes de dados, limpeza, agregação e gráficos são todos representados como nós na tela (canvas). Os usuários podem primeiro arrastar, conectar e configurar as etapas e, em seguida, executar o fluxo inteiro ou apenas um nó.

## Início local

Requer Node.js 22.12+. Execute os comandos a seguir após entrar no diretório raiz do código-fonte.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Abra o [数流工坊](http://127.0.0.1:4317). Na primeira inicialização, será exibido um exemplo que vai de pedidos de venda a um gráfico de comparação regional. Você pode clicar em「Novo」no topo para salvar uma tela em branco.

O workbench escuta apenas em `127.0.0.1`. Use `npm.cmd start -- --port 4320 --data C:\Data\shuliu` para especificar a porta e o diretório de dados. Cada instância em execução deve usar um diretório de dados independente.

No modo autônomo (standalone), é possível definir `DEEPSEEK_API_KEY` por meio de variáveis de ambiente ou do arquivo `.env` na raiz do projeto. `DEEPSEEK_MODEL` usa `deepseek-v4-flash` por padrão. As chamadas ao modelo enviam apenas o objetivo, os requisitos das etapas, os nomes dos campos e os parâmetros necessários das operações anteriores. As linhas de dados dos arquivos permanecem no local.

## Instalação no DeepSeek Harness

A instalação usa o formato de pacote composto nativo `dsh`. Execute os comandos a seguir no diretório que contém o pacote de lançamento. Você pode substituir `web` pelo nome do perfil compatível que você utiliza.

```powershell
dsh plugin --profile web add ./dsh-shuliu-workbench-0.1.2.tgz
dsh --profile web
```

Se o `dsh.cmd` incluído na versão para desktop do Windows não estiver no PATH, ele pode ser chamado diretamente. Por exemplo, execute o seguinte comando no PowerShell:

```powershell
$dsh = Join-Path $env:LOCALAPPDATA 'Programs/DeepSeek Harness/resources/runtime/cli/bin/dsh.cmd'
& $dsh plugin --profile desktop add ./dsh-shuliu-workbench-0.1.2.tgz
```

Selecione「数流工坊」na barra lateral do Harness. Quando não houver espaço suficiente na barra lateral, você pode acessá-lo por meio de「Mais」. O comando local `/shuliu` também pode retornar o endereço do workbench. Você pode abrir diretamente o [workbench iniciado pelo Harness](http://127.0.0.1:4318). A ferramenta do modelo se chama `shuliu_workbench`; ao receber `goal`, ela gera um link de rascunho para revisão.

O plugin usa as credenciais de modelo já configuradas por meio do serviço LLM do Harness. O adaptador padrão é `deepseek-official` e o modelo é `deepseek-v4-flash`. Antes da inicialização, você pode definir `SHULIU_HARNESS_PROVIDER`, `SHULIU_HARNESS_MODEL`, `SHULIU_PORT` ou `SHULIU_DATA_DIR`. No modo Harness, o diretório de dados padrão é `DSH_HOME/shuliu-workbench`.

Use `dsh --profile web --dump-config` para inspecionar a camada do plugin `shuliu-workbench`. Referência da estrutura: [documentação de empacotamento de plugins do DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/develop/basic/publish.zh.md).

## Pacote de lançamento e documentação

Baixe o pacote de instalação em [v0.1.2 Release](https://github.com/xiehong5742/dsh-shuliu-workbench/releases/tag/v0.1.2):

- `dsh-shuliu-workbench-0.1.2-portable.tgz` — **versão recomendada**. Inclui a interface pré-compilada e todas as dependências de produção em versões fixas, sem necessidade de compilar a interface nem de recorrer a um marketplace de plugins adicional.
- `dsh-shuliu-workbench-0.1.2.tgz` — versão padrão.

Para etapas detalhadas de instalação, o método de verificação SHA-256 e as notas de compatibilidade, consulte [INSTALL.md](INSTALL.md). Os termos de licença estão em [LICENSE](LICENSE) e o histórico de alterações de versão em [CHANGELOG.md](CHANGELOG.md).

## Como usar

1. Na biblioteca de nós, clique em「Adicionar fonte de dados」e selecione CSV, TSV, JSON ou XLSX local em UTF-8, ou informe uma URL HTTPS pública de dados. Para XLSX, é possível escolher a planilha; por padrão, a primeira é lida. O JSON aceita arrays de objetos, bem como arrays de objetos encapsulados em `rows` ou `data`. Cada entrada tem um limite de 10 MB, 50,000 linhas e 200 colunas.
2. Arraste os nós na tela. Arraste o ponto de saída à direita de um nó até o ponto de entrada à esquerda de outro nó. Cada porta de entrada recebe uma linha; nós de associação com duas entradas usam duas portas para conectar as tabelas da esquerda e da direita. Clique em uma linha para desconectá-la.
3. Adicione etapas de negócio a partir da biblioteca de nós. Você pode primeiro escrever os requisitos e salvar, e depois conectar os dados e configurar o código. Também é possível inserir o objetivo final, selecionar「IA decompor objetivo」e, após revisar o rascunho, clicar em「Aplicar à tela」. A orquestração completa gera uma nova versão do fluxo de trabalho. Os nós não referenciados pelo rascunho podem ser visualizados na versão original.
4. Clique em um nó para ver a descrição de negócio, o requisito original, o código de implementação e a versão. O painel de código mostra o programa JSON executável. O motor de execução interpreta as operações e os parâmetros validados. Nós de negócio com código vazio podem ser mantidos como rascunho; durante a execução, será exibida uma mensagem indicando que precisam ser configurados.
5. Use「Executar este nó」para executar a etapa selecionada e suas etapas anteriores, ou「Executar fluxo de trabalho」para executar a tela completa. Cada nó bem-sucedido permite visualizar uma tabela ou um gráfico e exportar o CSV completo. A visualização de tabela mostra as primeiras 200 linhas e os gráficos plotam no máximo 50 registros válidos.

## Versionamento e rastreabilidade de dados

- **Versão do fluxo de trabalho** registra o objetivo, a posição dos nós, as referências de versão das etapas e as conexões. Por meio de「Registro de versões」é possível visualizar telas históricas e as execuções correspondentes; a restauração gera uma nova versão do fluxo de trabalho. Versões cujas alterações não afetam a execução, como movimentações de layout, permitem ver a execução original, e a área de resultados mantém o número da versão original do fluxo.
- **Versão da etapa** preserva o requisito original do nó e cada alteração salva. Cada versão contém o requisito, a descrição de negócio, o programa de implementação, a origem, a versão da aplicação e o horário. É possível restaurá-la individualmente como uma nova versão de etapa. O workbench não salva em disco conversas com o modelo nem rascunhos não aplicados.
- **Registro de execução** está vinculado à versão do fluxo de trabalho, à versão da etapa, à versão do motor de execução e ao SHA-256. Cada nó registra a implementação, as entradas anteriores e o valor de verificação do resultado. Na importação de fontes de dados, um snapshot imutável é salvo; uma nova importação ou substituição gera uma nova versão do nó. Os resultados da execução original podem ser consultados por versão histórica ou número de execução.
- **Lançamento da aplicação** é marcado por `package.json`, `CHANGELOG.md` e pela tag Git `vX.Y.Z`. O nome do arquivo do pacote de instalação contém a mesma versão. Após a aceitação, use `npm version patch|minor|major` para atualizar a versão e criar a tag de lançamento. O repositório de código-fonte pode voltar ao lançamento inicial com `git switch --detach v0.1.0`; usar o `.tgz` arquivado correspondente permite reverter o plugin do Harness. Antes de reverter, faça backup do diretório de dados e verifique `release.format`. Os dados de snapshot de versão não incluem binários de versões antigas da aplicação. A execução usa a versão instalada atualmente.

O diretório de dados local contém `project.json`, `data/` e `results/`. Após parar o workbench, é possível copiá-lo por inteiro para fins de backup. A versão atual usa um único projeto e um modelo executado localmente. Fontes de dados precisam ser importadas como snapshots de tabela. Bancos de dados e conectores de atualização contínua podem ser adicionados por meio da camada de fontes de dados.

## Desenvolvimento e lançamento

```powershell
npm.cmd run build
npm.cmd test
npm.cmd pack
```

Durante o desenvolvimento, execute primeiro `npm.cmd start` e, em seguida, use `npm.cmd run dev` para iniciar o serviço Vite com proxy de API local. Os pontos de entrada da implementação são `src/main.jsx`, `lib/operations.mjs`, `lib/store.mjs`, `lib/planner.mjs` e `plugin.mjs`.

O projeto do modelo de fluxo de trabalho, dos nós de operação e do editor foi inspirado, respectivamente, em [KNIME core](https://github.com/knime-oss/knime-core), [KNIME base](https://github.com/knime-oss/knime-base) e [KNIME workbench](https://github.com/knime-oss/knime-workbench). A implementação foi escrita de forma independente e é publicada sob a licença Apache-2.0.
