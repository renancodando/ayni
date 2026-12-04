# Neural Core · Arquitetura, validação e continuidade da alpha

## Arquitetura e fluxo

```mermaid
flowchart TD
  Mensagem[Mensagem no navegador] --> Roteador[Gênese e eventos versionados]
  Roteador --> Verificadores[Memória, grafo, matemática e habilidades]
  Roteador --> Geração[AYNI-LM em Worker]
  Geração --> Cache[Pesos INT8 verificados e cache local]
  Geração --> Triagem[Triagem de caracteres e repetição]
  Triagem --> Chat[Resposta, origem e evidências]
  Verificadores --> Chat
  Chat --> IndexedDB[(Histórico, fatos e checkpoints)]
  IndexedDB --> Sono[Consolidação autorizada da GRU]
  Sono --> IndexedDB
  Estudio[Estúdio] --> Experimentos[Workers de mundo, visão, habilidades e treino]
  Experimentos --> IndexedDB
```

`src/core/genese.js` seleciona o processamento por intenção, registra eventos com duração real e mantém os resultados do grafo, do verificador racional e da memória quando há dados confirmados. Um pedido criativo reconhecido é enviado ao modelo, com orçamento por tokens, atenção lexical, últimos turnos disponíveis e meios de interromper a saída. A triagem verifica formato e repetição. Fatos ainda exigem fontes ou confirmação do usuário. A atenção do Transformer inspecionada no estúdio é uma amostra do prefill, calculada pelo modelo.

`src/language/ayni-lm/` contém inferência, BPE de bytes, amostragem, inspeção, preferências e comunicação versionada com o Worker. O perfil Leve consulta o encoder experimental para examinar intenção e candidatos da memória ao fazer geração. As posições e escores do encoder são pistas de busca. A evidência textual confirmada entra no prompt como dado e a geração pode usar os tokens do histórico que couberem. A qualidade da recuperação contextual, o resumo progressivo e o uso amplo do encoder continuam em pesquisa. [Model card](ayni-lm-model-card.md)

