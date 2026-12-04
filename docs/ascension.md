# Cognitive Ascension · Relatório da 2.2.0-alpha.1

O recorte entregue combina dois Transformers próprios atualizados, leitura de vínculos entre mensagens, um encoder de intenção e treino incremental da saída no navegador. A versão é uma alpha. A geração aberta, a recuperação contextual geral e o aumento paramétrico continuam condicionados aos resultados de pesquisa. [Auditoria](auditoria-ascension.md) · [Model card](treino-ascension.md)

## Fluxo da conversa

```mermaid
flowchart TD
  Usuario[Mensagem do usuário] --> Genese[Orquestrador Gênese]
  Genese --> Provas[Verificadores, fatos confirmados e habilidades]
  Genese --> Relatos[Últimas 20 mensagens do usuário]
  Relatos --> Vínculos[Vínculo de entidades e fonte literal]
  Relatos --> Ponteiro[Ponteiro próprio em Worker]
  Genese --> Encoder[Encoder contrastivo em Worker]
  Encoder --> Modelo[Leve ou Micro local]
  Ponteiro --> Modelo
  Modelo --> Critico[Triagem de candidatos]
  Critico --> Resposta[Resposta com origem]
  Vínculos --> Resposta
  Provas --> Resposta
  Usuario --> Episodios[(Histórico no IndexedDB)]
  Resposta --> Episodios
  Pares[Pares explicitamente autorizados] --> Sono[Validação, retenção e ajuste local]
  Sono --> Modelo
```

O vínculo de entidades consulta falas do usuário, inclusive quando a saída anterior foi desconhecimento. A leitura mantém rótulo, posição, período e polaridade quando a gramática os reconhece. Um relato condicionado ou negado pode ser descartado ou invalidar uma afirmação antiga. O trecho recuperado aparece em **Evidências e execução**. Vínculos são derivados em memória de trabalho, a partir do histórico já salvo. Assim eles podem ser revistos sem gravar uma inferência como definição confirmada. O alcance é de 20 mensagens e as formas gramaticais reconhecidas são delimitadas. A síntese de resumo progressivo e o rastreamento geral de pronomes seguem pendentes.

O ponteiro convolucional usa embeddings próprios de palavra e subpalavras, contexto local, sinais de posição e seleção condicionada à pergunta. Ele aponta spans de até três palavras ou se abstém. A 2.2 exige que o conteúdo observado venha do usuário e preserve a grafia do trecho. O ponteiro pode corroborar um vínculo ou fornecer um trecho candidato ao prompt. Sua saída por si só carece de verificação factual. O vocabulário de sinais normalizados é usado como recurso auxiliar e o resultado não tem autorização para gravar fatos. [Pesos e validação](../models/contexto/manifesto.json)

O roteamento consulta o encoder também quando o classificador anterior deixaria a mensagem sem análise neural. Cálculos, deduções, comandos de ensino e habilidades conservam seus guardas. A busca mistura cosseno de embeddings e sinais lexicais para ordenar candidatos que já passaram pelo filtro lexical. Esse ganho foi medido em relevância de classe, com MRR menor que o comparador lexical. Em consequência, esse componente permanece restrito ao reranqueamento de candidatos. Os cálculos preservam a verificação independente. [Benchmark semântico](benchmarks/ascension/semantica.json)

Na criação, o prompt pode continuar a partir de um trecho de assunto retirado da mensagem. A triagem verifica ligação temática, formato, repetição e fechamento declarativo quando há prefixo. O texto gerado é material de conversa, sem efeitos sobre permissões ou memórias factualizadas. Em relato de cansaço, o encoder pode selecionar uma resposta contextual curta quando a geração genérica é descartada. A evidência distingue essa interpretação de uma continuação neural. [Código do fluxo](../src/core/genese.js)

## Comparação de contexto

