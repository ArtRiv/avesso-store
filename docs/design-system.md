# AVESSO — contrato visual (v1)

Extraído do canvas do Claude Design (`AVESSO Storefront.dc.html`, projeto
"E-commerce flow prototypes"). Este arquivo é a **fonte de verdade do
design**: se o código divergir daqui, o código está errado.

O canvas tem 10 artboards. Este documento carrega os tokens, os
componentes com CSS exato, o inventário de telas e o copy deck completo —
para que ninguém precise abrir o canvas para construir a loja.

---

## 1. Tokens

### Cor — light only. A loja não tem dark mode.

| token | hex | uso |
| --- | --- | --- |
| `ink` | `#0A0A0A` | texto, botão primário |
| `paper` | `#FFFFFF` | cartões, superfícies |
| `warm` | `#F5F3EF` | fundo de página |
| `hairline` | `#E4E0D8` | toda borda, todo fio |
| `muted` | `#6B6560` | meta, placeholder |
| `rust` | `#B0431E` | único acento, CTA de recuperação, badge "últimas unidades" |
| `moss` | `#1F6F52` | em estoque, pago |
| `clay` | `#8C2F2F` | esgotado, erro |

Tons de imagem (placeholders de foto, ver §4):
`bone #EDE9E1` · `stone #D8D3C9` · `ink-wash #2A2724` · `clay-wash #C9BCB0` · `sage-wash #C3C9BC`

Texto sobre placeholder: `rgba(10,10,10,0.65)` em tom claro, `rgba(255,255,255,0.55)` em tom escuro.

**Rust é racionado.** Ele aparece no CTA de recuperação do conflito de
estoque, na barra de espera, no badge de últimas unidades e
no hover de link. Em nenhum outro lugar.

### Tipografia — Google Fonts

- **Archivo** 400/500/600/700 — tudo
- **JetBrains Mono** 400/500 — preços, tamanhos, número do pedido, CEP, rótulos uppercase

| papel | CSS |
| --- | --- |
| display | `600 72px/0.95 Archivo`, `letter-spacing:-.03em` |
| h1 | `600 48px/1.05 Archivo`, `letter-spacing:-.02em` |
| h2 | `600 32px/1.15 Archivo`, `letter-spacing:-.015em` |
| h3 | `500 20px/1.3 Archivo`, `letter-spacing:-.01em` |
| body | `400 16px/1.55 Archivo` |
| small | `400 14px/1.5 Archivo` |
| meta | `500 12px/1.4 JetBrains Mono`, `letter-spacing:.08em`, `text-transform:uppercase` |
| price | `500 16px/1.2 JetBrains Mono`, `font-variant-numeric:tabular-nums`, `letter-spacing:-.01em` |

Wordmark: `AVESSO` em `600 20px Archivo` com `letter-spacing:.22em` no
header; `600 48px` com `.18em` no style tile.

### Espaço, grid, forma

- Escala de 4px: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128, 160
- Artboards de 1440px. Padding lateral de página: **96px**. Gutter de grid: **24px**
- `border-radius: 2px` em botões e campos. **0 em todo o resto.**
- **Nenhuma `box-shadow` em lugar nenhum.** Elevação é fio de 1px em `hairline` + espaço.
- Grid de produtos: 4 colunas no catálogo, 3 na home, 4 no "você também pode gostar"

---

## 2. Componentes (CSS exato do canvas)

**Botão primário**
```css
height:48px; padding:0 24px; background:#0A0A0A; color:#FFFFFF;
border:none; border-radius:2px; cursor:pointer;
font:500 12px/1 'JetBrains Mono',monospace;
letter-spacing:.08em; text-transform:uppercase;
```

**Botão secundário** — igual, mas `background:transparent; color:#0A0A0A; border:1px solid #0A0A0A`

**Botão desabilitado** — `background:#E4E0D8; color:#6B6560; border:none`

