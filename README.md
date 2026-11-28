# Ayni · 0.2.0

Laboratório de aprendizado local da RNCWEB. HTML, CSS e JavaScript nativos; sem API, login ou servidor. IndexedDB guarda o cérebro por origem e navegador. Exporte o JSON para transferir ou preservar o estado. Não abra duas abas para editar simultaneamente.

## Executar

Na Vercel importe este repositório como projeto Other, sem build. Localmente use `python -m http.server 8000` e abra `http://localhost:8000`.

## Ensinar

Abra Ensinar. Cadastre `somar` com exemplos (1,1,2), (2,1,3) e (1,3,4). Na conversa pergunte `calcule somar de 35 e 28`. Confirme ou corrija a hipótese. Para multiplicação, use (1,1,1), (2,1,2), (1,3,3), (2,3,6). A operação pode ter qualquer nome válido.

O motor ajusta uma unidade linear sobre atributos [1,a,b] ou [1,a,b,a*b], usando mínimos quadrados e exigindo posto completo e compatibilidade com os exemplos. Os pesos são reais; a generalização é limitada a essas famílias, e exemplos insuficientes podem levar a hipóteses erradas. O programa não aprende algoritmos arbitrários nem interpreta linguagem livre. Memórias textuais usam correspondência normalizada, não inferência semântica. Não há SNN nem consciência. Testes são avaliados pelo usuário. Não há aprendizado com a aba fechada.

## Arquitetura

- `src/cerebro.js`: aprendizado e consulta
- `src/memoria.js`: IndexedDB
- `src/app.js`: interface e feedback
- `src/estilo.css`: identidade visual e robô CSS

Assinatura discreta por códigos de caracteres, sem rastreamento ou execução oculta.