O teste por igualdade de trecho considera correto o valor esperado, com ignoração de caixa e acentos. Nos exemplos que não trazem a informação, a abstenção é correta. Os formulários, as pessoas e os objetos foram reservados. As duas reservas usam estruturas e conjuntos de entidades diferentes. O benchmark executou o ponteiro e os vínculos em separado e os verificadores dos três núcleos com o mesmo histórico. A avaliação do Transformer isolado reutiliza, separadamente, a bateria da 2.1 com 36 casos e decodificação gulosa.

| Medida | 2.0 e 2.1, cada | 2.2 |
| --- | ---: | ---: |
| Primeira reserva, casos com informação | 0/502 | 168/502 |
| Primeira reserva, abstenção correta | 84/84 | 84/84 |
| Primeira reserva, total | 84/586 | 252/586 |
| Segunda reserva, casos com informação na primeira execução | 0/252 | 42/252 |
| Segunda reserva, abstenção correta | 42/42 | 42/42 |
| Segunda reserva, total na primeira execução | 42/294 | 84/294 |
| Segunda reserva, regressão da revisão publicada | 42/294 | 112/294 |
| Transformer isolado, bateria anterior | 0/36 | 0/36 por perfil |

No primeiro teste, o núcleo emitiu 251 respostas, das quais 83 divergiram do trecho esperado. Na segunda reserva, a primeira execução emitiu 84, das quais 42 divergiram. Depois de revisar o extrator de complementos e de enunciados condicionais, a regressão registrou 70 acertos em 252 casos respondíveis e 14 respostas divergentes em 84 emitidas. Nos casos dessa reserva, a recuperação ainda falhou em todas as perguntas de nome e tempo. O conjunto permanece idêntico e a regressão mede casos já observados. As metas de 85% de contexto e negação e de 90% de recuperação de entidades seguem abertas. [Primeira reserva](benchmarks/ascension/contexto-reservado.json) · [Segunda reserva](benchmarks/ascension/contexto-confirmacao.json) · [Regressão](benchmarks/ascension/contexto-regressao.json)

O ponteiro isolado acertou 130/586 e 82/294, contando abstenções. Na primeira reserva, 59 dos 113 valores emitidos eram exatos. A seleção desce abaixo da precisão estimada em validação. Por isso o runtime limita o ponteiro a candidatos com fonte e confirmação estrutural quando responde com certeza sobre um relato. As versões anteriores travavam o encaminhamento de algumas frases. No novo teste, o encoder reconheceu três de quatro relatos informais em cada perfil, com resposta de interpretação. Em quatro pedidos criativos, ambos os perfis ainda precisaram se abster após a triagem na execução revisada. Não houve avaliação humana independente de naturalidade.

No encoder, acerto de intenção em 60 frases reservadas foi 32/60 frente a 31/60 dos trigramas, com 27 acertos em 39 decisões acima do limiar. Na recuperação por classe, lexical e híbrida obtiveram respectivamente Recall@3 de 0,138 e 0,222, MRR de 0,620 e 0,590 e nDCG@5 de 0,324 e 0,532. As etiquetas avaliam a proximidade temática em classes autorais, sem equivalência factual. A promoção irrestrita da busca semântica depende de uma reserva mais ampla de perguntas e fatos. [Encoder](benchmarks/ascension/semantica.json)

## Aprendizado local e retenção

O usuário autoriza o uso dos pares que confirmou no motor de diálogo. A experiência usa até oito pares de treino e quatro de validação, com três exemplos distintos de retenção. Perguntas cruzadas são rejeitadas. O Worker calcula logits de referência do Transformer, faz 14 passos de gradiente descendente com regularização e limita cada coeficiente a ±0,45. Guarda até 160 coeficientes de maior magnitude, vinculados ao SHA-256 da base. A rede principal fica congelada nessa etapa. O ajuste é supervisionado e atua como um vetor aditivo na saída. O pré-treino e o ajuste das camadas internas seguem no ambiente Python.