**Tooltip** — `background:#0A0A0A; color:#FFFFFF; padding:8px 12px; font:400 14px/1.5 Archivo`,
canto reto, sem sombra. Abre no hover, no foco e no toque. Só existe um: `Escolha um tamanho.`, no CTA da PDP.

**Botão de recuperação (só no conflito de estoque)** — igual ao primário, com `background:#B0431E`

**Campo**
```css
height:48px; border:1px solid #E4E0D8; border-radius:2px; background:#FFFFFF;
padding:0 16px; font:400 16px/1 Archivo,sans-serif;
```
- preenchido → `border-color:#0A0A0A`
- em foco → a borda fica com 2px, por dentro
- erro → `border-color:#8C2F2F`, também quando preenchido, + mensagem em
  `400 14px/1.5 Archivo` na cor `clay`
- CEP e campos numéricos usam `font-family:'JetBrains Mono'`
- label acima, em estilo `meta`, cor `muted` (ou `clay` no estado de erro)

**Foco do teclado** — contorno de `1px` em `ink`, a `2px` do controle. Vem de
`globals.css` para tudo; nenhum controle o desliga.

**Badge**
```css
font:500 12px/1.4 'JetBrains Mono',monospace; letter-spacing:.08em;
text-transform:uppercase; padding:4px 8px; background:transparent;
border:1px solid <cor>; color:<cor>;
```
`Em estoque` → moss · `Últimas N unidades` → rust · `Esgotado` → clay

**Célula de tamanho** — `48×48px`, `border:1px solid`, `font:500 14px/1 JetBrains Mono`, `letter-spacing:.04em`
- selecionada → `border-color:#0A0A0A; background:#FFFFFF`
- disponível → `border-color:#E4E0D8`
- indisponível → `border-color:#E4E0D8; color:#6B6560; text-decoration:line-through` (**riscada, nunca escondida**)

**Tile de produto**
```
imagem 4:5, border:1px solid #E4E0D8, background:<tom>
  └ nome em 400 11px/1.2 mono, letter-spacing:.06em, uppercase,
    posicionado absolute left:12px bottom:12px
nome        400 16px/1.55 Archivo
preço + badge  flex, gap:12px, align-items:center
```
Produto esgotado no grid: imagem em `opacity:.45` e `filter:grayscale(1)`, nome e
preço em `muted`, badge inteiro.

**Header** — `height:80px`, `border-bottom:1px solid #E4E0D8`, `padding:0 96px`,
três blocos em `space-between`: wordmark · categorias em meta · `Buscar`/`Conta`/`Sacola (N)` em meta.
Ícones: SVG inline `20×20`, `fill:none`, `stroke:#0A0A0A`, `stroke-width:1.5`. Só existem quatro: busca, conta, sacola, seta.

**Barra de espera** (confirmação de pagamento) — trilho de `2px` em `hairline`,
preenchimento de `30%` em `rust`, `@keyframes` de `translateX(-100%)` a `translateX(340%)`,
`1.8s linear infinite`. **Nunca um spinner.** A mesma barra aparece na troca de
filtro, sob os controles, com o resultado antigo em `opacity:.6` até o novo
chegar. Com `prefers-reduced-motion`, o preenchimento fica inteiro e parado.

---

## 3. Inventário de telas

| # | artboard | rota no front |
| --- | --- | --- |
| 01 | Style tile · 1440×1600 | — (é o contrato) |
| 02 | Home · 1440×3160 | `/` |
| 03 | Catálogo · 1440×2200 | `/catalogo` |
| 04 | Produto (PDP) · 1440×3560 | `/produto/[slug]` |
| 05 | Produto · parede de login · 1440×900 | estado de `/produto/[slug]` |
| 06 | Sacola · 1440×1200 | `/sacola` |
| 07 | Checkout · 1440×1700 | `/checkout` |
| 08 | Pedido recebido · webhook assíncrono · 1440×1100 | `/pedido/[id]` — **duas variantes** |
| 09 | Sacola vazia · 1440×1120 | estado de `/sacola` |
| 10 | Conflito de estoque (409) · 1440×1200 | estado de `/checkout` |

