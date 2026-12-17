# Clara avatar para o Meet

Página que alterna os vídeos do avatar da Clara, usada como câmera do bot da Recall.ai (`output_media` camera, kind `webpage`, 1280x720).

URL: https://fiereinvestimentos.github.io/clara-avatar-meet/

## Parâmetros

- `?roupa=marfim|polo|blazer|auto` — figurino (padrão `marfim`; `auto` faz rodízio diário marfim, polo, blazer pela data em America/Sao_Paulo).
- `?cena=nome|despedida` — toca a cena uma vez ao abrir e volta ao ciclo.
- `#cena=<nome>` (mudança de hash) ou `window.clara.cena('<nome>')` — pede uma cena com a página aberta.
- `?debug=1` — registra as trocas no console.

## Ciclo

Começa com `sorriso`, depois alterna `escuta` e `parada`; a cada 20–60 s sorteia uma ação entre `cabelo`, `anotacoes`, `cafe`, `tela` e `postura`, sem repetir a anterior. Dois `<video>` empilhados: o próximo clipe é pré-carregado no primeiro quadro e só fica visível depois que começa a tocar. `base.jpg` serve de pôster. Clipes que falham são pulados; se nada carregar, a cena atual se repete.
