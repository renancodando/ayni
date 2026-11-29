# Ayni · 0.7.0

Laboratório de aprendizado local da RNCWEB. HTML, CSS e JavaScript nativos; sem API, login ou servidor. IndexedDB guarda o cérebro por origem e navegador. Exporte o JSON para transferir ou preservar o estado. Não abra duas abas para editar simultaneamente.

## Executar

Na Vercel importe este repositório como projeto Other, sem build. Localmente use `python -m http.server 8000` e abra `http://localhost:8000`.

## Ensinar

Abra Ensinar. Cadastre `somar` com exemplos (1,1,2), (2,1,3) e (1,3,4). Na conversa pergunte `calcule somar de 35 e 28`. Confirme ou corrija a hipótese. Para multiplicação, use (1,1,1), (2,1,2), (1,3,3), (2,3,6). A operação pode ter qualquer nome válido.

O motor ajusta uma unidade linear sobre atributos [1,a,b] ou [1,a,b,a*b], usando mínimos quadrados e exigindo posto completo e compatibilidade com os exemplos. Os pesos são reais; a generalização é limitada a essas famílias, e exemplos insuficientes podem levar a hipóteses erradas. O programa não aprende algoritmos arbitrários nem interpreta linguagem livre. Memórias textuais usam correspondência normalizada, não inferência semântica. O motor principal não é uma SNN e não há consciência. Testes são avaliados pelo usuário. Não há aprendizado com a aba fechada.

## Arquitetura

- `src/cerebro.js`: aprendizado e consulta
- `src/memoria.js`: IndexedDB
- `src/app.js`: interface e feedback
- `src/estilo.css` e `src/interface.css` definem a identidade visual, a página inicial e o estúdio.
- `src/morfologia.js`, `src/volume-neural.js` e `src/visual-neural.js` implementam a geometria procedural, a iluminação e o visor 3D.
- `src/observatorio.js`, `src/mapa-neural.js` e `src/graficos.js` apresentam os dados e gráficos do motor.

Assinatura discreta por códigos de caracteres, sem rastreamento ou execução oculta.

## Laboratório neural (0.4.0)

Selecione uma operação já ensinada, escolha MLP ou LIF e clique em Treinar. A MLP tem camadas 2–8–6–1 e retropropagação; a rede LIF tem quatro canais de entrada codificados por taxa, doze unidades de impulsos e uma saída linear treinável. Os pesos de entrada LIF permanecem fixos. Cada estímulo simula 32 passos discretos; não equivale a milissegundos biológicos. O modelo experimental é separado da resposta principal e pode errar fora da amostra; a entrada LIF satura fora da escala treinada. A perda normalizada é de treino, não de validação. A visualização morfológica projeta coordenadas 3D em SVG com rotação e inclinação; ramificações ilustrativas, não reconstrução anatômica. Os pesos, ativações e raster são reais. Ao mudar exemplos, a rede experimental é recriada quando solicitada. O mesmo IndexedDB e o formato de memória v1 são preservados; exporte uma cópia antes de atualizar. O laboratório salva durante o treinamento a cada dez épocas e ao pausar.

## Autoria

RNCWEB — Renan Pereira Fabres · © 2026 · versão 0.4.0 · identificador rncweb.ayni. Consulte metadata.json. Sem telemetria.

## Revisão visual 0.4.0

Quatro estações inspiradas nas referências: morfologia com câmera, fluxo sináptico, arquitetura multicamadas e painel científico. A MLP permite adicionar/remover camadas ou criar a configuração de seis camadas ocultas; alterar a arquitetura reinicia somente o modelo experimental após confirmação. O acerto de treino usa tolerância absoluta de 5% da escala de saída. A geometria e o deslocamento dos sinais são representações visuais, não medições anatômicas ou de tempo biológico. A SNN preserva a leitura treinável e a camada de impulsos fixa. Tela cheia depende do navegador.

## Inspetor individual 0.4.0

Toque em uma unidade ou sinapse para abrir uma janela com entradas, saídas, pesos, vieses, contribuições, exemplos ordenados por magnitude da ativação e ablação não destrutiva. O treinamento pausa ao abrir o inspetor. As diferenças de pesos comparam apenas a última época disponível na sessão, não um histórico persistente. A inspeção é do modelo experimental selecionado, não do motor de conversa. Não existe memória textual exclusiva de um neurônio.

