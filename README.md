# Ayni · 0.3.2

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
- `src/estilo.css`: identidade visual e robô CSS

Assinatura discreta por códigos de caracteres, sem rastreamento ou execução oculta.

## Laboratório neural (0.3.2)

Selecione uma operação já ensinada, escolha MLP ou LIF e clique em Treinar. A MLP tem camadas 2–8–6–1 e retropropagação; a rede LIF tem quatro canais de entrada codificados por taxa, doze unidades de impulsos e uma saída linear treinável. Os pesos de entrada LIF permanecem fixos. Cada estímulo simula 32 passos discretos; não equivale a milissegundos biológicos. O modelo experimental é separado da resposta principal e pode errar fora da amostra; a entrada LIF satura fora da escala treinada. A perda normalizada é de treino, não de validação. A visualização morfológica projeta coordenadas 3D em SVG com rotação e inclinação; ramificações ilustrativas, não reconstrução anatômica. Os pesos, ativações e raster são reais. Ao mudar exemplos, a rede experimental é recriada quando solicitada. O mesmo IndexedDB e o formato de memória v1 são preservados; exporte uma cópia antes de atualizar. O laboratório salva durante o treinamento a cada dez épocas e ao pausar.

## Autoria

RNCWEB — Renan Pereira Fabres · © 2026 · versão 0.3.2 · identificador rncweb.ayni. Consulte metadata.json. Sem telemetria.

## Revisão visual 0.3.2

Quatro estações inspiradas nas referências: morfologia com câmera, fluxo sináptico, arquitetura multicamadas e painel científico. A MLP permite adicionar/remover camadas ou criar a configuração de seis camadas ocultas; alterar a arquitetura reinicia somente o modelo experimental após confirmação. O acerto de treino usa tolerância absoluta de 5% da escala de saída. A geometria e o deslocamento dos sinais são representações visuais, não medições anatômicas ou de tempo biológico. A SNN preserva a leitura treinável e a camada de impulsos fixa. Tela cheia depende do navegador.

## Inspetor individual 0.3.2

Toque em uma unidade ou sinapse para abrir uma janela com entradas, saídas, pesos, vieses, contribuições, exemplos ordenados por magnitude da ativação e ablação não destrutiva. O treinamento pausa ao abrir o inspetor. As diferenças de pesos comparam apenas a última época disponível na sessão, não um histórico persistente. A inspeção é do modelo experimental selecionado, não do motor de conversa. Não existe memória textual exclusiva de um neurônio.