O laboratório preserva as redes antigas. `src/neural/stdp.js` compara uma sinapse plástica e um controle de peso fixo em condições temporais delimitadas. Mede potenciais, impulsos, ordem de disparos e pesos, com limiar e período refratário. O experimento de expansão da FFN usou 48 passos de ajuste por candidato, a mesma partição e o mesmo orçamento do controle. O aumento de 479.904 para 535.200 parâmetros preservou os logits inicialmente em até `1,72 × 10⁻⁵`. A perda de validação foi 1,182 no candidato, 1,181 no controle e 1,160 no modelo em uso. A regra rejeitou a expansão. [Resultados da mutação](benchmarks/plasticidade-ffn.json) · [Bi e Poo](https://doi.org/10.1523/JNEUROSCI.18-24-10464.1998)

`src/core/consolidacao/` revê contradições e, com pares suficientes, treina uma cópia da GRU durante duas épocas. Validação e retenção usam subconjuntos disjuntos dos exemplos já reservados pelo usuário, que podem ter participado da validação de treinos manuais anteriores. A promoção exige autorização, melhora em validação, tolerância de retenção e igualdade da revisão. A transação persiste checkpoint e evolução. A interação interrompe o trabalho e o próximo ciclo recomeça; a aba precisa estar ativa. Os Transformers mantêm os pesos do catálogo durante essas atividades. [Testes](../tests/consolidacao-documentos.test.js)

`src/world/neural/` separa simulador, observação local, preditor, planejamento e verificação. A MLP tem 508 parâmetros e aprende quatro classes de transição com SGD sobre transições observadas. A observação inclui indicadores de obstáculo, meta e terreno nas posições vizinhas. A* recebe os estados previstos e a geometria do mapa, e os trajetos são reexecutados no simulador. A investigação confirma um objetivo delimitado, executa três sementes, persiste resultados após cada ensaio e pausa para priorizar a conversa. Os experimentos usam as mesmas regras locais do simulador. [Benchmark](benchmarks/neural-core-alpha.1.json) · [Watkins e Dayan](https://doi.org/10.1007/BF00992698) · [Hart et al.](https://doi.org/10.1109/TSSC.1968.300136)

`src/skills/` enumera agregados e operações aritméticas em uma DSL de listas de até 32 números. Uma composição copia a versão aprovada da habilidade base e adiciona uma ordenação ou um filtro enumerados a partir dos exemplos de treino. A execução tem tipagem, orçamento de operações e limite de profundidade. O teste final é aplicado uma vez ao candidato selecionado na validação. As habilidades e seus históricos continuam utilizáveis pelo estúdio e pela conversa. [Testes da DSL](../tests/habilidades.test.js)

`src/multimodal/` preserva a consulta de documentos UTF-8 e acrescenta classificação local de PNG. O pré-processamento limita bytes e dimensões antes de decodificar a imagem. As três classes são treinadas em imagens procedurais. Fatos visuais só entram na memória após o usuário confirmar a observação. [Manifesto](../models/visao/manifesto.json) · [Testes de visão](../tests/visao.test.js)

## Migração, segurança e hospedagem

O IndexedDB `ayni-local`, store `cerebro`, continua na mesma origem da aplicação. O envelope aceito permanece nas versões de backup anteriores. Novos campos validam individualmente a versão, com valores iniciais para preferências, experimentos e investigação. Os formatos das memórias e das redes pessoais são preservados. Uma habilidade sintetizada na 2.0 permanece no esquema 1. Uma composição usa esquema 2. A consolidação restaura registros anteriores e adiciona o checkpoint para reversão com verificação de revisão. As cópias locais mantêm a política anterior de até cinco revisões. [Migração](../src/migration/memoria.js) · [Persistência](../src/memoria.js)

Arquivos de backup validados são importados via transação IndexedDB e confirmação. O peso da GRU permanece com seu esquema e pode ser usado no motor anterior. Pares autorizados podem ser exportados para uma execução deliberada do pipeline. Checkpoints `.pt` de desenvolvimento ficam em disco local. Preserve backups antes de voltar a uma versão do aplicativo que desconheça os campos novos. Ao mudar a origem, exporte na origem antiga e importe na nova. A recuperação oferece revisões válidas quando o estado mais recente falha na validação.

O Service Worker instala um conjunto de recursos com hashes de integridade. Pesos AYNI-LM são carregados sob demanda da origem da aplicação e entram num cache com chave por SHA-256. Abra **AYNI-LM** e carregue o perfil desejado enquanto há rede para preparar o uso offline. O cache do navegador pode ser descartado pelo sistema. O build verifica os binários e tokenizadores versionados, com 5.309.322 bytes no catálogo verificado. `vercel.json` publica `dist/` e define CSP. Acesso à WebGPU e a origens externas pertence ao painel legado WebLLM de carregamento explícito. O chat próprio executa geração CPU em Worker, sem enviar dados a redes externas. [Build](../scripts/build.mjs) · [CSP](../vercel.json)

Textos do usuário e do modelo são exibidos por nós DOM. A renderização de Markdown cobre ênfase, código, fórmulas em fonte monoespaçada e tabelas. Código, trechos importados e texto gerado são dados no sistema. O modelo fica isolado de ferramentas e permissões. O núcleo dá acesso a cálculos, procedimentos e alterações de estado através de validadores determinísticos. Os documentos de sessão são removidos ao fechar ou recarregar. A exclusão dos dados da memória e a exclusão do cache de modelos são ações locais separadas.

## Comparação e validação

A auditoria partiu do commit `940c2c9`, com 87 testes Node e a suíte Chromium. A rede conversacional própria da 2.0 usa uma GRU com 9.516 posições de parâmetros alocadas, estado recorrente de 20, vocabulário de 192 posições, recorte de 30 tokens e até 64 exemplos de treino. Pesos corrigidos pelo usuário dependem do histórico local. A distribuição anterior vinha sem pesos treinados para o diálogo próprio. Leve e Micro adicionam 479.904 e 4.196.608 parâmetros próprios, respectivamente, com pesos distribuídos, cálculos verificados e memória preservada. [Auditoria](auditoria-neural-core.md) · [Treino](ayni-lm-model-card.md)

O benchmark `ayni-neural/1` executa os mesmos onze cenários nas duas versões do núcleo e nos modelos isolados e integrados. Lê apenas os artefatos locais e aplica critérios de texto ou respostas exatas por tarefa. O cenário criativo contou a geração dos dois modelos integrados, com veredito negativo porque a saída não tratou do assunto pedido. Os resultados podem ser reproduzidos pelo comando abaixo. [Amostras e critérios](benchmarks/neural-core-alpha.1.json)

| Cenário | 2.0 próprio | 2.1 verificadores | Leve e Micro integrados, cada | Leve e Micro isolados, cada |
| --- | ---: | ---: | ---: | ---: |
| Informal | 0/2 | 0/2 | 0/2 | 1/2 |
| Memória e correção | 1/1 | 1/1 | 1/1 | 0/1 |
| Dedução | 2/2 | 2/2 | 2/2 | 0/2 |
| Matemática | 1/4 | 4/4 | 4/4 | 0/4 |
| Metacognição | 1/1 | 1/1 | 1/1 | 0/1 |
| Criação | 0/1 | 0/1 | 0/1 | 0/1 |

```sh
baseline=$(mktemp -d)
git archive 940c2c945eb9cba0952b0f416c1a1408d17bec9e | tar -x -C "$baseline"
npm run benchmark:neural -- "$baseline"
```

Nas três sementes do mundo, o erro de estado foi de 0, 2 e 3 transições, em 1.668 por semente. O comparador que tenta seguir em frente acertou 1.294/1.668. A acurácia média foi 99,90% e o desvio-padrão populacional, 0,075 ponto percentual. A política neural e a heurística verificaram 8/8 trajetos por semente. A aleatória obteve 0/8 em cada ensaio com horizonte de 80 passos. As sementes avaliam inicializações nos mesmos oito mapas reservados de tamanhos 8 e 9. O preditor ainda tem erros de categoria, recompensa e término. A comparação não mede generalização para novas regras nem vantagem sobre a heurística. [Resultados por mapa](benchmarks/neural-core-alpha.1.json)

O teste de fumaça local no Chromium 156 executou migração 1.0, backup, restauração, geração e interrupção offline, dedução, matemática, habilidades compostas, investigação, consolidação, imagem PNG e STDP. A largura passou em 320, 375, 390, 430, 768, 1024, 1440 e 1920 px, sem rolagem horizontal. O teste verifica ausência de erros de console e requisições externas no fluxo próprio. Duas execuções da mesma amostra de Leve no laboratório geraram 15 tokens a 258 e 279 tokens/s, com 14,1 e 10,3 ms de prefill. São observações em Chromium e CPU do executor, influenciadas por JIT, prompt, temperatura e carga local. [Suíte Chromium](../scripts/browser-check.mjs)

O build, os 105 testes Node, os seis testes PyTorch/JavaScript e `npm audit` passaram no executor Linux x64. Os testes neurais cobrem causalidade, contagem, gradientes por diferenças finitas e paridade por prefixo no modelo de bancada nos formatos FP32 e INT8. O maior erro absoluto entre a implementação Python e JavaScript foi `5,96 × 10⁻⁸` na referência controlada de cada formato. A execução da WebGPU fica no painel legado. A suíte não exercitou Qwen, Safari, Firefox, Edge, dispositivos móveis físicos ou leitores de tela. [Testes de fundação](../training/tests/test_fundacao.py) · [Testes JS](../tests/)

## Próximo ciclo

A prioridade é ampliar diálogos contemporâneos autorizados e desenvolver uma tarefa de cópia de entidades com partições independentes e famílias distintas. Registre naturalidade, continuidade, factualidade e generalização antes de aumentar os modelos. Mantenha as métricas separadas dos verificadores e teste roteamento semântico com riscos e custos medidos. Core e Advanced dependem de corpus adequado e treinamento ainda não executado.

A integração continua com composição mais geral de habilidades, modelagem latente, regras alternativas do mundo, fases retomáveis de treinamento, adaptação comportamental avaliada e visão e áudio em domínios maiores. O relatório da alpha documenta o que foi medido e a matriz cobre as especificações que seguem abertas. [Matriz Neural Core](matriz-neural-core.md)