## Plasticidade estrutural 0.4.0

Na MLP, a cada 12 épocas com plasticidade automática ativa (ou pelo botão Avaliar evolução), o motor avalia uma mutação: poda sináptica, poda neuronal, reativação de sinapse ou crescimento de unidade oculta. Compara o candidato com uma cópia-controle treinada pelo mesmo número de épocas (duas). Poda aceita pequena tolerância de erro; crescimento exige melhora. A avaliação usa exemplos conhecidos, não validação independente. As máscaras mantêm sinapses inativas zeradas e impedem sua atualização; a arquitetura visual e o inspetor mostram apenas conexões ativas. A rede tem até 7 camadas ocultas, 16 unidades por camada, e mínimo de 2 por camada. A estrutura, máscaras, pesos e últimas 60 avaliações persistem no IndexedDB. Ao incluir exemplos novos, a MLP tenta preservar a função anterior reescalando entradas e saída; se os parâmetros ultrapassarem os limites de segurança, a preservação não é possível e uma nova rede pode ser necessária. O modelo LIF e o motor matemático principal permanecem separados. Não há execução em segundo plano com a página fechada.

## Núcleo cognitivo 0.5.0

Ensine por chat: `aprenda: cachorros são animais`, `aprenda: animais são seres vivos`, `aprenda: Thor é um cachorro`. Pergunte `Thor é um ser vivo?`. Relações positivas são transitivas; negativas são herdadas apenas para a categoria negada. Ausência de prova não implica falsidade. Conflitos explícitos são mostrados para revisão. Use nomes singulares quando a normalização de plurais não reconhecer o termo.

Composição: `multiplicar(somar(2; 3); 4)` utiliza somente operações ensinadas. Separe argumentos com ponto e vírgula. A autocrítica mostra provas, etapas, divergência de modelos e extrapolação, sem inventar probabilidades de acerto. Não interpreta qualquer frase ou problema de linguagem livre.

Curiosidade: perguntas sem resposta, operações insuficientes, categorias não classificadas e conflitos. Memória semântica (fatos e relações), procedimental (operações), episódica (até 100 consultas e histórico) e operacional (último raciocínio). Persistência IndexedDB, exportação JSON e migração de backups anteriores. Grafo visual limitado a 24 conceitos e 60 relações; lista completa. A MLP e a SNN permanecem experimentais e independentes do núcleo simbólico.

Interface responsiva: navegação compacta, áreas de ensino, cognição, memória e laboratório; seletor de unidade neural independente do toque na bolinha. Sem dependências ou APIs externas.

## Estabilização 0.5.1

Ensino por chat agora exige o prefixo `aprenda:`. O motor seleciona hipóteses pelos exemplos (inclui duas formas de quociente); não usa o nome da operação para escolher a fórmula. A rede neural pode responder quando não há hipótese simbólica, dentro do domínio treinado e após atingir erro relativo máximo de 5% nos exemplos reservados (mínimo de dois); previsões aproximadas são sinalizadas. Quando existe hipótese simbólica válida, ela tem prioridade, e os resultados neurais elegíveis aparecem na auditoria. O MLP não tem garantia de extrapolação; a SNN satura fora da escala, e previsões fora do domínio são rejeitadas no roteador. Novos exemplos preservam parâmetros e épocas da SNN, mas mudanças na escala exigem novo treinamento. A plasticidade exige exemplos de validação que não integram o treino; a validação reutilizada para seleção não é teste final independente. O treinamento usa Web Worker em navegadores compatíveis; o fallback trabalha na thread principal com agendamento. A renderização durante treino é limitada a cerca de cinco atualizações por segundo. Novas operações limitadas a 100; backups legados de até 1000 são aceitos para migração. Nenhuma API externa.

## Estabilização 0.5.2

