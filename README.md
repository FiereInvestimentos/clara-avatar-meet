# Clara avatar para o Meet

Página que alterna os vídeos do avatar da Clara, usada como câmera do bot da Recall.ai (`output_media` camera, kind `webpage`, 1280x720).

URL: https://fiereinvestimentos.github.io/clara-avatar-meet/

## Parâmetros

- `?roupa=marfim|polo|blazer|auto` — figurino (padrão `marfim`; `auto` faz rodízio diário marfim, polo, blazer pela data em America/Sao_Paulo).
- `?cena=<cena>` — toca a cena uma vez logo ao abrir (sem esperar o sorteio) e volta ao ciclo normal. Valores: `sorriso`, `escuta`, `parada`, `cabelo`, `anotacoes`, `cafe`, `tela`, `postura`, `nome`, `despedida`. Sem `cena` (ou valor inválido) a página começa com `sorriso`. Exemplo: `?roupa=polo&cena=cafe`. O pôster `base.jpg` da mesma roupa aparece desde o primeiro paint, então a recarga não pisca preto.
- `#cena=<nome>` (mudança de hash) ou `window.clara.cena('<nome>')` — pede uma cena com a página aberta.
- `?ouvir=1` — liga a escuta da transcrição ao vivo (veja abaixo). Desligada por padrão.
- `?debug=1` — registra as trocas no console e expõe `window.clara.ouvir("tchau pessoal")` para simular uma fala (retorna se disparou e o motivo; histórico em `clara.estado.falas`). Com `&aberta=200` finge que a página abriu há 200 s, para testar a carência de 3 min.

## Ciclo

Começa com `sorriso` (ou com a cena pedida), depois alterna `escuta` e `parada`; a cada 20–60 s sorteia uma ação entre `cabelo`, `anotacoes`, `cafe`, `tela` e `postura`, sem repetir a anterior. Dois `<video>` empilhados: o próximo clipe é pré-carregado no primeiro quadro e só fica visível depois que começa a tocar. `base.jpg` serve de pôster. Clipes que falham são pulados; se nada carregar, a cena atual se repete.

## Despedida pela transcrição (desligada por padrão)

Sem `?ouvir=1` a página não abre conexão nenhuma; use `?cena=despedida` para o aceno. A transcrição ao vivo da Recall em português chega de 3 a 10 minutos atrasada, por isso a escuta fica desligada. Com `?ouvir=1`, dentro do bot da Recall a página conecta em `wss://meeting-data.bot.recall.ai/api/v1/transcript` (exige transcrição em tempo real configurada no bot). Fora do bot a conexão falha em silêncio e é tentada de novo a cada 10 s, sem afetar o ciclo. Cada mensagem (`transcript.words[].text`, no formato `data` da Recall; parciais também) passa por `fala.js`, que normaliza acentos e caixa. Quando a fala indica encerramento, `despedida` toca uma vez logo depois da cena atual e o ciclo continua.

- A qualquer momento: `tchau`, `até mais`, `vamos encerrar`.
- Só depois de 3 min de página aberta: `até logo`, `até a próxima`, `obrigado/obrigada a todos`, `valeu pessoal`, `bom final/fim de semana`, `podemos encerrar`, `encerramos por aqui`, `é isso pessoal`, `falou pessoal`; e, no fim de uma fala final (não parcial), `boa noite`, `bom dia`, `boa tarde` ou `falou`.
- Não dispara de novo em menos de 2 min.

Teste local do detector: `node teste/fala.test.js`.

## Versão dos arquivos

As URLs de `base.jpg`, dos vídeos e dos scripts levam `?v=<versão>` (`window.CLARA_VERSAO` em `index.html`, e `?v=` nas tags `<script>`). Ao substituir arquivos em `assets/`, aumente a versão nos dois lugares para o navegador do bot não usar cache antigo. `base.jpg`/`base.png` são o primeiro quadro de `sorriso.mp4`, para o pôster bater com o vídeo.
