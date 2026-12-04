# AYNI-LM Leve e Micro · Model card da alpha

RNCWEB — Renan Pereira Fabres. Os dois modelos foram inicializados do zero e treinados em CPU. O catálogo distribui artefatos experimentais em português brasileiro sob a autoria do projeto. A aplicação mantém cálculo, dedução, conhecimentos confirmados e efeitos de memória sob seus próprios verificadores.

## Arquiteturas e artefatos

| Perfil | Camadas | Dimensão / cabeças | FFN | Vocabulário | Contexto | Parâmetros | Estado |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | --- |
| Bancada | 2 | 32 / 4 | 96 | 320 | 64 | 30.880 | Treino controlado nos testes, sem artefato de chat |
| Leve | 3 | 96 / 4 | 384 | 1.536 | 256 | 479.904 | Treinado, avaliado e distribuído |
| Micro | 4 | 256 / 4 | 1.024 | 4.096 | 512 | 4.196.608 | Treinado, avaliado e distribuído |
| Core | 6 | 384 / 6 | 1.536 | 8.192 | 1.024 | 13.767.552 | Configuração verificada, sem pesos treinados |
| Advanced | 8 | 512 / 8 | 2.048 | 8.192 | 2.048 | 29.368.832 | Configuração verificada, sem pesos treinados |

Os totais vêm das dimensões dos tensores e já consideram a matriz compartilhada de entrada e saída. No Leve e no Micro, todos os parâmetros participam da inferência, são treináveis e mudaram de valor no pré-treino e no melhor ajuste conversacional. Zero parâmetros congelados. O contexto é a capacidade do runtime. As janelas usadas no treino foram de 112 tokens no pré-treino Leve, 128 no Micro e até 160 no ajuste de ambos. A geração no navegador executa atenção causal com RoPE, RMSNorm, cache de chaves e valores e feed-forward GELU. [Configurações](../models/arquiteturas.json) · [Transformer](../training/modelo.py)

O formato binário `AYNILM01` armazena matrizes no formato INT8 com uma escala Float32 por linha. As normas e as operações de acumulação usam Float32. O Worker valida comprimento, versão, dimensões e SHA-256 antes de usar os pesos. Os pesos ocupam 498.440 bytes no Leve e 4.256.776 bytes no Micro. No perfil Leve, o encoder semântico tem outros 76.944 parâmetros, em Float32. Os pesos de visão, os motores legados e os experimentos são contabilizados separadamente. [Manifesto Leve](../models/catalogo/leve/manifesto.json) · [Manifesto Micro](../models/catalogo/micro/manifesto.json) · [Formato](../src/language/ayni-lm/formato.js)

## Dados e proveniência

- **Pré-treino** usa 177 documentos de Machado de Assis nas classes de romance, conto, crônica e teatro, a partir de um espelho NLTK fixado por revisão e SHA-256. A fonte identifica os textos como domínio público. O pipeline valida o zip, decodifica a origem em CP1252, normaliza para NFC, segmenta e descarta 273 trechos duplicados exatos e 52 aproximados em cada perfil. A detecção aproximada usa MinHash e confirmação por Jaccard. [Manifesto de fonte](../training/fontes.json) · [Corpus](../training/corpus.py)
- **Separação literária** reserva dois documentos para validação (`romance/marm09.txt` e `contos/macn004.txt`), um para retenção (`contos/macn005.txt`) e um para teste final (`romance/marm10.txt`). A preparação do vocabulário usa apenas o treinamento. Leve teve 3.728.605 posições no conjunto de treino e Micro teve 3.056.363, com vocabulários distintos. São posições disponíveis, inclusive ocorrências repetidas de um token. [Relatório Leve](benchmarks/ayni-lm-leve.json) · [Relatório Micro](benchmarks/ayni-lm-micro.json)
- **Diálogos** são redações originais e composições de um gerador determinístico do Ayni, com 1.146 diálogos de treino, 59 de validação e 72 de teste. A reserva usa formulações, pessoas e objetos separados. As respostas de teste ficam fora do ajuste. As famílias compartilham estruturas, com maior cobertura de saudações, estilo cotidiano, negação e recuperação de contexto que de raciocínio aberto. O turno da assistência recebe a máscara de perda. [Gerador](../training/dialogos.py) · [Hashes e composição](benchmarks/corpus-dialogos.json)
- **Semântica** usa outro conjunto de 132 frases de treino, 36 de validação e 36 reservadas para teste, com 18 classes de intenção ou domínio. O encoder aprende por classificação e contraste supervisionado de representações. O teste compara com centróides lexicais de trigramas. [Código](../training/semantica.py) · [Relatório](benchmarks/ayni-semantic.json)
- **Visão** usa imagens sintéticas de círculos, quadrados e triângulos. A CNN tem 2.255 parâmetros próprios, alterados em treino. As três partições contêm 1.800, 300 e 540 imagens. A reserva muda intervalos de escala, ângulo e contraste. A acurácia foi 478/540 e a perda 0,369 nats. [Gerador e treino](../training/visao.py) · [Manifesto](../models/visao/manifesto.json)