- MLP: pode selecionar uma ativação linear em toda a rede se os exemplos de treino e validação forem compatíveis com uma função afim. Os coeficientes são ajustados a partir dos exemplos e distribuídos por caminhos reais de pesos, preservando máscaras e dimensões. A previsão fora do domínio continua experimental; o roteador mantém suas restrições. Isso não torna qualquer tarefa extrapolável.
- SNN: magnitudes superiores à escala recebem normalização dinâmica e um ganho de saída, sem recorte rígido. A resolução temporal continua limitada a 32 passos e não garante generalização não linear. A escala de entrada das redes anteriores é preservada ao ensinar novos exemplos.
- Treino protegido: tenta taxas menores e mantém a última rede se o erro do treino ou da validação aumentar além das tolerâncias (2% e 3%, com margem absoluta). Os dados antigos continuam no conjunto de treino; não há garantia de ausência de esquecimento por exemplo individual.
- Avaliação: três conjuntos mutuamente exclusivos. Reserve no mínimo dois pares para validação e dois para teste final, em Ensinar. O botão Executar teste final mede a rede selecionada sem atualizar seus parâmetros nem escolher mutações. Não reutilize resultados do teste para ajuste de modelos se quiser uma medida independente.
- Memória: transações IndexedDB com revisão para detectar gravações de abas desatualizadas. Até cinco cópias anteriores, em checkpoints de gravação espaçados por 60 segundos e antes de importação, restauração ou reinicialização; recuperação automática busca a cópia válida mais recente. Cópias ficam na mesma origem e não substituem exportações externas. Falhas de quota são sinalizadas. O histórico não é uma sincronização remota.
- Interface: menos animações durante treino, limite de brilho em redes densas, ajustes de controles e layout móvel. Não há garantia de desempenho em dispositivos específicos sem medição real.

## Arquitetura modular 0.6.0

A aba Cérebro global mostra redes armazenadas, sinapses, conexões de transferência e o fluxo da última consulta. O coordenador permanece neurossimbólico: linguagem, memória, raciocínio e planejamento de expressões não são redes neurais independentes. As pontes são unidades de leitura treináveis que recebem saídas reais de até quatro redes de outras operações. Em Aprender / reajustar pontes, escolha uma operação de destino com pelo menos quatro exemplos de treino e dois de validação dentro do domínio. As fontes também devem estar treinadas, validadas e cobrir o domínio. Coeficientes ajustados no treino são aceitos somente se melhorarem a média de referência na validação e atingirem erro relativo máximo de 5%. Uma alteração na rede fonte ou nos exemplos de destino invalida a ponte até novo ajuste. O teste final não participa da seleção. Não há aprendizado em segundo plano. A transferência não é universal nem equivale a uma rede recorrente.

A memória temporal conserva o último resultado numérico, reutilizável em `somar(último resultado; 5)` ou consultável com `último resultado?`. O fluxo cognitivo registra etapas e sinais calculados; não representa pensamentos ou atividade biológica. Na MLP, a evolução avalia inserção e fusão de camadas além de mutações anteriores. Na SNN, pode criar ou podar unidades/sinapses e testar ajustes de pesos de entrada LIF; o readout é treinado por gradiente. Não é STDP nem plasticidade biológica. Ambas exigem validação separada para aceitar mutações. IDs individuais são estáveis durante evolução, não durante reinício manual; até oito checkpoints por unidade ativa, e até cem IDs retirados por rede. Backups anteriores são migrados. O limite de 256 unidades participantes por ponte é um orçamento computacional, não um número inicial de neurônios; o inventário global conta redes reais armazenadas e pode ultrapassar esse valor. A visualização mostra até 24 redes e 12 pontes. O aprendizado de pontes é uma ação explícita, com busca limitada; treinamento das redes continua em Worker. O desempenho em navegador real permanece por validar.

## Correção do laboratório 0.6.1

Corrigido o conflito de escopo que interrompia a renderização das redes. Os nove gráficos ficam disponíveis nos quatro modos, com rastros de impulsos e potencial de membrana exclusivos da SNN. A demonstração isolada de soma executa doze épocas reais e não grava conhecimentos ou pesos na memória principal. Escolha uma operação ensinada para trabalhar com suas redes persistentes. Os gráficos de previsão e erro por amostra usam as saídas calculadas pelo modelo. A regressão cobre os controles, o inspetor, os quatro modos e os dois tipos de rede com DOM simulado; validação visual em navegador real ainda necessária.

## Inteligência conversacional 0.7.0

A conversa em português combina regras linguísticas, recuperação de memória e um classificador local de quatro intenções sociais (saudação, agradecimento, despedida e bem-estar). O classificador softmax de 128 características é treinado no navegador, a partir de 21 frases iniciais escritas para o projeto e até cem exemplos confirmados pelo usuário. As pontuações e a perda de treinamento são reais, não são probabilidades calibradas nem métricas de compreensão geral. O vocabulário observado registra frequências, não fatos nem significados automáticos.