### Estrutura por tela

**02 — Home**: header · hero full-bleed 16:9 com display "Doze peças. Feitas
para durar anos." e CTA `Ver o catálogo` · "Em destaque" 3-up com link
`Ver as 12 peças` · faixa de 4 categorias com contagem · banda editorial
"O tecido" com macro de malha e pull-quote em 48px · linha de newsletter
(um campo + `Assinar`) · footer de 4 colunas + bandeiras + linha legal.

**03 — Catálogo**: título `Catálogo` + contagem `12 peças` · busca por nome ·
ordenação (Mais recentes / Menor preço / Maior preço / Nome A–Z) ·
rail esquerdo com categorias e faixas de preço como listas separadas por
fio (sem accordion, sem chip, sem pill) · grid 4-up · paginação
`Anterior · 1 · Próxima`.

O rail de categorias abre com `Todas as peças (12)` e marca a categoria ativa
em rust. As faixas de preço são `até R$ 149,90` (5) · `R$ 150 – R$ 249,90` (2)
· `R$ 250 – R$ 349,90` (4) · `acima de R$ 350` (1) — **contagens corrigidas
em relação ao canvas**, ver §8. Elas são calculadas no cliente: `GET /products`
não filtra por preço.

**04 — PDP**: breadcrumb `Catálogo / Camisetas / <nome>` · coluna esquerda
com 3 imagens empilhadas (não é carrossel) · coluna direita sticky:
h1, preço, descrição, `Tamanho` + `Guia de medidas`, linha de tamanhos,
nota de indisponibilidade, badge de estoque, CTA full-width (`Na sacola (N)` quando o
tamanho já está na sacola), nota de frete,
tabela de specs em grid `1fr 2fr` separada por fios · `Você também pode gostar` 4-up.

**05 — Parede de login**: o painel substitui o CTA na coluna direita.
Título `Entre para montar sua sacola`, nota "A peça e o tamanho P ficam
guardados. Você continua nesta página.", campos e-mail/senha, `Entrar`
primário, `Criar conta` secundário, `Esqueci minha senha` em link.
Com a senha certa e o e-mail ainda não confirmado, a mensagem diz isso e
oferece `Reenviar link` ali mesmo.
A página **não navega**.
O mesmo painel, com até 480px e centralizado, é o corpo de `/entrar`,
`/criar-conta`, `/reset-password` e `/verify-email`. Quando um painel toma o
lugar de outro, o foco vai para o título novo.

**06 — Sacola**: linhas separadas por fio (imagem 4:5 pequena, nome,
`Tamanho X · Remover`, preço unitário, stepper `− N +`, total à direita;
com uma unidade, o `−` é a lixeira e tira a linha; com 999, o `+` para e a
linha diz que a sacola aceita até 999 unidades de cada tamanho) ·
resumo sticky com Subtotal / Frete "calculado no checkout" / Total ·
`Esvaziar sacola`, que pergunta ali mesmo antes de tirar tudo, sem modal ·
nota em muted: "O estoque não é reservado. A peça sai da sacola se acabar
antes do pagamento."

