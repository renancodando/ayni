# Ayni 2.2.0-alpha.1 · Cognitive Ascension

Plataforma experimental de IA local, desenvolvida por **RNCWEB — Renan Pereira Fabres**. O Ayni combina os Transformers próprios Leve e Micro com memória, raciocínio verificável e aprendizado local. O navegador mantém ensinamentos, experiências, relações, pesos pessoais e configurações no IndexedDB. A inferência própria funciona sem conta nem API. [Aplicação](https://ayni-indol.vercel.app/#conversa)

## Executar

Use Node 22 ou posterior.

```sh
npm ci
npm run build
npm run preview
```

Abra `http://localhost:3000/#conversa`. Use HTTPS ou localhost para verificação de backups, Service Worker e WebGPU. `AYNI_PORT` define outra porta da prévia. O build gera `dist/`. A Vercel usa a mesma saída e aplica os cabeçalhos de `vercel.json`.

## Usar

- **Conversa** prioriza resultados verificados. Experimente «Meu cachorro se chama Thor», «Meu gato se chama Loki» e «Qual é o nome do meu cachorro?». **Evidências e execução** mostra o trecho recuperado e sua origem. Ensinar uma definição para a memória de conhecimentos continua exigindo confirmação.
- **AYNI-LM** seleciona Leve ou Micro. Carregue os pesos pelo painel para preparar o uso offline. Ambos receberam continuação de pré-treino em português contemporâneo. Mensagens desconhecidas podem chegar ao encoder e ao Transformer. O sistema rejeita candidatos desconectados, e a criação narrativa ainda está limitada. O painel legado WebLLM/Qwen exige carregamento explícito e roda isolado do chat.
- **Laboratório** inspeciona e treina as redes existentes. O ensaio STDP compara a atividade da rede de impulsos com sinapses fixas. O painel **AYNI-LM** mostra a atenção e a taxa medidas em uma amostra de geração.
- **Mundo virtual** mantém o Q-learning anterior e adiciona um preditor neural, planos verificados no simulador e uma investigação de três ensaios que pode ser pausada e retomada.
- **Habilidades** sintetiza procedimentos de lista numérica usando divisões distintas de treino, validação e teste. Combine um filtro ou ordenação com uma versão já aprovada de uma habilidade.
- **Consolidação** revisa a memória e avalia candidatos da GRU. Uma autorização independente permite ajustar coeficientes de saída do AYNI-LM com pares confirmados do motor de diálogo. O painel mede validação e retenção, registra a promoção e permite revertê-la.
- **Documentos** indexa texto UTF-8 no Worker da sessão e cita arquivo e linha. **AYNI-Vision** classifica PNGs de círculos, quadrados e triângulos no domínio experimental. Você pode confirmar a observação e salvá-la no cérebro.

Em **Dados locais**, exporte um backup antes de mudar de origem, navegador ou versão. O backup tem integridade SHA-256 e aceita JSON bruto da 1.0 e backups das alphas anteriores. Em **Memória**, as cópias anteriores permitem recuperação. Reiniciar o cérebro elimina também as cópias locais. Gerencie os pesos distribuídos no painel AYNI-LM.

## Verificação

```sh
npm test
npm run test:e2e
npm run benchmark:neural
```

A suíte de navegador usa Chromium via Playwright Core. Informe `AYNI_CHROMIUM=/caminho/do/chromium` quando necessário. A suíte desativa a rede depois de preparar o cache dos modelos próprios. As condições de comparação, a proveniência e os comandos de reprodução estão documentados. [Treinamento](docs/treino-ascension.md) · [Relatório técnico](docs/ascension.md)

As evidências e pendências de cada etapa estão na matriz. [Matriz](docs/matriz-ascension.md) · [Auditoria](docs/auditoria-ascension.md) · [Changelog](CHANGELOG.md) · [Histórico](docs/versoes-ate-1.0.md)