Pergunte «Você sabe o que é uma estrela?», explique o conceito e confirme com «Sim» ou com o botão. Em seguida, ensine «O Sol é uma estrela», confirme, pergunte «O que é o Sol?» e «Ele é uma estrela?». O sistema recupera definições associadas somente quando uma relação no grafo permite a ligação; não inventa fatos. «O que mais?» e «Me fale mais sobre isso» usam o assunto ativo. «Na verdade, astro é ...» propõe uma revisão de uma definição já ensinada. Propostas não confirmadas são descartadas na restauração e não se transformam automaticamente em ensinamentos. «Prefiro respostas curtas» permite confirmar uma preferência; não equivale a personalidade autônoma.

O diálogo aceita expressões como «2 + 3 = 5» mediante confirmação e «Quanto é 2 + 3?» usando exclusivamente os mecanismos aprendidos de operações. O painel Contexto e aprendizado linguístico exibe assunto, vocabulário, quantidade de amostras, erro de treino e pontuações da última classificação; também permite ensinar novas frases sociais. Memórias e exemplos de intenção persistem no IndexedDB, o classificador é reconstruído localmente. Não usa LLM, API externa ou modelo pré-treinado. Geração textual é composta por regras, explicações confirmadas e relações do grafo; não é conversação irrestrita. Testes computacionais e DOM simulado não substituem validação em navegadores reais.

## Página inicial e estúdio neural

Na página inicial, **Testar sinal** executa a frase de exemplo «Oi Ayni!» no classificador local. A prévia do laboratório usa uma rede isolada de soma. Os dois experimentos deixam os ensinamentos do navegador intactos.

Em **Conversar**, gire o córtex com o mouse, toque ou setas do teclado. Use Home ou o botão de ajuste para restaurar a vista. Você pode selecionar uma unidade pela cena ou pelo campo de inspeção, acompanhar o contexto e abrir cada etapa do caminho da resposta. A forma do córtex e suas dobras são esquemáticas. Pesos, vieses, ativações, pontuações e o erro de treino vêm do motor. Os pulsos do visor evidenciam as contribuições da passagem exibida, na escala de tempo da interface.

O laboratório oferece a mesma câmera para visualizar a operação selecionada, com os impulsos do LIF e os pesos ativos da MLP ou LIF. As vistas de arquitetura, fluxo e ciência, os ensaios e o inspetor individual continuam acessíveis pela navegação. A versão visual conserva o IndexedDB e os arquivos de exportação do cérebro.

A superfície usa WebGL com alternativa em Canvas 2D. O desenho adapta a densidade e pausa fora da área visível. Os três visores têm controle para pausar e retomar a rotação automática. A preferência de movimento reduzido desliga a rotação automática e mantém a inspeção e a rotação manual.

As fontes Manrope e Space Grotesk são servidas localmente. As licenças estão em [src/fontes](src/fontes).

## 0.8.0 — Memória avançada e diálogo

A aba Conversar agora é dedicada ao diálogo; o córtex linguístico, gráficos, contexto e treinamento de intenções ficam na nova área Linguagem. A arquitetura visual existente foi mantida nas demais áreas. O estado do chat corresponde à resposta real do sistema.

O arquivo de experiências guarda até 500 registros, com assunto, data, pergunta e resposta. Até 200 assuntos são consolidados por frequência e data. A busca é lexical e por assunto confirmado, não por embeddings. A recuperação de uma conversa é explicitamente histórica e não comprova fatos. Revisões de definições realizadas pelo chat guardam até 100 versões anteriores; a restauração mantém os registros válidos e descarta propostas pendentes. Sinônimos ensinados mediante confirmação apontam para o conceito existente, sem copiar uma definição que possa ficar desatualizada. O classificador social reavalia exemplos anteriores antes de aceitar novos exemplos; a proteção é medida no conjunto de treinamento, não garante generalização nem cobre todo tipo de memória. Hipóteses solicitadas pelo usuário são submetidas ao grafo e, quando sem prova, exigem confirmação. A curiosidade por revisão pode ser solicitada no diálogo e não funciona em segundo plano.

Exemplos: «Astro luminoso é sinônimo de estrela», «O que é astro luminoso?», «O que conversamos sobre estrela?», «Quais assuntos já conversamos?», «O que mudou sobre estrela?», «Vamos revisar». Não há LLM, consciência, compreensão irrestrita, personalidade autônoma nem execução contínua em segundo plano. O teste visual em navegador real continua pendente.