**07 — Checkout**: três seções numeradas `01 Entrega`, `02 Pagamento`,
`03 Revisão`, todas visíveis ao mesmo tempo, separadas por fios — **sem
wizard**. Entrega: CEP + `Calcular frete`, depois endereço preenchido e as
opções de frete como radios de fio. Pagamento: um bloco por forma que
`GET /payments/methods` responde, a primeira já escolhida. A que está em
`requiresBuyerDocument` mostra o campo `CPF ou CNPJ` (mono, com máscara, aceita
letras) e a nota "O processador do pagamento exige para emitir a cobrança.".
Sem nenhuma forma, ou sem resposta, uma frase e `Tentar de novo` no lugar dos
blocos, e o CTA fica desligado. Quando a API recusa a forma escolhida, a lista é
lida de novo, sem nada escolhido, com "Esta forma de pagamento não está mais
disponível. Escolha outra." acima dela. Revisão: itens compactos + totais. CTA:
`Finalizar pedido — R$ 522,30`.
Quando o pedido pode ter sido criado sem que a resposta chegasse (504, ou 409
com a sacola já vazia e nenhuma peça em falta), o CTA dá lugar a "O pedido pode
ter sido criado. Confira em Meus pedidos antes de tentar de novo." e ao botão
`Ver meus pedidos`.

**08 — Pedido recebido**: as duas variantes ficam lado a lado no canvas.
*Aguardando*: `Pedido #A3F2-91C4` em meta, h1 `Recebemos seu pedido`,
`Confirmando o pagamento` + barra rust, nota "A confirmação vem do
processador de pagamento e costuma levar alguns segundos. Você pode fechar
esta página: enviamos um e-mail quando o pagamento for aprovado.", tabela
Status/Itens/Frete/Total, `Ver meus pedidos`.
*Confirmado*: badge `Pago` em moss, `Entrega estimada entre 26 e 28 de
agosto`, nota sobre rastreio, mesma tabela com Status `Pago`.
*Pagamento pendente*: a mesma escolha de forma e o mesmo campo de documento do
checkout, um bloco por linha, e `Pagar pedido`. Um PIX novo aparece na própria
página, que o acompanha por dez minutos.
*Ainda confirmando*: passado um minuto sem confirmação de um cartão, a mesma
escolha aparece, com "Se você já pagou, não precisa fazer nada" e sem dizer que
nada foi cobrado. Se o processador já tem o pagamento, a página volta a
*Aguardando*, com "O pagamento já foi feito e a confirmação está a caminho.".
*Pagamento em espera*: quando a tentativa anterior é de um processador desligado
e ainda pode ser paga, uma frase diz isso no lugar do formulário, com a data em
que outra será aceita, se houver, e o e-mail da loja.

*Cancelar*: enquanto o pedido não está pago, `Cancelar pedido` fica abaixo do
resumo, em botão discreto, e pergunta ali mesmo antes de cancelar, como o
`Esvaziar sacola`. Se um pagamento pode estar a caminho, a pergunta diz para não
cancelar quem já pagou. Se o processador já recebeu, a página volta a
*Aguardando*, com "O pagamento já foi feito e a confirmação está a caminho.", e
não oferece mais pagar nem cancelar.
*A caminho*: o h1 vira `Seu pedido está a caminho`, com o `Código de rastreio` e
`Acompanhar a entrega` quando existem. Entregue, cancelado e reembolsado também
têm h1 próprio: `Pedido entregue`, `Pedido cancelado`, `Pedido reembolsado`.
Um cancelado sem pagamento registrado diz isso, com o e-mail da loja para quem
chegou a pagar, seja quem for que cancelou.
No PIX, o celular mostra o código Copia e Cola antes do QR Code.

**10 — Conflito de estoque** (no celular, badge e preço descem para baixo do
nome): item removido marcado em clay com nome e
preço riscados e `filter:grayscale(1)` · banner no topo do resumo com
borda `clay`, rótulo meta `Sacola atualizada` e o texto "A Camiseta
Listrada Marinho esgotou enquanto você finalizava. Removemos da sacola —
o total foi atualizado." · total antigo riscado em muted ao lado do novo ·
CTA rust `Finalizar com 2 peças — R$ 522,30` · nota `Nada foi cobrado ainda.`
**Sem modal. Sem caixa vermelha.**

O canvas traz ainda a linha "Os outros dois itens seguem reservados apenas
até o pagamento." **Ela não vai para o código** — contradiz o artboard 06 e
o backend. Ver §8.