A promoção exige redução da perda de treino, ganho superior a 0,01 nat em validação e regressão de retenção de até 0,025 nat. O painel só instala o candidato se a revisão dos pares, o perfil e a autorização ainda corresponderem à solicitação. O progresso concluído está no IndexedDB. A conversa interrompe o Worker ativo e o ajuste recomeça em um ciclo futuro. A reversão restaura o checkpoint anterior. No teste de navegador com rede desativada, a validação foi de 6,169 para 5,737 nats, a retenção de 1,801 para 1,786 nats, com 160 coeficientes modificados. O teste reverteu o ajuste pelo painel. Essas métricas pertencem aos pares controlados do teste. [Implementação](../src/language/ayni-lm/ajuste-local.js) · [Teste](../scripts/browser-check.mjs)

## Validação da distribuição

- O build verificou **6.279.202 bytes** de artefatos do catálogo. Foram executados **111 testes Node**, **seis testes Python de fundação**, `npm audit` e o roteiro Chromium 156. A paridade da bancada FP32/INT8 mantém o maior erro observado de `5,96 × 10⁻⁸` nos logits de referência. O perfil Leve produziu 18 tokens na amostra, com 225 e 239 tokens/s em duas execuções e 12,4 e 29,5 ms de prefill. O tempo depende de prompt, JIT e carga do executor. O processo Node da regressão registrou RSS de 153.755.648 bytes ao final, incluindo o runtime.
- A suíte Chromium preserva a migração 1.0, backups, redes, memória dedutiva, cálculo, visão PNG, atividades de mundo, síntese e consolidação anteriores. Passou em oito larguras de 320 a 1.920 px, com geração, vínculo, cancelamento e ajuste do Leve/Micro offline no recorte correspondente. A sessão verifica zero requisições externas e erros de console. Dispositivos físicos, outros navegadores, acesso assistivo e GPU física estão fora da amostra. [Roteiro de navegador](../scripts/browser-check.mjs)
- A aplicação 2.2 mantém o mesmo banco `ayni-local` e o envelope de backup. O novo campo de ajuste possui esquema e validação próprios. O Service Worker instala o conjunto de recursos com integridade e os binários maiores do catálogo entram em cache após uso. As versões antigas dos modelos estão no Git. A preservação do grafo, MLP de mundo, CNN, STDP, memória e procedimentos foi verificada pelo conjunto de regressão. [Migração](../src/migration/memoria.js) · [Build](../scripts/build.mjs)
- A investigação do deploy separado `training` confirmou a falha no commit 2.1 e encontrou HTTP 403 ao consultar os eventos do build no escopo da equipe. O check por si só não mostra a causa. O deploy principal usa a configuração do site estático `ayni`. [Auditoria de implantação](auditoria-ascension.md#implantação)

## Reprodução dos benchmarks

```sh
base21=$(mktemp -d)
base20=$(mktemp -d)
git archive 554055d36a5cac66883df7a614753393bfa32b83 | tar -x -C "$base21"
git archive 940c2c945eb9cba0952b0f416c1a1408d17bec9e | tar -x -C "$base20"
PYTHONPATH=training python benchmarks/contexto-reservado.py --saida training/runs/ascension/reserva
PYTHONPATH=training python benchmarks/contexto-confirmacao.py --saida training/runs/ascension/confirmacao
node scripts/benchmark-ascension.mjs training/runs/ascension/confirmacao/teste.jsonl "$base21" "$base20"
```

O próximo ciclo amplia contextos autorais variados e tarefas de cópia condicionada antes de avançar para Core e Advanced. O conjunto de avaliação precisa de múltiplas formas de negação, correções, referências e julgamento humano independente. Mundo com regras novas, autonomia adaptativa, treino de camadas internas no navegador, PDF, visão ampliada, áudio, fala e fusão permanecem no plano de continuidade. [Matriz](matriz-ascension.md)