## 0.9.0 — Núcleo de investigação

A estação Investigação reúne objetivos, perguntas priorizadas, propriedades, causalidade, feedback e memória associativa. O núcleo calcula lacunas a partir do grafo, dos exemplos disponíveis, do assunto escolhido e das divergências indicadas pelo usuário. A investigação ocorre durante interações, não em segundo plano.

Use «Vamos estudar astronomia», confirme, depois «Me faça uma pergunta». Ensine «Sol possui luz própria» ou «Calor causa evaporação» e confirme cada afirmação. Compare conceitos com «Compare Sol e Sirius». A indução considera membros diretamente classificados e pelo menos dois exemplos positivos sem contraexemplo registrado; não prova generalizações. Uma cadeia causal indireta é uma hipótese, não uma causa comprovada. «Se X fosse estrela, X seria astro?» simula uma premissa temporária sem alterar a memória. «Corrigir: calor não causa evaporação» permite revisar uma afirmação após confirmação. «Faça uma autoavaliação» consulta até 400 exemplos de teste final já reservados, sem treinar com eles. «Você errou» registra divergência e prioriza revisão, não modifica automaticamente fatos. «O que aprendeu hoje?» consulta os episódios de ensino registrados no dispositivo.

A propagação associativa executa seis iterações sobre relações e transições de assuntos observadas, com conservação de massa. É uma difusão recorrente sobre grafo, não uma RNN treinada por retropropagação. Até 600 afirmações, 200 transições, 100 revisões e 100 avaliações são mantidas localmente. O planejamento é heurístico e limitado, não autonomia irrestrita. Não há personalidade autônoma, consciência nem geração aberta de linguagem. As capacidades anteriores foram preservadas; a conversa permanece sem instrumentos técnicos. Testes de lógica são executados em ambiente JavaScript isolado; a validação visual e de integração em navegador real permanece pendente.

## 1.0.0 — Motor de linguagem neural experimental

Ayni mantém todas as capacidades da 0.9.0 e acrescenta uma GRU encoder-decoder escrita em JavaScript, com embeddings de 12 dimensões, 20 unidades recorrentes, atenção multiplicativa sobre estados do codificador, vocabulário limitado a 192 tokens e 9.516 parâmetros alocados. O modelo começa com pesos aleatórios, não utiliza LLM pré-treinado nem API. O treinamento por BPTT diferencia a atenção, os portões recorrentes, as representações e a saída softmax; Adam e recorte de gradiente são aplicados localmente. O teste de diferenças finitas verifica gradientes e o teste de geração verifica respostas distintas após treino. O motor é experimental: memorizar pares não demonstra fluência geral.

Na aba Motor neural, adicione pares de até 30 tokens de entrada e saída, reserve exemplos distintos de validação, treine até 60 épocas por sessão em Web Worker e inspecione as saídas token por token. O currículo social opcional contém exemplos escritos manualmente, não pesos pré-treinados. O candidato é rejeitado se a perda agregada, retenção de exemplos ou avaliação reservada piorarem além dos limites definidos. É possível interromper o treino e preservar o modelo anterior. A persistência usa o IndexedDB já existente e descarta propostas não confirmadas na restauração.

No chat, «Quando eu disser "..." responda "..."» ensina um exemplo após confirmação. «Responda assim: ...» propõe corrigir a última resposta. «Gerar resposta: ...» executa o gerador, explicitamente marcado como experimental. A geração automática é opcional, restrita a consultas desconhecidas semelhantes a exemplos, com validação reservada, perda e cobertura lexical suficientes. Respostas ensinadas exatamente podem ser recuperadas como memória, sem fingir que foram geradas. Nenhuma saída neural é automaticamente um fato ou exemplo de treino. A memória de trabalho permite consultar mensagens anteriores; o núcleo existente continua responsável por conhecimento e raciocínio. A personalidade é adaptada por preferências e exemplos confirmados, não é autônoma.

Validação: testes computacionais em ambiente JavaScript isolado, incluindo diferenças finitas, redução da perda, geração após treino, restauração, isolamento dos exemplos e personalização. Não foi executado um navegador real; o Web Worker foi integrado e verificado sintaticamente, mas ainda precisa de teste de ponta a ponta. Não há promessa de paridade com ChatGPT, aprendizado irrestrito, consciência ou geração factual confiável.