### Telas estreitas

O canvas só desenha 1440px. Abaixo disso:

- Padding lateral: 24px, 48px a partir de 768px, 96px a partir de 1024px.
- O h1 de página usa o papel `h2` no celular e volta a `h1` em 768px (na PDP, em
  1024px); o h2 de seção faz o mesmo com `h3` e `h2`.
- O hero é quadrado no celular, para o título e o CTA caberem acima do rótulo.
  `Em destaque` é 3-up a partir de 640px.
- Os filtros do catálogo ficam atrás de um botão até 1024px: `Filtrar`, no desenho
  do seletor de ordenação, com o que está escolhido. Escolher fecha o painel.
- A PDP tem as duas colunas a partir de 768px, e a linha de tamanhos quebra.
- As categorias do header entram no `Menu` até 1024px, um painel à direita. No
  celular os três atalhos ficam só com o ícone, e o nome continua para o leitor
  de tela.
- Em `Meus pedidos` a linha tem quatro colunas a partir de 768px. No celular são
  duas linhas: número e total, depois data e status.
- No conflito de estoque o resumo fica abaixo do botão, e a tela rola até o aviso.
- O que se toca tem pelo menos 24px de altura, e 44px no header.

---

## 4. Imagens

O canvas não usa foto nenhuma: cada imagem é um bloco de cor sólida com o
nome da peça em mono, 11px, uppercase, no canto inferior esquerdo. Isso é
placeholder — quando houver foto real ela entra no mesmo box, mesma
proporção (4:5 em produto, 16:9 no hero), e o rótulo sai.

O backend guarda `imageUrls` como URLs simples: não há upload. Enquanto
não houver foto, mantenha o bloco de cor — é melhor que um ícone de
imagem quebrada, e mantém o layout honesto. O mesmo vale para a foto que não
carrega e para a que está em um host não liberado (`NEXT_PUBLIC_IMAGE_HOSTS`).

Na PDP a pilha tem sempre três posições: as fotos entram na ordem do painel, e
a posição sem foto fica com o bloco. Em tela estreita, a primeira imagem vem
antes do nome e as outras duas depois do painel de compra.

---

## 5. Catálogo de demonstração

| peça | preço | tom | categoria | estoque |
| --- | --- | --- | --- | --- |
| Camiseta Pesada Preta | R$ 149,90 | ink-wash | Camisetas | — |
| Camiseta Pesada Off-White | R$ 149,90 | bone | Camisetas | — |
| Camiseta Pesada Areia | R$ 149,90 | clay-wash | Camisetas | últimas 2 |
| Camiseta Manga Longa Off-White | R$ 189,90 | bone | Camisetas | — |
| Camiseta Listrada Marinho | R$ 169,90 | stone | Camisetas | esgotado |
| Moletom Careca Cinza Mescla | R$ 329,90 | stone | Moletons | — |
| Moletom Careca Preto | R$ 329,90 | ink-wash | Moletons | — |
| Calça Cargo Bege | R$ 289,90 | clay-wash | Calças | — |
| Calça Alfaiataria Preta | R$ 349,90 | ink-wash | Calças | — |
| Jaqueta Corta-Vento Preta | R$ 399,90 | ink-wash | Calças | últimas 3 |
| Boné Aba Curva Preto | R$ 119,90 | sage-wash | Acessórios | — |
| Meia Canelada — kit com 3 | R$ 79,90 | bone | Acessórios | — |

Categorias: `Camisetas` (5) · `Moletons` (2) · `Calças` (3) · `Acessórios` (2)

A `Jaqueta Corta-Vento Preta` está em `Calças` de propósito no catálogo de
demonstração — é o que fecha a contagem de 3 e mantém a faixa de 4 categorias
da home. Ver §8.

Frete: `SEDEX · 2 dias úteis · Correios · R$ 42,50` · `PAC · 7 dias úteis · Correios · R$ 24,90`