Nenhum dos artefatos publicados usa conversas privadas ou saídas de modelos pré-treinados de terceiros. Quem quiser aproveitar dados próprios pode exportar pares confirmados da GRU mediante confirmação explícita e fornecer o arquivo local a `training/dialogos.py --pares-legados`. Os pares são separados por finalidade e marcados por origem, com rejeição de perguntas cruzadas entre conjuntos. Para compartilhar um novo modelo ou relatório gerado com pares locais, a autorização e os direitos sobre os dados precisam cobrir a publicação.

## Medições

| Medida | Leve | Micro |
| --- | ---: | ---: |
| Posições de pré-treino processadas | 3.494.400 | 2.048.000 |
| Passos de pré-treino | 2.600 | 2.000 |
| Passos do checkpoint conversacional publicado | 650 | 540 |
| Posições-alvo de diálogo no checkpoint | 144.291 | 62.745 |
| Posições de replay no checkpoint | 873.600 | 483.840 |
| Perda de validação literária inicial → pré-treino | 7,350 → 3,947 | 8,360 → 4,438 |
| Perda em diálogo reservado pré-treino → INT8 | 5,311 → 1,409 | 5,953 → 1,635 |
| Perplexidade em diálogo reservado pré-treino → INT8 | 202,55 → 4,09 | 385,08 → 5,13 |
| Perda literária de retenção pré-treino → INT8 | 3,902 → 3,994 | 4,373 → 4,429 |
| Perda literária do teste final pré-treino → INT8 | 3,943 → 4,033 | 4,499 → 4,535 |
| Pré-treino decorrido / RSS de pico | 103,3 s / 455.364 KiB | 458,6 s / 635.436 KiB |
| Ajuste decorrido até o checkpoint / RSS de pico | 83,8 s / 440.884 KiB | 138,2 s / 662.060 KiB |

Medição de dezembro de 2026 em Linux x64 com AMD EPYC 9V45, duas threads e PyTorch `2.9.1+cpu`. A perda é a entropia cruzada média dos tokens-alvo em nats. A perplexidade é `exp(perda)`. Os dois vocabulários segmentam as mesmas frases de modo diferente. Compare o efeito do treino dentro de cada perfil. O Leve sem replay atingiu perda 8,298 na reserva de retenção. O relatório registra tempos, sementes, curvas, casos gerados e configurações por execução. [Leve](benchmarks/ayni-lm-leve.json) · [Micro](benchmarks/ayni-lm-micro.json)

O teste guloso exige recuperar o objeto certo e ignorar o distrator em três grupos contextuais. Leve e Micro acertaram **0/36** nesse critério. Na categoria de abstinência por informação ausente, Leve obteve 12/12 e Micro 10/12. A saída diferiu literalmente do treino em 4/72 e 7/72 casos, respectivamente, sob essa decodificação. Esses resultados indicam pouca diversidade e uso de contexto fraco. O encoder acertou 20/36 no teste, frente a 21/36 do classificador de trigramas. Os sinais do encoder estão disponíveis para inspeção de candidatos. O roteamento de fatos e permissões usa validação própria. As avaliações de naturalidade humana, compreensão informal ampla, raciocínio aprendido e calibração permanecem pendentes. [Leve](benchmarks/ayni-lm-leve.json) · [Micro](benchmarks/ayni-lm-micro.json) · [Semântica](benchmarks/ayni-semantic.json)

## Reprodução em CPU

Execute na raiz com Python 3.11 ou posterior. Os comandos gravam checkpoints e corpus em `training/runs`, ignorada pelo Git. O corpus é baixado explicitamente pelo primeiro passo de preparação ou fornecido por `--arquivo`. As versões das dependências estão fixadas. A residência de memória e os tempos variam por máquina. A distribuição pode usar os binários versionados sem instalar Python.

