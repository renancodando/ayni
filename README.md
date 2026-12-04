# Ayni 2.1.0-alpha.1 · Gênese Neural Core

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

- **Conversa** prioriza resultados verificados. Experimente «oi ayni, td bm?», «Resolva 7x − 2 = 0» ou ensine «Thor é um cachorro» e confirme. **Evidências e execução** identifica o que produziu cada resposta.
- **AYNI-LM** seleciona Leve ou Micro. Carregue os pesos pelo painel para preparar o uso offline. A geração orientada atende intenções sociais reconhecidas e certos pedidos criativos, como «Invente um conto sobre uma bicicleta». O modo aberto amplia a experimentação. A qualidade de diálogo e o uso de contexto permanecem limitados. O painel legado WebLLM/Qwen exige carregamento explícito e roda isolado do chat.
- **Laboratório** inspeciona e treina as redes existentes. O ensaio STDP compara a atividade da rede de impulsos com sinapses fixas. O painel **AYNI-LM** mostra a atenção e a taxa medidas em uma amostra de geração.
- **Mundo virtual** mantém o Q-learning anterior e adiciona um preditor neural, planos verificados no simulador e uma investigação de três ensaios que pode ser pausada e retomada.
- **Habilidades** sintetiza procedimentos de lista numérica usando divisões distintas de treino, validação e teste. Combine um filtro ou ordenação com uma versão já aprovada de uma habilidade.
- **Consolidação** revisa a memória e treina candidatos da GRU em segundo plano. Ative a ociosidade e autorize a promoção separadamente. Candidatos aprovados podem substituir os pesos ativos e têm restauração pelo painel.
- **Documentos** indexa texto UTF-8 no Worker da sessão e cita arquivo e linha. **AYNI-Vision** classifica PNGs de círculos, quadrados e triângulos no domínio experimental. Você pode confirmar a observação e salvá-la no cérebro.

Em **Dados locais**, exporte um backup antes de mudar de origem, navegador ou versão. O backup tem integridade SHA-256 e aceita JSON bruto da 1.0 e backups da 2.0 alpha. Em **Memória**, as cópias anteriores permitem recuperação. Reiniciar o cérebro elimina também as cópias locais. Gerencie os pesos distribuídos no painel AYNI-LM.

## Verificação

```sh
npm test
npm run test:e2e
npm run benchmark:neural
```

A suíte de navegador usa Chromium via Playwright Core. Informe `AYNI_CHROMIUM=/caminho/do/chromium` quando necessário. A suíte padrão desativa a rede depois de preparar o cache do aplicativo e dos modelos próprios. A reprodução do treinamento e a comparação com uma cópia da versão anterior estão documentadas. [Model card](docs/ayni-lm-model-card.md) · [Relatório técnico](docs/neural-core.md)

As evidências e pendências de cada etapa estão na matriz. O changelog e a documentação histórica descrevem as funções preservadas. [Matriz](docs/matriz-neural-core.md) · [Auditoria](docs/auditoria-neural-core.md) · [Changelog](CHANGELOG.md) · [Histórico](docs/versoes-ate-1.0.md)