Specs do PDP: Composição `100% algodão penteado, 240 g/m²` · Modelagem
`Reta, unissex, ombro caído` · Peso `310 g no tamanho M` · Cuidados
`Lavar à máquina em água fria, secar à sombra, não usar alvejante`

Footer: **Loja** (as 4 categorias) · **Ajuda** (Trocas e devoluções,
Prazos de entrega, Guia de medidas, Falar com atendimento) ·
**Institucional** (Sobre a AVESSO, Onde produzimos, Política de
privacidade, Termos de uso) · **Contato** (atendimento@avesso.com.br,
Seg a sex 9h às 18h, São Paulo SP).
Linha legal: `AVESSO Confecções LTDA · CNPJ 42.318.907/0001-55 · Rua Aurora 148, São Paulo SP`
Bandeiras: Visa · Mastercard · Elo · Pix · Boleto

---

## 6. Regras de copy

- pt-BR. Sentence case no corpo, UPPERCASE só nos rótulos mono.
- Declarativo e sem pressa. Sem ponto de exclamação, sem "Oferta!", sem teatro de urgência.
- O carrinho chama-se **sacola**.
- Botões são verbos: `Adicionar à sacola`, `Finalizar pedido`, `Calcular frete`.
- Erro diz o que aconteceu e o que foi feito, nessa ordem.
- Nada de lorem ipsum.
- Catálogo fora do ar não é erro do cliente: no lugar das peças entram `As peças
  não carregaram`, a promessa de que a página tenta de novo sozinha, a barra de
  espera durante a tentativa e um botão secundário `Tentar de novo`. O resto da
  página continua de pé.
- Uma tela que não carregou diz qual foi e dá dois caminhos: `Tentar de novo` e
  uma saída. Ela nunca sai da página sozinha.
- `404` é `Página não encontrada`, sem dizer se a coisa não existe ou se é de
  outra pessoa.

## 7. Proibido

- Card arredondado, sombra, gradiente em superfície de UI, glassmorphism
- Um segundo acento além do rust
- Cupom, wishlist, avaliação, nota, checkout de convidado, seletor de moeda — **o backend não tem nenhum deles**
- Biblioteca de ícones
- Texto de corpo centralizado (exceto artboards 08 e 09)
- Spinner

---

## 8. Correções sobre o canvas

O canvas (`design/AVESSO Storefront.dc.html`) é o material bruto, e tem três
defeitos. Estão corrigidos acima; a lista existe para que ninguém os traga de
volta numa reimportação.

**1. As contagens das faixas de preço estavam erradas.** O canvas declara
3 / 3 / 4 / 2. As 12 peças da §5 dão **5 / 2 / 4 / 1**. Como as faixas são
calculadas no cliente, computar honestamente contradiria o artboard 03 — então
o artboard é que está errado, e as contagens certas estão na §3.

**2. A copy sobre reserva de estoque se contradizia.** Artboard 06: "O estoque
não é reservado. A peça sai da sacola se acabar antes do pagamento." Artboard
10: "Os outros dois itens seguem reservados apenas até o pagamento."

O 06 está certo e o 10 sai. O backend reserva estoque em `POST /orders`, não
na sacola — e o 409 do artboard 10 acontece *antes* do pedido existir, quando
não há nada reservado. Prometer reserva ali seria mentira, e ainda por cima
mentira que o `Nada foi cobrado ainda.` da mesma tela desmente.

**3. A `Jaqueta Corta-Vento Preta` está na categoria `Calças`.** É um deslize
do catálogo de demonstração, mas é um deslize que carrega peso: mover a peça
faz `Calças` cair para 2, cria uma quinta categoria e quebra a faixa de 4 da
home e o rail do catálogo. Fica como está, e o seed do backend carrega o mesmo
deslize. Quando entrar catálogo real, a peça ganha categoria própria e a faixa
passa a ter 5.