```sh
python -m venv .venv
. .venv/bin/activate
python -m pip install 'torch==2.9.1+cpu' --index-url https://download.pytorch.org/whl/cpu
python -m pip install 'numpy==2.2.6' 'tokenizers==0.22.1'

run=training/runs/neural-core
python training/corpus.py --perfil leve --saida "$run/leve"
python training/corpus.py --perfil micro --saida "$run/micro"
python training/dialogos.py --saida "$run/dialogos"

python training/treinar.py --perfil leve --device cpu --corpus "$run/leve" --saida "$run/leve-pre" \
  --passos 2600 --lote 12 --sequencia 112 --taxa .0015 --warmup 80 --avaliar-a-cada 200
python training/treinar.py --perfil leve --device cpu --corpus "$run/leve" --dialogos "$run/dialogos" \
  --iniciar "$run/leve-pre/melhor.pt" --saida "$run/leve-replay" --passos 650 --lote 12 --sequencia 160 \
  --taxa .00065 --warmup 30 --avaliar-a-cada 50 --replay .40
python training/treinar.py --perfil leve --device cpu --corpus "$run/leve" --dialogos "$run/dialogos" \
  --iniciar "$run/leve-pre/melhor.pt" --saida "$run/leve-sem-replay" --passos 650 --lote 12 --sequencia 160 \
  --taxa .00065 --warmup 30 --avaliar-a-cada 50
python training/treinar.py --perfil micro --device cpu --corpus "$run/micro" --saida "$run/micro-pre" \
  --passos 2000 --lote 8 --sequencia 128 --taxa .0012 --warmup 100 --avaliar-a-cada 200
python training/treinar.py --perfil micro --device cpu --corpus "$run/micro" --dialogos "$run/dialogos" \
  --iniciar "$run/micro-pre/melhor.pt" --saida "$run/micro-replay" --passos 600 --lote 8 --sequencia 160 \
  --taxa .0004 --warmup 40 --avaliar-a-cada 60 --replay .45

python training/semantica.py --corpus "$run/leve" --dialogos "$run/dialogos" --saida "$run/semantica"
python training/avaliar_exportar.py --perfil leve --corpus "$run/leve" --dialogos "$run/dialogos" \
  --base "$run/leve-pre/melhor.pt" --checkpoint "$run/leve-replay/melhor.pt" \
  --comparar "$run/leve-sem-replay/melhor.pt" --semantica "$run/semantica" \
  --saida "$run/artefatos/leve" --relatorio "$run/avaliacao-leve.json" --geracao
python training/avaliar_exportar.py --perfil micro --corpus "$run/micro" --dialogos "$run/dialogos" \
  --base "$run/micro-pre/melhor.pt" --checkpoint "$run/micro-replay/melhor.pt" \
  --saida "$run/artefatos/micro" --relatorio "$run/avaliacao-micro.json" --geracao
python training/plasticidade.py --corpus "$run/leve" --dialogos "$run/dialogos" \
  --checkpoint "$run/leve-replay/melhor.pt" --saida "$run/plasticidade.json"
python training/visao.py --saida "$run/visao" --fixture "$run/visao-ref.json"
PYTHONPATH=training python -m unittest discover -s training/tests -v
```

Use `--retomar /caminho/ultimo.pt` com a mesma configuração para continuar a partir de pesos, AdamW, estado aleatório, dados e posição de treinamento. `--iniciar` cria uma nova fase e reinicia o otimizador. Use checkpoints locais de origem confiável. A cópia avaliada permanece separada de `models/catalogo`. A exportação grava o modelo congelado da distribuição com precisões e hashes verificáveis.

## Licenças e referências

- A autoria dos artefatos próprios é RNCWEB. O repositório indica `UNLICENSED`. O domínio público dos textos de Machado pertence à fonte literária. As dependências de treino são PyTorch (BSD-3-Clause), NumPy (BSD-3-Clause) e Hugging Face Tokenizers (Apache-2.0) como biblioteca de BPE. A execução própria usa módulos JavaScript locais. [Dependências Python](../training/requirements.txt)
- Segmentação por BPE, Transformer, RoPE e RMSNorm. [Sennrich et al.](https://aclanthology.org/P16-1162/) · [Vaswani et al.](https://arxiv.org/abs/1706.03762) · [Su et al.](https://arxiv.org/abs/2104.09864) · [Zhang e Sennrich](https://arxiv.org/abs/1910.07467)
- AdamW, atenção otimizada pela biblioteca, Net2Wider e contraste supervisionado. [Loshchilov e Hutter](https://arxiv.org/abs/1711.05101) · [Dao et al.](https://arxiv.org/abs/2205.14135) · [Chen et al.](https://arxiv.org/abs/1511.05641) · [Khosla et al.](https://arxiv.org/abs/2004.11362)
