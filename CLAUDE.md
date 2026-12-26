# Time Fácil (antes TimeCerto) — contexto do projeto

PWA mobile-first de sorteio de times e scout ao vivo, em português do Brasil.
Esportes: futebol, vôlei, basquete. O vôlei é o mais desenvolvido.

**Nome: Time Fácil** (decisão do Guilherme, 25/12/2026, no lugar de TimeCerto).
Nas telas, mensagens, PDF, imagens e app instalado é "Time Fácil" (logo em
duas cores, junto: "Time" claro e "Fácil" em `brand-400`, sem espaço; nos
textos corridos segue "Time Fácil"). Ficaram como estavam, de
propósito: as chaves do aparelho (`timecerto:*`, mudar apagaria dados e
sessão), `timecerto.via_link` do banco, o repositório, o endereço da Vercel
(`timecerto-theta.vercel.app`, o domínio novo ainda não existe) e o texto
reserva 'TimeCerto' dos avisos no banco (só aparece em grupo sem nome).

## Congelado — vôlei

**O vôlei está fechado desde 08/10/2026** ("versão fechada", Guilherme). Só
entra correção de bug comprovado; funcionalidade nova, ajuste de layout e
mudança de regra, não — nem "aproveitando" outra tarefa.

O que conta como vôlei:

- **Modo profissional inteiro**: elenco (`ProPlayersPage`, `ProPlayerSheet`),
  escalação em dois passos (`LineupPage` — camisa, levantador, líbero, posição
  em quadra, quem saca), cores das posições (`lib/posicoes.ts`,
  `CoresDasPosicoes`).
- **Placar e scout de vôlei**, nos dois modos: `ScoreboardPage`, `CourtPanel`,
  `PointSheet`, rodízio e líbero automático (`lib/court.ts` — `comLibero`,
  `courtStateAt`), `lib/rotation.ts`, `lib/volley.ts`, `lib/volleyStats.ts`.
- **Resumo da partida e relatório em PDF** (`MatchSummaryPage`,
  `lib/scoutPdf.ts`).
- **A pelada de vôlei também** (fechada no mesmo dia): o sorteio com as regras
  do vôlei (levantadores por time, posições, sistemas — `lib/draw.ts` no que
  é do vôlei, `lib/rotation.ts`) e as posições do vôlei no cadastro.

A pelada em si — lista, presença, financeiro, links do WhatsApp, avisos — é
comum aos três esportes e segue aberta, porque é por ela que futebol e
basquete vão crescer. A regra: **mudança feita para futebol ou basquete não
pode alterar nada do que um grupo de vôlei vê ou faz**, nos dois modos. Se
precisar de comportamento diferente, condicione ao esporte em vez de mudar o
caminho do vôlei. O mesmo vale para a assinatura do Mercado Pago e a
infraestrutura comum (grupos, modo, abas).

Antes de corrigir um bug nessas telas: reproduzir primeiro (mock ou script
com `npx tsx`), mexer só no necessário e conferir que o resto do fluxo do
vôlei continua igual — escalação → placar → scout → resumo → PDF.

## Comandos

```bash
npm run dev            # http://localhost:5173
npm run build          # tsc -b && vite build — SEMPRE rodar antes de dar algo por pronto
npm run preview        # serve o dist
npm run build:single   # index.html autocontido em dist-single/ (teste em celular)
```

## Stack

React 19 · TypeScript · Vite · Tailwind CSS v4 (plugin `@tailwindcss/vite`, sem
arquivo de config) · zustand com `persist` · react-router-dom (HashRouter) ·
lucide-react · Supabase (preparado, **inativo** — fase 2).

Alias `@/` aponta para `src/`.

## Estado atual

**Foco só no vôlei e marca nova (11/12/2026, pedido do Guilherme).** Futebol e
basquete saíram das escolhas (novo grupo, novo jogo, filtros, página de vendas)
por `ESPORTES_ATIVOS` em `lib/sports.ts`; código e dados ficam, grupos antigos
seguem funcionando. Para voltar, recoloque os esportes ali. Cores: azul-marinho
(`ink-*`) e laranja terracota, fosco (`brand-*`, 500 #d17c52; o laranja vivo cansava a leitura) em `index.css`, inspiradas na bola de vôlei.
Logo: bola laranja (#d17c52) com costuras brancas e três traços de movimento
à esquerda, no quadrado azul ("Bola rápida", opção B escolhida pelo Guilherme
em 25/12/2026 com o nome Time Fácil). Nas telas e nas imagens da lista e de
divulgação a bola vai SEM o quadrado (`public/logo.svg`, `logo-192.png`,
também o favicon) e o nome escrito junto, "Time" + "Fácil" laranja, sem espaço
(pedido do Guilherme: "Time fácil junto e a bola não precisa de fundo
quadrado"); só os ícones do app instalado (icon-192/512, maskable,
apple-touch) têm o quadrado azul, que Android e iPhone pedem;
`components/ui/Logo.tsx`; opções em mockups/logo-time-facil no projeto). O PDF do scout manteve as cores dele.

O app roda offline, em `localStorage`. **Desde 25/09/2026 ele abre no login**, como o
FairSet (pedido do Guilherme): as telas do organizador exigem conta
(`ExigeConta` em `App.tsx`). A guarda só olha se há sessão SALVA no aparelho,
sem rede — quem já entrou usa no ginásio sem sinal. Os links do WhatsApp
(`/c`, `/v`, `/r`, `/a`, `/admin`) ficam de fora: mensalista, convidado e
atleta não têm conta. Depois do login a pessoa volta para onde estava
(`?volta=`); o login obrigatório não tem seta de voltar.
**Página de vendas** (`ApresentacaoPage`, 10/12/2026): quem abre
`/` sem sessão salva a vê no próprio endereço principal (sem `#/conheca`, que segue como atalho), não o login; "Testar 30 dias grátis" leva a
`/entrar`. Formato de landing pedido pelo Guilherme (dor, solução, conta do
retorno, oferta, objeções), foco no vôlei e destaque próprio para técnicos e
times. Só promete o que o app faz; preços e regras do plano iguais aos de
Ajustes › Plano. Sem depoimento inventado.
O Supabase (projeto `whhvojozemwmnhnpyqpz`) entra para **login do
organizador, convites e a base única** — ver "Convites" e "Base única" abaixo.

**Base única, em fases** (aprovada pelo Guilherme em 24/09/2026 — "uma base de
dados única, em qualquer plataforma"): 1. atletas — **feito** (migração 010);
2. jogos, sorteios e partidas — **feito** (migração 013; a estatística sai das
partidas, então veio junto); 3. configurações. Até lá, as configurações de um
aparelho não aparecem no outro. A partida **ao vivo** fica no aparelho que
marca o placar e sobe quando termina.

`.env` local tem `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (a publishable
key). Na Vercel, as mesmas duas em Settings → Environment Variables. A secret
key nunca vai para o app.

## Convites

Só o administrador (amador) e o técnico (profissional) têm conta — login pela
**conta Google** (`/entrar`), decidido pelo Guilherme em 23/09/2026. E-mail
com código foi descartado: ninguém quer esperar e-mail para entrar.

O Google devolve para `#/entrar?volta=…` com `?code=` na query (PKCE). A volta
cai em `/entrar` de propósito: é a tela carregada sob demanda que traz o
cliente do Supabase, e só ele troca o código pela sessão. Voltar para a home
deixaria o código sem ninguém para lê-lo.

`join_group` está sem permissão para todos: com login aberto, quem tem o
código do grupo (vai no WhatsApp) viraria membro e leria pela RLS o cadastro
dos atletas, inclusive nascimento de menores e os tokens pessoais.

Jogador e atleta **nunca criam conta**. Entram pelo link do WhatsApp:

- `/#/c/CÓDIGO` — link dos **mensalistas** (amador): escolhe o próprio nome
  (o aparelho lembra), marca vou / não vou, e pode "levar alguém de fora", que
  entra na fila de convidados. Qualquer um com o link marca por qualquer um;
  aceito, o organizador vê a lista.
- `/#/v/CÓDIGO` — link de **convidados** (amador, `groups.guest_code`): põe o
  nome **e a posição** (obrigatória na tela, migração 011) e entra na fila.
  Nome de convidado que já existe = a mesma pessoa voltando, e só ganha
  posição se não tinha; nome de mensalista é recusado.

**Só mensalista leva convidado** — decidido pelo Guilherme, travado nas duas
pontas: na tela, "Levar alguém de fora" só existe no link dos mensalistas para
quem se identificou como mensalista (convidado nem aparece em "Quem é você?");
no banco, `guest_add_player` recusa quem não é mensalista. Quem leva também
informa a posição do levado. No banco a posição é opcional, de propósito: quem
estava com a versão antiga aberta na troca não fica travado.
  Depois de inscrito, o convidado vê **"Acesso ao grupo"**: abre o link de
  convite do grupo do WhatsApp que o administrador colou em Ajustes (migração
  043, `guest_link_do_grupo`). Sem link salvo, o cartão não aparece. Pedido do
  Guilherme em 12/11/2026; mensalista continua no cadastro com aprovação.
- `/#/r/CÓDIGO` — link de **cadastro de mensalistas** (`groups.register_code`):
  nome, **apelido**, nascimento, telefone, posição e nível. Fica **pendente**
  (`players.pending`) até o administrador aprovar no topo de Atletas; pendente
  não aparece em link nenhum nem entra no sorteio. O nível é sugestão — o
  sorteio usa o que o administrador deixar.

  **Nome que já existe passa como pendente** (migração 009, 24/09/2026). Antes
  o link recusava, e quem batia nisso era quem já é do grupo indo completar o
  próprio cadastro. Na aprovação, `candidatosParaJuntar` (`lib/juntar.ts`)
  sugere "Juntar com fulano" — mesmo telefone, mesmo nome sem acento/caixa,
  mesmo apelido, ou o nome inteiro de um contido no outro; nunca só o
  primeiro nome. Juntar leva nascimento, telefone e apelido; nível, posição e
  tipo continuam os do administrador. **A junção nunca é automática**: se o
  banco juntasse pelo nome, qualquer um com o link escreveria telefone e
  nascimento no cadastro de outra pessoa. Só o pedido repetido (já há um
  pendente com o nome) continua barrado.

  **Recusar e juntar desativam o pedido na nuvem ANTES** de tirar do aparelho
  (`aposentarJogador`). `syncAmador` começa trazendo quem entrou pelo link e
  não está no aparelho — sem isso o pedido recusado voltava na mesma hora, e
  foi o que acontecia até 24/09/2026.
- `/#/a/TOKEN` — link pessoal do atleta: completa nascimento, altura e peso.
  Menor de idade exige o aceite do responsável (LGPD).

**Telefone e nascimento nunca saem pelas funções `guest_*`.** Só o
administrador vê, na ficha do jogador (`PlayerSheet`).

**Apelido** (`Player.nickname`, opcional): na pelada é o nome de verdade, então
aparece no lugar do nome em listas, links, times, WhatsApp e placar —
`nomeDeExibicao` em `lib/nome.ts`; nos links, `guest_group` faz a mesma conta.
As telas de partida recebem o apelido pronto de `useRoster`. O nome completo
fica na ficha.
**No profissional também** (migração 055, pedido do Guilherme em 11/12/2026):
o link de cadastro do atleta e a ficha do técnico têm "Apelido" (opcional,
até 20 letras, `guest_register_atleta(..., p_nickname)`); o elenco e a
escalação mostram o apelido, com o nome completo na linha de baixo. Sem a 055
no banco, o link repete o envio sem o apelido. A categoria (ficha do atleta e
categoria do time) é um menu que abre (`MenuDeCategoria`), não faixa de rolar.

### Mais de um administrador (amador)

Pedido do Guilherme em 24/09/2026, migração 012. O dono convida em **Ajustes ›
Administradores** (`components/cloud/Administradores.tsx`); o link
`/#/admin/TOKEN` (`AdminInvitePage`) pede o Google e, ao aceitar, a pessoa vira
`organizador` em `group_members` — e `can_manage_group` já deixava o
organizador gravar atletas, jogos, respostas e times.

- **Uso único e 48 h** (`admin_invites`): o link dá poder de administrador; se
  vazar no WhatsApp, não transforma mais ninguém.
- **Só o dono convida e remove administradores** (`members_owner_manage`);
  qualquer um sai sozinho, menos o dono (`members_self_leave`). Isto fechou
  uma brecha: a política antiga deixava um organizador remover o dono.
- `findMyGroup` acha o grupo próprio e, sem ele, o grupo em que a pessoa é
  organizadora. **Um grupo por conta e por modo**: quem tem grupo próprio e
  aceita administrar outro continua vendo o próprio.
- Ao aceitar, a tela já sincroniza os atletas: a sincronização automática
  procurou o grupo ao abrir o app, antes do aceite.
- O administrador vê o que a base única já cobre: atletas, jogos, respostas,
  sorteios e partidas encerradas.

### Fluxo do administrador (amador)

Definido pelo Guilherme em 23/09/2026. A tela Convites deixou de existir no
amador em 24/09/2026 (etapa 3 de `docs/telas-amador.md`); o fluxo é o mesmo,
em dois lugares:

- **Atletas** (a aba se chamava Elenco; a rota é `/atleta` desde 22/12/2026, pedido do Guilherme, e `/elenco` redireciona): 1. **Novo atleta** no cabeçalho abre
  `/atleta/novo` (`NovoAtletaPage`): cadastro na hora (aceita colar vários nomes) e, embaixo, o link de
  cadastro/convidado (`ConvidarParaOGrupo`). Um botão só desde 11/12/2026 (pedido do Guilherme: "Adicionar"
  e "Convidar" pesavam sobre a lista). No profissional, o mesmo: "Novo atleta" no cabeçalho abre
  `/profissional/atletas/novo` (`ProNovoAtletaPage`, o `ProPlayerSheet` como tela) com "Enviar link de
  cadastro" no alto; a barra fixa sobre o elenco saiu; 2. os pedidos aparecem no topo, em âmbar, com aprovar e
  recusar na linha; tocar num jogador abre a ficha.
- **Jogo** (`JogosPage`, a lista; `JogoPage`, a página de um jogo; a parte dos
  links em `components/cloud/LinksDoJogo.tsx`): 3. cria o jogo: data,
  horário, **local** e vagas (`components/jogo/FormJogo.tsx`); 4. **Convidar
  mensalistas** e **Convidar convidados**, na página do próximo jogo; 5. as
  respostas entram na lista e atualizam sozinhas (sincronização a cada 30 s);
  6. **Fechar a lista e sortear** (no rodapé) leva ao sorteio só quem tem vaga.
- 7. no resultado, **Publicar os times no link** — todo mundo vê pelos dois links.

`/convites` ficou só para o profissional; no amador leva ao Jogo. Conta (sair)
fica em Ajustes › Conta.

O convite abre o WhatsApp ANTES de sincronizar — depois de um `await` o
navegador pode barrar a janela.

O Supabase só carrega para quem tem sessão salva (`lib/sessao.ts`). Com o login
obrigatório, isso vale para os links e para a própria tela de login.

No link, reabrir mostra a resposta atual, deixa mudar e mostra quem confirmou.

### Mensalistas e convidados (amador)

Decidido pelo Guilherme em 23/09/2026. O **administrador define no cadastro**
quem é mensalista e quem é convidado (`Player.kind`; ausente = mensalista).

- O jogo tem **vagas** (`events.slots`; nulo = sem limite).
- **Mensalista que confirma sempre joga**, mesmo acima das vagas.
- **Convidado entra numa fila** por ordem de resposta e joga só se sobrar vaga.
  Mensalista desistiu, o primeiro da fila entra sozinho.
- Convidado chega pelo organizador, por um mensalista ou se inscrevendo sozinho.

**A fila não é guardada**: é calculada por `distribuirVagas` em
`lib/vagas.ts`, a única implementação da regra. Os links a chamam com
`answered_at`; o aparelho, por `vagasDoJogo`, com o `seq` do Jogo. A ordem só
muda quando a resposta muda: apertar "vou" de novo não pode jogar o convidado
para o fim da fila.

### Aprovar da fila fora da ordem (amador, migração 068)

Pedido do Guilherme (22/12/2026), opção escolhida por ele: na Confirmação, quem
está na Fila, nos Chamados e na Fila de espera aparece com nome, tipo, nível
em estrelas, posição, botão de WhatsApp (direto no número) e **Aprovar**
(`ListaDeEspera` em `JogoPage`). Aprovar põe a pessoa no jogo NA HORA, fora da
ordem; com o jogo cheio, o jogo ganha uma vaga a mais e ninguém já confirmado
sai. A marca é `attendance.aprovado` / `Confirmacao.aprovado`: o convidado
aprovado conta como o mensalista que confirma (`distribuirVagas`,
`convidados_com_vaga`, `fila_ao_fechar`), e some quando a resposta deixa de
ser 'vou' (gatilho). Na nuvem é uma chamada só, `aprovar_na_lista` (resposta
antes da vaga a mais, senão o gatilho da vaga chamaria o primeiro da espera).
Sem a 068, aprovar mostra o aviso de rodar a migração. A nota do convidado
(084) aparece embaixo do nome, ver a seção seguinte.

### Nota do convidado (amador, migração 084)

Pedido do Guilherme (25/12/2026). No jogo ENCERRADO, o cartão "Avaliar os
convidados" (`components/cloud/AvaliarConvidados.tsx`) lista os convidados que
tinham vaga: de 1 a 5 estrelas em cada critério (`criteriosDoEsporte(jogo.sport)`
em `lib/notaDoConvidado.ts`, aprovados pelo Guilherme: técnicos do vôlei
Fundamentos, Ataque e saque, Defesa e recepção; comportamentais, iguais em todo
esporte, Pontualidade, Trabalho em equipe, Respeito. Os técnicos mudam com o
esporte do jogo — futebol: Passe e domínio, Finalização, Marcação e desarme;
basquete: Arremesso, Passe e drible, Defesa e rebote —, porque "hoje é para
vôlei, mas podemos usar para outros esportes"), ou "Não veio" (falta, sem nota). A nota do jogo é a média
dos critérios, calculada no banco (`criterios` jsonb; a chave é o que vale,
o nome pode mudar). Dá para mudar ou tirar depois. A média, quantas
avaliações, as faltas e o critério mais fraco abaixo de 3 aparecem (`SeloDaNota`, `components/jogo/NotaDoConvidado.tsx`) na
fila/espera da Confirmação e nos pedidos do site (cadastro ligado e
parecidos). **Só os administradores do MESMO grupo veem** (leitura por
`e_admin_do_grupo`, gravação por `can_manage_group`); nem o atleta, nem o
site, nem outros grupos. Tabela `avaliacoes_de_convidado` sem grant para o
app: só as funções `avaliar_convidado`, `tirar_avaliacao_de_convidado`,
`avaliacoes_do_jogo` e `notas_dos_convidados`. Sempre na nuvem, sem cópia no
aparelho. Sem a 084, o cartão avisa para rodar a migração e a nota não
aparece.

### Esportes de raquete (amador, migração 085)

Pedido do Guilherme (25/12/2026: "Vamos adicionar esportes de raquete?";
"para essas modalidades seria apenas para buscar jogadores"). Tênis
(`tenis`), beach tennis (`beach_tenis`) e padel (`padel`) entraram em
`ESPORTES_ATIVOS` com `soBusca: true` (`soBusca()` em `lib/sports.ts`): sem
posições, sorteio, placar, scout nem partida rápida. O jogo de raquete tem só
Convite › Confirmação › Finalizar o jogo (finaliza sem partida); encerrado,
só a aba Confirmados. Links e fichas escondem a posição (o convidado não
precisa dela). No "Abrir no site" o formato é Simples/Dupla, o nível tem 3
opções (2 Iniciante, 3 Intermediário, 4 Avançado, os mesmos nomes de
`NIVEIS`) e o "Onde" some (beach tennis grava areia). O site
(`lib/rede/esportes.ts`) filtra por esporte (chips e folha de filtros, e
atalhos na página inicial), mostra o selo do esporte no cartão, na página e
na imagem de divulgação, e fala de "jogos" em geral. Nota do convidado na
raquete: Saque e devolução, Golpes de fundo, Voleio e smash. A 085 amplia as
checagens de `groups.sport`, `events.sport` e `jogos_na_rede.formato` e põe
`esporte` em `rede_jogo_json`. Sem a 085, grupo ou jogo de raquete não grava
na nuvem e o site trata todo jogo como vôlei. O vôlei não muda.

### Ficha do atleta com esportes (site, migração 087)

Pedido do Guilherme (25/12/2026), publicado com o "ok" dele. A ficha do site (`/rede/entrar`, `Perfil` em
`EntrarRedePage`) pede nome, WhatsApp, nascimento, **sexo** e **pelo menos um
esporte**; cada esporte marcado abre o nível dele (vôlei 1–5, raquete as 3
opções) e, só no vôlei, posição e quadra/areia. `atletas.sexo` e
`atletas.esportes` (jsonb `[{esporte, nivel}]`); `posicao`/`nivel` continuam
sendo os do vôlei (é o que o organizador recebe). Ficha nova sem `?volta=`
cai em `/jogos` com o filtro nos esportes dela, e a busca mostra "Mostrando
os seus esportes" com "Ver todos". Sem a 087, a ficha grava sem as colunas novas.
**Cadastro obrigatório** (Guilherme, 25/12/2026: "para a pessoa ter acesso à
agenda e poder se inscrever"): `/jogos`, `/j/:id`, `/j/:id/vaga` e
`/j/:id/pagar` passam por `ExigeFicha` (`fichaCompleta` em `lib/rede/demo.ts`:
nome, WhatsApp, nascimento, sexo e um esporte); sem ela, `/rede/entrar?volta=`
e, depois da ficha, de volta ao jogo do link. A página inicial (`/buscar`)
segue aberta. Ficha de antes abre preenchida como "Complete seu perfil". No
banco, o gatilho `pedido_exige_ficha` (087, `atleta_com_ficha`) recusa pedido
de vaga sem ficha completa; `rede_jogos`/`rede_jogo` continuam públicas.
Sem a 087, sexo e esportes ficam só no aparelho (`lerMinhaFicha` os repõe da
conta local, para não pedir de novo a cada entrada).
**Cadastro pelo administrador igual** (Guilherme, 25/12/2026: "precisa ter as
mesmas opções de quando o atleta se cadastra"): Novo atleta e a ficha do
jogador (`PlayerSheet`) têm apelido, WhatsApp, nascimento, sexo e os esportes
com o nível de cada um e a posição só onde o esporte tem posição
(`components/players/EsportesDoAtleta.tsx`, sobre `Player.skills`/`positions`).
Para o administrador só o nome e um esporte são obrigatórios. Colando vários
nomes, valem tipo, esportes e nível; os dados pessoais somem da tela.
`players.sexo` e `salvar_jogadores` com o sexo na 087 (antes dela o banco
ignora o campo; a leitura cai para as colunas sem ele em 42703).
**Lado no padel** (Guilherme, 25/12/2026: "no padel precisa colocar a
posição"): Direita (drive), Esquerda (revés) ou Os dois lados
(`LADOS_DO_PADEL`, `posicoesDoCadastro` em `lib/sports.ts`), na ficha do site
(`atletas.esportes[].posicao`, sem migração) e no cadastro do administrador
(`Player.positions.padel`). Fica fora de `SPORTS.padel.positions` de
propósito: ali ligaria posição obrigatória nos links e no sorteio. Tênis e
beach tennis seguem sem posição.

### Fila de espera com confirmação (amador)

Feito em 25/09/2026, migração 015, com o desenho aprovado pelo Guilherme.
**Com a lista ABERTA nada muda**: o convidado que passa das vagas fica na
fila e entra sozinho quando abre vaga. **Com a lista FECHADA**, a fila vira
espera e precisa de confirmação:

- **Fechar a lista** converte quem estava na fila em `espera`, na ordem.
  Quem chega pelo link depois — mensalista ou convidado — também entra na
  espera. O link continua aceitando "não vou" de quem tinha vaga.
- **Alguém com vaga sai** (link ou administrador): o BANCO chama o primeiro
  da espera (`chamado`, com `chamado_em` e `vaga_de` = quem saiu). A regra
  mora em gatilhos (`fila_ao_responder`, `fila_ao_fechar`, `chamar_proximo`),
  para valer igual pelos dois caminhos. A vaga do chamado fica reservada.
- **Mensalista vem antes de convidado na espera**, depois por `espera_desde`.
- **O chamado responde no link**: sim entra, não chama o próximo.
- **O administrador vê "Vaga aberta"** em `LinksDoJogo` (`ChamadasDaEspera`):
  "Chamar no WhatsApp" abre a conversa com a mensagem pronta — direto no
  número se o cadastro tem telefone — e o link leva `?eu=ID`, que já abre como
  aquela pessoa. **Não há prazo automático**: "Passar a vez" grava `pulado` e o
  banco chama o próximo. O pulado que responder depois volta para o fim.
- **Depois do sorteio, quem decide é o administrador** (`AjusteDosTimes` na
  página do jogo): "Ajustar os times" põe quem entrou no lugar de quem saiu,
  no mesmo time (`encaixarNoSorteio` em `lib/draw.ts`, pela `vagaDe`), e
  republica no link se os times estavam publicados; ou "Sortear de novo".
- Reabrir a lista devolve todos da espera à fila de sempre.
- `answered_at` continua sendo a hora da última mudança — é por ela que o
  app sabe o que é mais novo. A ordem da espera é outra coluna,
  `espera_desde`, justamente para não brigar com isso.

O SQL foi provado num Postgres de verdade (PGlite) antes de ir para o banco:
fechar, entrar na espera, prioridade do mensalista, sair, recusar, pular,
aceitar, voltar depois de pulado, vaga sobrando e reabrir.

**Fase 2 — avisos no celular: feita**, ver a seção seguinte.

### Financeiro (fase 1)

Feito em 29/09/2026, migração 017, com o desenho aprovado pelo Guilherme.

- **Mensalista paga valor fixo por mês**, com dia de vencimento (1 a 28,
  para caber em todo mês). A cobrança nasce sozinha na sincronização do
  administrador (`gerar_mensalidades`), uma vez por mês — a chave única
  `(grupo, jogador, tipo, referência)` segura dois administradores juntos.
  Mês em que ninguém abriu o app não é gerado depois.
- **Convidado paga diária pelo jogo em que entrou.** Ao encerrar o jogo, a
  página mostra os convidados que jogaram, já marcados (`LancarDiarias`);
  o administrador desmarca quem faltou e confirma. Depois, "Lançar a diária
  dos convidados" continua na página do jogo encerrado.
- **Despesa só sai do caixa**: ninguém é cobrado por ela.
- **Pagamento é do jogador, não de uma cobrança**: abate as mais antigas
  primeiro (`saldosPorJogador` em `lib/financeiro.ts`). Assim o banco não
  precisa ligar pagamento a cobrança, e pagar "por conta" funciona.
- **Nada se apaga.** As tabelas não têm permissão de editar nem de apagar.
  Pagamento e despesa errados ganham ESTORNO (linha negativa com
  `estorno_de`, uma vez só); cobrança indevida é CANCELADA, com quem e
  quando. Cobrança só nasce pelas funções; pagamento e despesa podem ser
  gravados direto, mas só positivos e do próprio grupo. Apagar de vez um
  atleta com histórico é recusado.
- **Só dono e administradores veem** (`can_manage_group`). Os links dos
  atletas não enxergam nada do financeiro.
- **Cobrar** abre o WhatsApp da pessoa (direto no número, se houver) com o
  que ela deve e o **Pix copia e cola já com o valor** — BR Code estático
  gerado no app (`pixCopiaECola`), conferido byte a byte contra o exemplo
  oficial do manual do Banco Central. Nome até 25 letras e cidade até 15,
  sem acento. Nenhuma integração com banco: o dinheiro cai direto no Pix do
  organizador.
- **Sempre na nuvem, sem cópia no aparelho**: é usado em casa, e os
  administradores precisam ver o mesmo número. Sem internet, a aba avisa.
- Datas de mensalidade e diária no horário de Brasília.
- As tabelas antigas `payments` e `expenses`, nunca usadas, ficaram paradas.
- **Em caixa** (migração 018, pedido do Guilherme em 29/09/2026): saldo
  inicial do caixa e a data dele, em Ajustes. O número grande do Financeiro é
  saldo inicial + o que entrou − o que saiu, a partir dessa data, até o fim do
  mês na tela (`emCaixa` em `lib/financeiro.ts`). O que aconteceu antes da
  data já está no saldo inicial e não entra. Aceita negativo.

**Cobrança do convidado** (migração 019, pedido do Guilherme em 29/09/2026):

- **Cada jogo nasce com ou sem cobrança** (`events.cobra_diaria`,
  interruptor no formulário do jogo). Amistoso e treino saem sem.
- **Em Ajustes, antecipada ou depois do jogo** (`groups.diaria_antecipada`).
  Depois do jogo é o fluxo de antes (`LancarDiarias` ao encerrar).
- **Antecipada**: a diária nasce quando o convidado GANHA A VAGA, nunca na
  fila ou na espera — o banco faz, num gatilho (`sincronizar_diarias`), com a
  regra de vaga repetida em SQL (`convidados_com_vaga`, espelho de
  `distribuirVagas`). Perdeu a vaga antes do jogo: a diária é cancelada pelo
  sistema (`cancelada_por` nulo); voltou a ter vaga: a MESMA é reativada.
  Cancelamento à mão nunca é desfeito; jogo encerrado não muda mais. O link
  mostra o preço e o Pix copia e cola na hora, e nenhuma dívida.
- **Pagou e desistiu**: o dinheiro vira crédito. O administrador decide em
  Financeiro › Com crédito: deixa (a próxima diária já aparece paga) ou
  devolve (estorno do pagamento).
- ~~Dívida não impede confirmar~~ — **mudou em 16/11/2026 (migração 044)**:
  pagamento em ATRASO bloqueia a lista pelo link (ver "Bloqueio por
  pendência" abaixo).
- Pendência de antes do app entra como **cobrança avulsa**, com vencimento no
  passado.

**Cobrança no WhatsApp** (29/09/2026):

- **O Pix vai numa segunda mensagem, sozinho.** No WhatsApp não dá para
  copiar um pedaço de mensagem, e o link `wa.me` só preenche UMA mensagem —
  por isso são dois toques: "Cobrar" e depois "2ª mensagem: o código Pix".
- **A data das linhas é a da cobrança, não o vencimento**, na mensagem
  individual e na do grupo (`dataDaCobranca`).
- **Histórico de cobranças enviadas** (migração 020, tabela `lembretes`): uma
  linha cada vez que o WhatsApp é ABERTO para cobrar — o app não sabe se a
  pessoa apertou Enviar. Na nuvem, para um administrador ver o que o outro
  cobrou. O "Cobrar um por um" deixa de fora quem recebeu cobrança
  INDIVIDUAL há menos de 3 dias (com "incluir"); a do grupo não conta, porque
  o caminho comum é cobrar no grupo e depois mandar o Pix de cada um.
- **Confirmação de baixa**: ao registrar um pagamento, aparece NO PRÓPRIO CARTÃO a mensagem
  pronta com o que ele quitou, o que foi pago em parte e o que ainda falta
  (`mensagemDeRecibo`, na mesma ordem das mais antigas primeiro de
  `saldosPorJogador`). O estado fica no `Conteudo`, não no `Devedor`, porque
  quem quita tudo sai de `devedores` ao recarregar. Não abre o WhatsApp
  sozinho — depois de um `await` o navegador bloqueia a janela. Quem quitou
  tudo continua na lista, no mesmo lugar e marcado "Quitado", até enviar ou
  fechar (primeira versão mostrava no topo da lista, e sumia da vista).

**Cobrar no grupo escolhe o público** (pedido do Guilherme em 12/10/2026):
no Financeiro, o botão abre Mensalistas (a lista do mês, `mensagemDoMes`),
Convidados: todos os pendentes (`mensagemDosConvidados`, uma linha por
pessoa: 🎟️ nome — Jogo dia DD/MM e DD/MM — Total) e Convidados por jogo (as diárias em
aberto agrupadas pela referência = id do jogo, no texto de `mensagemDoDia`).
Na do jogo, quem pagou FICA na lista com ✅ (`listaDoJogo`, também no fim do
dia); na geral, quem pagou sai. Antes a mensagem dos mensalistas saía para todos. O fim do dia de jogo
(`CobrarODia`) continua indo direto para o dia.

**A lista do jogo pelo link** (migração 040, 12/10/2026): o convidado que
confirma o pagamento na aba Pagamento ganha "Mandar a lista do jogo DD/MM no
grupo", no texto de `mensagemDoDia` — todos os convidados do jogo, ✅ em quem
pagou ou confirmou (`guest_diarias_do_jogo`, até 3 jogos dos últimos 60 dias
em que a diária dele já está ok). Sem a 040 no banco, o botão só não aparece.

**Bloqueio por pendência** (migração 044, pedido do Guilherme em 16/11/2026,
tela aprovada por ele):

- Quem tem cobrança **vencida** não coloca o nome na lista pelo link (vou,
  fila, espera, aceitar a vaga do chamado, ser levado por mensalista). "Não
  vou" continua; quem já está na lista não sai. O administrador confirma
  qualquer um pelo app. Trava no banco (`conferir_pendencia`, chamada por
  `guest_set_attendance`, `guest_join`, `guest_add_player`).
- Vencida: mensalidade e avulsa no dia seguinte ao vencimento; a diária, N
  dias depois do jogo (`groups.diaria_prazo_dias`, padrão 3, em Ajustes ›
  Financeiro › Pagamento em atraso). `vencimento_efetivo` é a única regra.
- **"Já paguei" vale só para cobrança em dia** (`guest_informar_pendencias`
  ignora a atrasada). Atrasada: a pessoa fala com o administrador, que
  confere e dá baixa — só a baixa libera.
- O link mostra motivo, vencimento e valor de cada atraso, o total, o Pix com
  o valor e "Falar com o administrador" (WhatsApp de `groups.admin_whatsapp`,
  mensagem pronta). Isto substitui a regra da 033 de não mostrar valores:
  quem toca no nome de outro vê o atraso dele, aceito pelo Guilherme.
- Interruptor `groups.bloquear_devedor` (ligado). Sem a 044 no banco, nada
  trava e o cartão de Ajustes não aparece.
- A cobrança do jogo no grupo (`mensagemDoDia`, pelo Financeiro e pelo fim do
  dia) traz "Vencimento: DD/MM" (jogo + prazo) e o aviso de que quem estiver
  em atraso não entra na lista dos próximos jogos (pedido do Guilherme em
  16/11/2026). A lista que o convidado manda de volta pelo link não leva.

**Fase 2, pendente**: o atleta ver o que deve pelo link, o histórico
financeiro na ficha do jogador, relatório para exportar.

### Plano grátis e plano pago (fase 1: sem cobrança)

Decidido pelo Guilherme em 29/09/2026, migração 021. O plano é do GRUPO, quem
paga é o organizador, R$ 14,90/mês pelo Mercado Pago (fase 2, pendente). O
pago libera **Financeiro**, **mais de um administrador** e **mais de 20
mensalistas** (convidado nunca conta). Todo grupo nasce com **30 dias** do
pago; os que existiam ganharam os 30 dias a partir da migração; os do
Guilherme são **cortesia**. O modo profissional fica fora (`grupo_premium` devolve sim): o plano decidido é o da pelada.

**Quando acaba, nada se perde, só trava** — e quem trava é o banco:

- `can_manage_group` (a regra de EDITAR, que todas as políticas de escrita e
  os `salvar_*` já usavam) passou a exigir o plano do organizador; o dono
  edita sempre. As leituras usam `is_group_member` e não mudaram. O
  Financeiro lê por `e_admin_do_grupo`, porque o papel `jogador` também é
  membro e não pode ver dinheiro.
- Financeiro: gatilho antes de inserir em cobrancas, pagamentos, despesas e
  lembretes. A mensalidade e a diária antecipada, que o SISTEMA lança, somem
  em silêncio (`return null`) — erro ali quebraria a confirmação do
  convidado no link. Cancelar à mão também trava; o cancelamento do sistema
  (`cancelada_por` nulo) não.
- Convite de administrador e novo organizador: gatilho.
- Mensalista: gatilho recusa quem ENTRA na conta (cadastro, aprovação,
  reativação, virar mensalista). Quem já contava continua editável —
  `salvar_jogadores` faz insert-on-conflict, e o gatilho confere se o id já
  contava antes de recusar. Um grupo com 25 que perde o plano não perde
  ninguém.
- As três colunas do plano (`teste_ate`, `pago_ate`, `cortesia`) só
  mudam pelo SQL Editor ou pela Edge Function: o gatilho `proteger_plano`
  recusa quem entra como `anon`/`authenticated`, e força o teste padrão
  em grupo novo.
  Ele roda como `authenticated` (sem security definer, para enxergar
  `current_user`): toda função que ele chamar precisa de EXECUTE para
  `authenticated`. A 037 esqueceu isso e travou a criação de grupos até a
  045 (`vip_teste_da_conta()`, sempre da conta logada).

Na tela: Ajustes › Plano (`PlanoDoGrupo`); Financeiro vira só consulta;
Administradores troca o convite por um aviso; Atletas e a ficha avisam antes
do 21º (`avisoDeLimite`), porque o banco recusaria e a sincronização
travaria. O plano chega às telas por `usePlano`, preenchido pela rodada da
`SincronizacaoNuvem`; enquanto não se sabe, nada trava.

Limite conhecido: o organizador sem plano ainda consegue editar no aparelho,
e a edição não sobe. Ajustes › Plano avisa, mas as outras telas não.

### Plano liberado por comprovante Pix (migração 046, 10/12/2026)

Pedido do Guilherme, fluxo aprovado por ele. **Preços novos**: Amador R$ 19,90
por grupo (estende `pago_ate`); Profissional por CONTA, pela quantidade de
times profissionais do dono — 1 grupo R$ 29,90, até 3 R$ 49,90, mais de 3
R$ 69,90 (`FAIXAS_DO_PROFISSIONAL` em `lib/plano.ts`, `preco_do_plano` no
banco). **Um pagamento do Profissional estende o `vip_ate` de todos os times
do dono para a mesma data** (decisão do Guilherme).

- O dono paga pelo Pix da plataforma (`plataforma_config`, cadastrado na aba
  Pix do painel) e manda o comprovante em Ajustes › Plano (`PagarPorPix`).
  Arquivo no bucket privado `comprovantes`, pasta = id do grupo; o banco
  recalcula o valor. Um pendente por grupo: o novo substitui o anterior.
- O superadmin aprova ou recusa (com motivo) no **Painel da plataforma**
  (`/#/plataforma`, `PlataformaPage`; atalho em Ajustes só para ele). Aprovar
  soma 1 mês a partir do maior entre o vencimento e hoje.
- **Quem garante é o banco**: `plataforma_admins` não tem grant para o app;
  toda função do painel confere `e_superadmin()`; as que estendem o plano são
  security definer, e é por isso que o `proteger_plano` deixa passar. O
  superadmin entra por um insert no SQL Editor, nunca pelo repositório (é
  público).
- **Assinatura do Mercado Pago (038) fora da tela** até ser testada de ponta a
  ponta (decisão do Guilherme, 10/12/2026); `Assinar` continua no código.
- Sem a 046 no banco, o cartão de pagamento e o atalho do painel só não
  aparecem.
- **Cortesia e "Liberar 1 mês" sem comprovante** (migração 047): tocar num
  grupo na aba Grupos do painel. Liberar segue a mesma regra de aprovar e
  entra no histórico com `arquivo = 'manual'`.

### Fim do Grátis e contrato por administrador (migrações 048, 049 e 050, 10/12/2026)

Decisões do Guilherme. **O plano Grátis deixou de existir**: o app é pago,
com 30 dias de teste. Isto substitui a seção "Plano grátis e plano pago"
acima no que diz do grátis e do limite de 20 mensalistas.

- **Carência de 5 dias** (`carencia_do_plano()`, `CARENCIA_DIAS`): venceu,
  o grupo segue liberado com aviso por 5 dias; depois **trava**. Ninguém
  edita, nem o dono (`can_manage_group` agora exige o plano para todos), e
  os links não aceitam entrar na lista (`conferir_pendencia` recusa primeiro
  pelo plano; o link mostra o aviso por `guest_plano`). Nada se apaga.
- **O contrato é do ADMINISTRADOR (dono), não do grupo** (tabela
  `contratos`): Amador sim/não, **R$ 19,90 para todas as peladas, sem
  limite** (migração 050; `contratos.peladas` 0/1), + a faixa do
  Profissional (0, 1, até 3, mais de 3 → R$ 29,90/49,90/69,90;
  `preco_do_contrato`, `precoDoContrato`). Um Pix só, um vencimento só.
  `aplicar_contrato` estende `pago_ate` de todas as peladas e `vip_ate` dos
  times da faixa; nunca encurta uma data. **Quais times ficam** é escolha do
  dono (migração 054, `contratos.times_escolhidos`, `escolher_times_do_contrato`,
  "Quais times ficam no plano" em Ajustes › Assinatura): os escolhidos
  primeiro, depois os mais antigos, até a faixa (`times_cobertos`). Os de
  fora mantêm a data que têm e, vencida (+ carência), ficam só para consulta. Grupo além do contratado fica no teste e depois trava.
- **Ajustes › Assinatura** (era "Plano", pedido do Guilherme em 11/12/2026):
  plano contratado, valor, vencimento, dados do Pix, "Alterar plano" (a
  troca vale quando o comprovante do novo valor é aprovado) e, embaixo, o
  que cada plano inclui. O painel da plataforma é só do superadmin.
- O dono monta o contrato e manda o comprovante em Ajustes › Assinatura
  (`PagarPorPix`, `enviar_comprovante_conta`, plano `'conta'`, um pendente
  por conta). A aprovação soma 1 mês ao contrato.
- O painel lista por administrador (aba **Administradores**,
  `painel_contas`): editar contrato, liberar 1 mês sem comprovante e
  cortesia da conta inteira.
  Cada linha mostra o nome completo (perfil do Google), o e-mail com botão
  de e-mail, o WhatsApp de Ajustes (`groups.admin_whatsapp`) com botão, e o
  plano contratado com a situação ao lado (migração 051).

### Plano Grátis: divulgar vagas no site (migração 086, 25/12/2026)

Pedido do Guilherme: "penso no grátis somente divulgar vagas, onde aparece no
site, o atleta faz o login antes de se inscrever (...) após isso, recebe o
link para falar com o administrador no whatsapp. A confirmação no app será
pago". Substitui o "trava" da 048 **só na pelada**: grupo amador sem plano
(depois do teste ou da carência) cai no **Grátis**: o dono cria e edita jogos
e publica o jogo na busca do site, e só ("No gratuito não consegue ver nada
pelo app, somente consegue publicar"; "No gratuito toda a gestão é manual").
Ficam no Amador: ver os inscritos no app, Atletas, lista de
presença e confirmação no app (links /c e /v, vou/não vou, vagas, fila,
espera, o "Vou" do mensalista pelo site), pedido de vaga com aprovação e Pix,
Financeiro, mais de um administrador, sorteio, times no link, placar, nota do
convidado e logo. O time profissional vencido segue só consulta.

- Banco: `grupo_liberado(gid)` (pelada sempre; pro só com plano) entra em
  `can_manage_group`, `rede_jogos`, `rede_jogo` e `rede_pedir_vaga`;
  `conferir_pendencia` e `guest_plano` exigem `grupo_premium` (o link mostra
  o aviso da 048). Gatilhos sem erro (não quebram a sincronização):
  `attendance_a_do_plano` não guarda vou/não vou, `events_do_plano` não guarda
  sorteio, times nem `promover_em`, `matches_do_plano` não guarda partida. Com
  erro: placar pelo link, nota do convidado, logo.
- **Inscrição** (`pedidos_de_vaga.situacao = 'contato'`): no Grátis o pedido
  nasce assim (`pedido_do_plano` força e não deixa passar para aprovação,
  Pix ou lista). `rede_pedido_json` devolve `organizador` (nome e
  `groups.admin_whatsapp`) só no pedido da própria conta: o número nunca sai
  em `rede_jogo_json`, que só diz `soContato`. `rede_sou_mensalista` devolve
  nulo no Grátis (o mensalista se inscreve como todo mundo). Sem aviso no
  celular do organizador, e `rede_pedidos_do_jogo` devolve lista vazia sem o
  plano: quem se inscreve chama no WhatsApp.
- Site: "Quero jogar" › conta › ficha › "Me inscrever" › página do jogo com
  "Falar com o organizador" (WhatsApp com a mensagem pronta) e "Cancelar";
  sem "Quem vai" (no Grátis não há lista no app). Meus jogos: selo
  "Inscrito".
- App: `SituacaoDoPlano.edita`, `useEdita` e `useGratis`. Jogo no Grátis:
  cartão "Divulgação no site" (gestão manual), cartão travado "Inscritos,
  lista de presença, sorteio e placar" (`SoNoAmador`), Editar e Finalizar;
  outra `?etapa=` volta às etapas. `/sortear`, `/partida`, `/atleta`,
  `/atleta/novo` e `/jogador/:id` com `SoComPlano`; aviso na Agenda
  (`AvisoDoGratis`); Assinatura com o cartão Grátis. Página de vendas não
  mudou. A ficha do atleta e o destaque dos jogos perto dele são outra
  conversa (087).

### Ajustes do Grátis (migração 089, 25/12/2026)

Da jornada do administrador e do atleta no Grátis (relatório no projeto,
`timecerto/relatorios/jornada-plano-gratis-2026-12-25.md`); "sim" do
Guilherme às correções.

- **Jogo criado com o plano termina com o plano**: `jogo_premium(event)` no
  banco e `jogoHerdaPlano`/`useGratisNoJogo(jogo)` no app. Vale o jogo de
  pelada criado antes do fim do plano (vencimento + carência), ainda aberto,
  que começa até 7 dias depois desse fim: lista, links, sorteio, placar,
  pedidos com Pix e nota seguem até finalizar. Os gatilhos e funções da 086
  olham o jogo, não o grupo; os links /c e /v aceitam enquanto o grupo tem um
  jogo assim (`grupo_tem_jogo_do_plano`). `SoComPlano` libera o `/sortear`
  desse jogo (`state.jogoId`).
- **WhatsApp obrigatório no Grátis**: `rede_jogos`/`rede_jogo` só mostram o
  jogo do Grátis com `groups.admin_whatsapp`; `rede_pedir_vaga` recusa sem
  ele. No app, o cartão "Divulgação no site" (`DivulgacaoDoGratis` em
  `LinksDoJogo`) pede o número ali mesmo quando falta.
- **Divulgar no Grátis**: o mesmo cartão tem "Compartilhar no WhatsApp" (a
  imagem de divulgação com o link do site) e "Ver no site".
- Agenda avisa o fim do teste ou do pago 7 dias antes (antes só a Assinatura).
- Conversa pelo site no lugar do WhatsApp: feita na 090 (seção seguinte).

### Conversa pelo site no Grátis (migração 090, 25/12/2026)

Pedido do Guilherme ("as vezes a pessoa não quer divulgar seu whatsapp para
estranhos"), opção "Organizador escolhe". No cartão "Divulgação no site"
(`DivulgacaoDoGratis`) o organizador escolhe WhatsApp ou "Conversa no site"
(`groups.contato_site`, 'whatsapp' padrão / 'chat'). Com a conversa o número
não sai (`rede_pedido_json` manda `conversa` sem WhatsApp) e o jogo vai ao
site mesmo sem WhatsApp (`grupo_atende_no_site`). Uma conversa por pedido
'contato' em `mensagens_do_pedido` (sem grant; só `rede_conversa`, que marca
lidas, `rede_mandar_mensagem`, 30 por hora, e `rede_conversas_do_jogo`). Tela
única `/conversa/:pedido` (`ConversaPage`) para os dois lados; o banco decide
o lado pela conta; lê a cada 8 s. A inscrição com conversa já abre a conversa;
a página do jogo tem "Conversar" com as não lidas, Meus jogos o selo "Nova
mensagem" (`rede_jogo_json.porConversa` ajusta os textos). O organizador vê no
cartão só quem escreveu (o app segue sem a lista de inscritos). Mensagem do
atleta avisa no celular dos administradores (`/#/pedido/<jogo>?g=…&conversa=`).
Inscrição cancelada ou jogo de antes de ontem: só leitura. Sem a 090, o
cartão não mostra a escolha e tudo segue pelo WhatsApp.
No Grátis o formulário do jogo (`FormJogo`, `gratis` = `useGratisNoJogo`)
não tem "Só o grupo" (o jogo vai sempre ao site), nem "Tipo do jogo" (todo
jogo é avulso, "Valor por pessoa"), nem entrada e prazo do Pix (Guilherme,
25/12/2026: "publicação é apenas no site"; "Gratuito sempre precisa montar a
agenda e cobrar individual").
Sem mensalista nem convidado no Grátis (Guilherme, 25/12/2026: "todos os
atletas são iguais", "só faz a ponte"): o formulário não tem "Lista" (sem
lista de espera, sem vagas: o site mostra "Vagas abertas"); no site, com
`soContato`, o preço é "por pessoa" e o aviso e a fase de espera somem.

### Agenda do site (migração 091, 25/12/2026)

Visão do Guilherme para o Grátis: "não precisa criar um grupo, somente uma
agenda / grupo é para os assinantes". Qualquer conta publica um jogo avulso no
site (`/publicar`, `PublicarJogoPage`) e acompanha em `/minha-agenda`
(`MinhaAgendaPage`: inscritos, conversas, editar, finalizar, cancelar). Por
baixo é um grupo marcado `groups.so_agenda` (sem teste, sempre Grátis),
escondido de `meusGrupos` e de `findMyGroup`, mexido só por
`rede_minha_agenda`, `rede_salvar_jogo_da_agenda` e
`rede_fechar_jogo_da_agenda`. Quem administra grupo também publica ali, e o
jogo nunca cai num grupo dele. Depois do jogo, quem não tem grupo vê o convite
do Amador (30 dias), que leva a `/grupos/novo`: grupo novo, do zero ("o que
ficou no grátis não precisa guardar").
- **Topo do site**: "Meus grupos" só para quem administra um grupo ou está no
  cadastro de um como atleta (`players.user_id`); sem grupo, "Agendar". O
  resumo fica no aparelho (`lib/rede/resumoDaConta.ts`), atualizado por
  `lerMinhaAgenda`. `/meus-grupos` (`MeusGruposDoSitePage`) separa "Que eu
  administro" (abre no app) e "Em que eu jogo", com "Criar jogo" (no grupo,
  `/amador?novo=1`, ou avulso).
- **Meus jogos**: "Criar jogo sem grupo" (assinante) ou "Criar jogo"
  (atleta), e "Jogos que publiquei".
- **Meus jogos é a tela central da conta** (Guilherme, 25/12/2026): "Entrar"
  sem destino leva a ela (conta nova depois da ficha, conta antiga direto),
  com Buscar jogos, Criar jogo, Jogos que criei, Meus próximos jogos (inscritos e os que organizo, "Você organiza"),
  Editar meu perfil e Sair. O topo do site sem conta mostra só "Entrar".
- **Barra de baixo do Grátis** (Guilherme, 26/12/2026: "para o gratuito, gostaria que tivesse os botões no rodapé"): `BarraDaConta` em `Pagina` (`components/rede/Rede.tsx`), só no celular, com conta: Buscar (`/jogos/filtros`, `FiltrosRedePage`: os filtros numa página com a barra, Guilherme 26/12/2026: "precisa ser uma página com o menu"; antes uma folha sobre a lista, e `?filtros=1` redireciona), Inscritos (`/meus-jogos`), Criar jogo (`/publicar`), Criados (`/minha-agenda`) e Perfil. Fica embaixo do rodapé da página quando ele existe; some em `/j/:id/...`, na ficha nova e em excluir conta. Com grupo (escolha do Guilherme, "Barra com Meus grupos"), o 4º botão é Meus grupos (`/meus-grupos`, que leva ao app e à Minha agenda). Depois (Guilherme, 26/12/2026): Buscar, **Agenda** (`/meus-jogos`: os jogos em que se inscreveu e os que organiza, "Você organiza"), Criar jogo, **Meus jogos** (`/minha-agenda`, os criados, com a gestão) e **Perfil** (`/perfil`, `PerfilRedePage`: jogos/vitórias/derrotas da 095, Editar meu perfil, planos e Sair; a bolinha do topo leva a ele). Depois (mesmo dia): o 4º é **Grupos** para todos (`/meus-grupos`: os que administra e os em que joga, e o link para Meus jogos/`/minha-agenda`); a Agenda e Meus jogos sem botões de criar/buscar e sem Jogos feitos; cartões com vagas, quantos vão, inscritos, "N para confirmar" (`faltamConfirmar`) e mensagens novas; os avisos no celular da agenda (`AvisosDoAdmin`) ficam no Perfil. No computador (lg) os mesmos atalhos vão no topo (`TopoDaRede`). Depois (Guilherme: "Meus jogos não existe mais, está tudo na agenda"): `/minha-agenda` redireciona para `/meus-jogos` (os avisos antigos apontam para lá), o convite do Amador (`ConviteDoAmador`) aparece na Agenda e o rodapé do jogo do organizador da agenda só diz "Você organiza este jogo" (as ações estão no cartão "Seu jogo"). `MinhaAgendaPage` ficou sem rota. Ordem final (Guilherme, 26/12/2026: "a ordem do menu não tem uma sequência lógica"): Buscar, Criar jogo, Agenda, Grupos, Perfil (achar ou criar, acompanhar, grupos, perfil), na barra e no topo do computador. Depois (Guilherme, 26/12/2026: "na agenda colocar botão novo jogo"; "tirar do menu criar jogo"): a barra e o topo são Grupos, Buscar, Agenda, Perfil ("grupo vai para frente"), e o "+ Novo jogo" (`/publicar`) fica no alto da Agenda (`MeusJogosPage`); `/publicar` acende a Agenda. **Vou/Não vou na Agenda** (migração 100, Guilherme: "essa opção de vou / não vou do jogo pode ficar na agenda"): a seção "Nos seus grupos" (`JogosDosMeusGrupos`) lista os próximos jogos dos grupos em que a conta é mensalista (`rede_jogos_dos_meus_grupos`, só com o plano, sem nomes, só quantos vão) e responde por `rede_mensalista_responder` (074, mesmas regras do link: lista fechada vira espera). Esses jogos saem de "Outros jogos". Sem a 100, a seção não aparece. Depois (Guilherme, 26/12/2026: "tire o botão vou não vou, e coloque dentro quando clicar"; "quando for administrador, deve mostrar botão editar"): o cartão só informa e abre `/agenda/jogo/:id` (`JogoDoMeuGrupoPage`), com Vou/Não vou para o mensalista e "Editar" para o administrador, que vai a `/pedido/<evento>?g=<grupo>&etapa=editar` (`AbrirPedidoPage` entra no grupo e abre o Editar do jogo no app). A migração 101 refaz `rede_jogos_dos_meus_grupos` com os jogos dos grupos amadores que a conta administra (`e_admin_do_grupo`), `grupoId`, `admin` e `eu` nulo para quem não é mensalista; sem a 101, só os do mensalista.
- **Conta sem grupo no app** (`/modo`): não vai mais sozinha ao cadastro do
  grupo; mostra "Procurar jogos" e o convite. Vendas e planos usam
  `/entrar?volta=/grupos/novo`.

### Times e placar na agenda (migração 095, 25/12/2026)

Guilherme: no Grátis não há avaliação; "quantidade de jogos, ganhos e perdas
com base no placar do jogo que é pedido ao finalizar" (opção "Times e
placar"). Em `/minha-agenda`, "Finalizar o jogo" abre `FinalizarComPlacar`:
inscritos e o organizador (`rede_jogadores_do_jogo_da_agenda`) vão a A ou B,
placar, e `rede_finalizar_com_placar` grava `events.resultado` e encerra;
"Finalizar sem placar" segue o fechar de antes. Meus jogos mostra jogos,
vitórias e derrotas de `rede_meu_retrospecto`. Sem a 095, "—" e o finalizar
antigo. O topo do site não tem mais "Agendar" (só "Meus grupos" com grupo);
a aba Início do app e o app instalado do assinante abrem `/meus-grupos`.

**Confirmar inscritos na página do jogo** (migração 097, Guilherme: "confirmar
e conversar deve ser na tela do jogo"): para o dono da agenda, `/j/:id`
mostra `InscritosDoJogo` (`rede_inscritos_do_jogo`) com "Confirmar"/"Desfazer"
(`rede_confirmar_inscrito`, `pedidos_de_vaga.confirmado_em`; a situação segue
'contato') e o botão da conversa. O atleta vê "Confirmado pelo organizador"
(`rede_pedido_json.confirmadoEm`). Sem a 097, o cartão não aparece. **Quantos vão no site** (migração 099, Guilherme: "No site não está atualizado os que vão"): no Grátis o cartão e a página contam o organizador da agenda e os inscritos confirmados (só iniciais); inscrito sem confirmar não conta. Sem a 099, "0 vão". O dono aparece primeiro como "Organizador · você", sem confirmar nem conversa, e o banco recusa que ele se inscreva no próprio jogo (098, gatilho `pedido_do_dono_da_agenda`; as inscrições dele que já existiam foram canceladas). **Uma página só por jogo** (Guilherme: "tem 2 páginas de jogos"): em `/minha-agenda` cada próximo jogo é uma linha que abre `/j/:id`; Lotou, Editar, Finalizar com placar e Cancelar ficam no cartão "Seu jogo" da página do jogo (`GerenciarJogoDaAgenda` → `AcoesDoJogoDaAgenda`). A
conversa mostra "Você" ou o nome do outro lado em cada sequência; o nome da
agenda segue o nome da ficha (096).

### Ajustes da agenda do site (migração 093, 25/12/2026)

Guilherme: "Pode fazer tudo" (lista do que faltava no Grátis).
- **Avisos no celular na agenda**: "Minha agenda" tem o cartão `AvisosDoAdmin`
  com `grupoId` = a agenda (`rede_minha_agenda` devolve `agenda.id`).
  Inscrição nova (`aviso_do_pedido`, só `so_agenda`) e mensagem do atleta
  avisam; o gatilho `avisos_da_agenda` troca o endereço do app pelo do site
  (`/minha-agenda` ou `/conversa/<pedido>`).
- **Lotou**: "Lotou: parar as inscrições"/"Reabrir as inscrições" no cartão
  do jogo (`rede_lotar_jogo_da_agenda`, grava `events.list_closed`). O gatilho
  `pedido_no_jogo_lotado` recusa inscrição nova; no site `livres()` dá 0 com
  `soContato` e `listaFechada` ("Lotado"). Quem já está continua.
- **Convite do Amador como aviso**: uma vez por agenda, no primeiro jogo
  finalizado, para quem não administra grupo (`convite_do_amador`).
- **A agenda nunca ganha plano**: `groups_agenda_sem_plano` zera `pago_ate`,
  `teste_ate` e `cortesia` (o `aplicar_contrato` estendia).
- **Página do jogo aberta**: `/j/:id` sem `ExigeFicha`; a conta e a ficha são
  pedidas no "Quero jogar" (`/j/:id/vaga`).
- **Organizador no próprio jogo**: pelo resumo da conta (`jogosDaAgenda`,
  `gruposQueAdministro`, de `lerMinhaAgenda`), o rodapé vira "Você organiza
  este jogo" com "Ver inscritos e conversas" (agenda) ou "Abrir o grupo no
  app"; sem "Tirar dúvida".
Sem a 093, o botão "Lotou" e o cartão de avisos não aparecem.

### Excluir a conta pelo perfil (migração 092, 25/12/2026)

Pedido do Guilherme: "um botão dentro do perfil de excluir perfil". No fim do
"Editar meu perfil" do site (`Perfil` com `onExcluir`, só com a nuvem),
"Excluir minha conta" abre `/rede/excluir-conta` (`ExcluirContaPage`): mostra
o que é apagado e o que fica (`o_que_some_com_a_conta`), pede o "Entendi" e
chama `excluir_minha_conta`, que apaga a conta em `auth.users` (o resto sai
pelas chaves em cascade: ficha `atletas`, pedidos e conversas, administração
de grupos dos outros, avisos). Regras: conta DONA de grupo de verdade não é
excluída (o grupo iria junto, `groups.owner_id` em cascade), nem o
superadmin, nem quem tem Pix em `conferir`; a agenda do site (`so_agenda`)
vai junto; inscrição confirmada pelo site em jogo futuro vira "não vou"
antes; o cadastro nos grupos dos outros fica (presenças e pagamentos), só sem
`user_id` e `conta_email`. Depois, o aparelho é limpo (`timecerto:*` e
`sb-*`) e o mesmo e-mail entra de novo do zero. Sem a 092, a tela avisa.

### Jornada do administrador de vôlei (11/12/2026)

Correções pedidas pelo Guilherme depois de uma jornada completa como
administrador de vôlei amador (relatório no projeto).

- **Mensalidade não nasce vencida** (migração 052): nascendo depois do dia de
  vencimento do mês, vence 5 dias depois de nascer. Antes, ligar o financeiro
  num dia 11 com vencimento 10 bloqueava a turma inteira no dia seguinte.
- **Cobrança em atraso pede comprovante**: a mensagem individual e a da
  mensalidade vencida não mandam mais "confirmar no link" (o link recusa
  "Já paguei" em atraso, 044). O Financeiro avisa quando o bloqueio está
  ligado e falta o WhatsApp do administrador.
- **Primeiro grupo logo depois do login** (`HomePage`): conta sem grupo vê o
  formulário com tipo, esporte e nome. A escolha da página de vendas vem
  marcada (`lib/interesse.ts`, vôlei). O esporte vai para `useAppStore.sport`
  e `groups.sport`, e com ele as posições e as vagas. Sem grupo, Agenda,
  Financeiro e Ajustes › Grupo mostram "Criar o grupo" (`CriarGrupoAviso`).
- **Exceção ao congelamento do vôlei, só no amador** (decisão do Guilherme):
  o resultado do sorteio mostra a posição e deixa trocar dois jogadores de
  times diferentes (`trocarJogadores` em `lib/draw.ts`, id novo para
  republicar); partida sem escalação começa em "Só placar"; o resumo só lê
  "de onde vieram os pontos" com pelo menos metade dos pontos detalhada
  (`parteDetalhada`). O profissional e o PDF não mudaram.
- Link do jogador: depois de se identificar, Confirmados vêm antes de
  "A confirmar"; na fila, "Estou na fila"/"Sair da fila"; com vagas
  esgotadas, "Entrar na fila". Jogo novo repete horário e local do último,
  uma semana depois. Filtros da Agenda só com 5 jogos ou mais.

### Navegação, onda 1 (11/12/2026)

Da análise de navegação pedida pelo Guilherme (relatório no projeto). Só
amador; o profissional e as telas congeladas do vôlei não mudaram.

- **Vocabulário**: "dia de jogo" é o evento com lista; "partida" é o placar.
  O botão do alto da Agenda e a tela de histórico viraram "Histórico"; a
  sub-aba do dia de jogo, "Partidas"; "Jogo direto" virou "Partida rápida"
  (embaixo do "Novo dia de jogo", que ocupa a largura toda: lado a lado
  estourava os 390 px).
- **Área de toque de 44 px** com a classe `.toque` (index.css): aumenta só a
  área clicável, não o desenho. Usada nas setas de voltar, lápis, atualizar e
  apagar. "Nova cobrança", "Nova despesa", "Anteriores" e "Reabrir a lista"
  ganharam altura de botão; "Reabrir a lista" é um botão com contorno, longe
  dos convites (a confirmação continua).
- Estrelas do cadastro rápido de Atletas com 24 px. No menu lateral o nome do
  grupo quebra em até duas linhas. O link do jogador diz que os times
  aparecem quando o organizador "publicar".

### Navegação, onda 2 (11/12/2026)

Mesma análise, aprovada pelo Guilherme ("pode seguir"). Só amador.

- **Grupo no cabeçalho no celular** (`GrupoNoCabecalho` em
  `TrocaDeGrupo.tsx`): o nome do grupo, tocável, acima do título de Agenda,
  Atletas, Financeiro e Ajustes; abre a mesma lista de grupos. A faixa em cima
  da barra de abas sai do celular no amador (`data-tabbar-grupo` só no
  profissional): o rodapé fixo da página do jogo caiu de 182 para 146 px. No
  profissional e no menu lateral (md+) a faixa continua.
- **Dia de jogo com a lista fechada**: os convites ("Convidar para o jogo",
  "Mandar a lista no grupo", "Reabrir a lista") recolhem atrás da linha
  "Lista fechada · Convites e lista". A "Vaga aberta" da espera continua
  sempre à vista. A ação do momento segue no rodapé.
- **Atletas**: o cadastro rápido abre por "+ Adicionar" no cabeçalho e fecha
  no X; grupo sem atletas já o vê aberto.
- **Financeiro**: "Recebi" na linha fechada de cada devedor (abre o mesmo
  formulário de pagamento). No computador (xl), cobranças à esquerda e mês,
  caixa, crédito, recebimentos e despesas à direita; no celular a ordem não
  mudou.
- **Agenda no computador**: ~~o próximo dia ocupa a linha inteira da grade~~ — desde 22/12/2026 todos os cartões têm o mesmo tamanho (pedido do Guilherme). Na fase só dos mensalistas o cartão mostra as vagas que sobram (antes dizia "Lista cheia").

### Navegação, onda 3 (11/12/2026) — exceção do vôlei, só amador

Liberada pelo Guilherme ("Pode"). O profissional e o scout pelo link não
mudaram.

- **Resultado do sorteio, um botão principal por vez**: no rodapé, antes de
  publicar, "Placar" (secundário) + "Publicar e mandar" (abre o WhatsApp com
  os times ANTES do await e publica no link); publicado, ou sem link (partida
  rápida, jogo que não é o próximo), o rodapé vira "Começar o placar". No
  corpo: "Copiar o texto", "Só publicar no link" e "Mandar de novo no
  WhatsApp". "Refazer" com times já no link pede confirmação.
- **Placar do amador**: "Finalizar" saiu do lado do "Desfazer" (que agora
  ocupa o rodapé inteiro) e foi para o alto, junto dos ícones. Abre uma folha
  do app com o placar ("Continuar marcando" em destaque). Antes não havia
  confirmação nenhuma. Com o set terminado, "Próximo set" e "Finalizar jogo"
  continuam lado a lado no rodapé, como antes.

### Passo a passo do dia de jogo (13/12/2026) — amador

Pedido do Guilherme ("tem botões que estão escondidos"), aprovado com prints.
Com o dia ABERTO, no amador, as abas (Confirmados, Times, Partidas,
Estatística) dão lugar a 5 etapas em sequência (`components/jogo/Etapa.tsx`,
`PassoAPasso` em `JogoPage`): Lista de presença, Sorteio dos times, Times no
WhatsApp (opcional, só no próximo jogo com conta), Jogos (partidas, estatística
do dia, partida rápida) e Encerrar o dia. Feita = ✓ e recolhida; a da vez
abre sozinha. **O rodapé segue a etapa, não a aba** — antes, depois do
sorteio a aba Confirmados mostrava "Sortear de novo" e o "Começar jogo" só
aparecia em Times. Sequência: "Fechar a lista e sortear" → "Placar" +
"Publicar e mandar" (publica daqui mesmo, WhatsApp antes do await) →
"Começar o 1º jogo" → "Próximo jogo, mesmos times" (Encerrar fica na etapa
5). Encerrado/cancelado e o profissional seguem com as abas.
**Placar do amador** (exceção do vôlei, aprovada): o X do canto, que
descartava a partida, virou "← Dia" (volta ao dia com o jogo em andamento);
descartar foi para a folha do Finalizar. O profissional mantém o X. Depois (pedido do Guilherme, 13/12/2026: "melhorar cabeçalho, botão finalizar e aumentar mais e menos"), só no placar do amador no app (`amadorApp` = não profissional e não link): cabeçalho em duas linhas — "← Dia" com contorno, link, ajustes e "Finalizar" cheio em laranja; embaixo, a faixa "1º SET · Sets 0 × 0 · até 25" — e + e − com 64 px de altura, ícone de 32 e fundo próprio. Depois (mesmo dia): a faixa do topo começa com "Nº jogo do dia · começou às HH:MM" (conta as partidas encerradas do dia + 1; sem dia, "Partida rápida"; hora de `live.date`) e o número do placar é bem maior (7,5rem), com o nome do time em 18 px. Depois (mesmo dia): o "Finalizar" do alto virou "Fim de jogo", botão cheio embaixo do "Desfazer" (abre a mesma confirmação), e no alto ficou só "← Dia" e a engrenagem "Ajustes", que reúne detalhe do scout, "Set até" e "Passar o placar para um link" (o ícone de link saiu do cabeçalho do amador). O profissional e o scout pelo link não mudaram.
**Cada etapa tem a própria página** (pedido do Guilherme no mesmo dia): a
página do dia lista as etapas como cartões; o toque abre `/jogo/:id?etapa=`
(`lista`, `confirmar`, `sorteio`, `jogos`, `encerrar`) com só o conteúdo dela
e o voltar do celular volta às etapas. Depois (mesmo dia): são 4 etapas — os
times no WhatsApp ficaram dentro do Sorteio; a Lista mostra só os nomes
(`Confirmados` com `resumo`: duas listas corridas `ListaCorrida`, Confirmados e Espera — chamados, fila e espera em ordem, com etiqueta da situação —, com os ícones M e 🎟️; os links do WhatsApp ficam embaixo das listas, com um botão só: "Convidar para o jogo" (convite) com a lista vazia, "Compartilhar a lista" (texto da lista com o link) quando alguém já está nela; no alto, o seletor "Lista de espera" substitui o "Promover agora": ligado, convidados esperam (fase mensalistas da 028; sem data marcada, `promoverEm` = início do jogo); desligado, `promoverEm` nulo e vale a regra de sempre — desligar não grava `promovidoEm`, que o banco não deixa desfazer. O cabeçalho do dia no amador é um cartão com nome do grupo, status, dia e hora e local) e "Confirmar manualmente" abre outra tela
(`?etapa=confirmar`, a lista que se toca, com busca, ausentes e avulso); o
lápis do amador virou o botão "Editar" dentro do cartão do cabeçalho, ao lado do local (sem cartão "Editar jogo" nas etapas), que abre `?etapa=editar` (formulário e Cancelar o dia; o Encerrar saiu dali). **Encerrar o dia** é sempre um cartão aberto da lista de etapas (só apagado com jogo em andamento) e a página dele escolhe "Encerrar e cobrar a diária" ou "Encerrar sem cobrar" (`encerrarODia(cobrar)`; sem cobrar, a diária pode ser lançada depois no dia encerrado) (o profissional segue no lápis). O rodapé só aparece na página da
etapa a que a ação pertence (`Rodape.etapas`). Na página do dia (lista de etapas), "Placar" + "Publicar e mandar" não aparecem: ficaram na etapa Sorteio e depois saíram do rodapé dela também (pedido do Guilherme, 13/12/2026): publicar é o botão do cartão "Times no WhatsApp", sempre visível, e o placar começa na etapa Jogos. A etapa Sorteio mostra cada time com nível médio e, por jogador, nome, posição e nível em estrelas (do cadastro atual; sem ele, da foto do sorteio). "Fechar times" (13/12/2026) trava os times: some "Trocar manualmente" e "Sortear de novo", aparece "Times fechados" com o botão "Reabrir sorteio"; a marca é `DrawResult.fechadoEm`, que viaja dentro de `events.sorteio` (sem migração; a ida e volta da nuvem em `sorteioParaNuvem`/`sorteioDaNuvem` leva o campo, que antes se perdia e destravava os times). Sorteio novo nasce aberto. **Dia de jogo × jogo** (pedido do Guilherme, 13/12/2026: "não tem onde criar um novo jogo no dia"): o dia de jogo tem vários jogos, e cada jogo é um placar (`Match`). A etapa se chama "Jogos do dia": lista os jogos já feitos, depois os jogos do sorteio que faltam (todos contra todos; com 3+ times, numa ordem sorteada a partir do id do sorteio — `ordemDosConfrontos`/`jogosQueFaltam` em `lib/diaDeJogo.ts`, sem guardar nada, evitando o mesmo time duas vezes seguidas; o primeiro em destaque com "Começar"; terminada a rodada, começa outra na mesma ordem; com jogo em andamento ficam como "a seguir"), e o botão "+ Novo jogo" (`FolhaNovoJogo`), que oferece cada confronto do sorteio (todos os pares, para 3+ times; `comecarPartida(ia, ib)`), "Sortear outros times" (escondido com os times fechados) e "Montar os times à mão" (a partida rápida do dia). Nessa página o rodapé só aparece para continuar um jogo em andamento. **Jogo finalizado** (pedido do Guilherme, 13/12/2026: "deveria aparecer como finalizado"): no amador, "Fim de jogo" em 0 × 0 também grava a partida (`finishMatch` com `guardarSemPontos`; antes ela sumia e o confronto voltava como "Começar"). A linha do jogo feito mostra o placar (pontos com 1 set, senão sets) e "✓ Finalizado"; tocar abre `FolhaPartidaFinalizada` com "Reabrir e continuar o jogo" (`reabrirPartida`, bloqueado com outro jogo no placar) e "Ver o resumo". A partida reaberta fica no histórico enquanto está ao vivo (a nuvem não a vê sumir) e o novo "Fim de jogo" a substitui pelo id, mantendo `remoteId`. **No profissional também** (pedido do Guilherme, 13/12/2026: "as mesmas mudanças da agenda no profissional… não retire nada"): com o jogo aberto, cartão no cabeçalho (grupo, tipo de jogo · Convocação/Convite, status, dia, local, "Editar") e etapas com página própria, sem sorteio (`tituloDaEtapa`). Convocação: Convocação (convocar, "Enviar convocação", listas Confirmados e A confirmar, "Confirmar manualmente") › Finalizar convocação (`?etapa=finalizar`: camisas, "Ver ou mudar"; a folha `FinalizarConvocacaoSheet` é a de antes) › Escalar (abre a escalação direto; só depois de finalizar) › Partida (`?etapa=jogos`: em andamento, lista com placar, toque abre o resumo, "Escalar e começar") › Encerrar o jogo (sem cobrar diária). Convite: Lista de presença › Escalar › Partida › Encerrar. "São 2 botões, um escalar e outro partida" (Guilherme). Rodapé: "Finalizar convocação"/"Escalar e começar" na lista de etapas e nas páginas Convocação/Confirmar/Finalizar. **Placar do profissional igual ao do amador** (pedido do Guilherme com print, 13/12/2026): `amadorApp` virou `!link` — "← Jogo", engrenagem Ajustes (scout, set até, link), faixa "Nª partida do jogo · começou às", número 7,5rem, +/− de 64 px, "Fim da partida" embaixo do Desfazer com a folha de confirmação e o descartar (o X saiu). **Reabrir partida no profissional** (Guilherme, 13/12/2026: "caso aperte o botão de finalizar por engano"): a partida encerrada guarda `Match.escalacao` (sistema, líbero, levantador, time da casa) e `Match.scout`; `reabrirPartida` refaz o `live.pro` com as camisas, e o "Fim da partida" em 0 × 0 também grava, nos dois modos. Tocar na partida da etapa Partida abre a mesma `FolhaPartidaFinalizada` ("Reabrir e continuar a partida", "Ver o resumo"); partida antiga sem escalação guardada não reabre. **Placar com a quadra** (print do Guilherme: o número cortava os nomes): com o `CourtPanel` na tela, cada time é uma linha só, − à esquerda, nome e número no meio, + à direita; o número mede a altura que sobra no cartão (`containerType: size`, `min(92cqh, 62cqw, 7.5rem)`), porque no celular do Guilherme, antes do 1º ponto, a quadra é mais alta e o número cortava nome e saque. A numeração "Nª partida" conta só as que começaram antes (a reaberta não vira a seguinte). Prints em mockups/passo-a-passo/profissional. **Mais espaço para o placar** (Guilherme, 13/12/2026, os dois modos no app): cabeçalho numa linha só ("← Jogo/Dia", "1º SET · Sets 0×0" com "até 25 · começou às" embaixo, engrenagem só ícone); no profissional o topo não numera a partida ("vôlei é set"); "Desfazer" e "Fim da partida/de jogo" lado a lado; com a quadra, − e + numa faixa embaixo do cartão e o número na largura toda (`min(95cqh, 62cqw, 11rem)`); Escalar com partida de OUTRO jogo no placar abre `FolhaOutraNoPlacar` (qual jogo e placar, "Encerrar aquela e escalar este jogo", "Ir para aquela partida"); a faixa dos últimos pontos saiu do placar no app (fica no link); sem a quadra, número `min(8.5rem, 33vw)`. **O sorteio é rascunho**:
`/sortear` não grava; o resultado mostra "Times (não salvos)" com "Voltar
sem salvar" e "Salvar" (também depois de "Refazer" ou de trocar dois
jogadores); só o "Salvar" troca `Jogo.sorteio`.

### Amador no modelo do profissional (14/12/2026)

Pedido do Guilherme: "levar do profissional para o amador o menu de agenda".
No amador o jogo não tem tipo (só "Novo jogo": data, hora, local com Maps,
vagas, diária). Com o jogo aberto, as etapas são **Convite** (`?etapa=lista`:
a contagem, a Lista de espera, os links do WhatsApp e "Ver as confirmações")
› **Confirmação** (`?etapa=confirmar`, a lista que se toca) › **Sorteio** ›
**Partida** (`?etapa=jogos`; "+ Nova partida", e "Finalizar o jogo" com
"Finalizar e cobrar a diária"/"Finalizar sem cobrar", confirmado na página)
› **Estatística** (`?etapa=estatistica`, a mesma página do pro). O cartão
Encerrar saiu da lista; a página `?etapa=encerrar` e o "Encerrar e cobrar"
da Agenda para o dia esquecido continuam. Placar do amador (liberado pelo
Guilherme): o topo mostra "Time A × Time B · até 25 · HH:MM" no lugar de
"Nº jogo do dia", e o voltar diz "← Jogo". O cabeçalho do amador é maior
(set 20 px, times e hora 15 px) e o botão de baixo é "Fim da partida", com
a folha "Encerrar a partida agora?" e "Descartar esta partida", como no pro.
**Confirmação do amador** (pedidos do Guilherme, 14/12/2026): a página
mostra só quem está na lista (`Confirmados` com `secao="lista"`), com
"Compartilhar a lista" (`CompartilharALista` em `LinksDoJogo`), "Adicionar
atleta" e "Fechar a lista"/"Reabrir a lista" (`FecharALista`, grava
`list_closed` na hora). "Adicionar atleta" abre `?etapa=adicionar`
(`secao="ausentes"`: busca, ausentes com filtro e "Adicionar avulso"). O
"Fechar a lista sem sortear" saiu do Convite.
**Sem mínimo para sortear** (pedido do Guilherme, 15/12/2026: "o
administrador define quantas pessoas tem"): o "Sortear" e o cartão Sorteio
aparecem com 1 confirmado ou com a lista fechada; o mínimo de 4 saiu.
Sem sorteio, tocar no cartão Sorteio vai direto a "Configurar sorteio"
(`/sortear`), como o botão do rodapé; a página `?etapa=sorteio` só abre com
times.
**Cartão da partida** (pedido do Guilherme, 15/12/2026: "poderia ser maior o
card do jogo"): na página Partida, cada confronto que falta é um cartão com
"Nª partida · próxima", os times em 18 px com bolinha de 14 px e um botão
"Começar" na largura toda (cheio no próximo, secundário nos outros); as
partidas feitas também cresceram. Depois (mesmo dia, "os 3 podem ficar do
mesmo tamanho"): em andamento, finalizada e a fazer usam o mesmo
`CartaoDaPartida` (fim de `JogoPage`), em ordem: feitas, em andamento,
próximas; o cartão em andamento leva ao placar (o "Continuar o jogo" segue
no rodapé).
Depois (mesmo dia, "era para tirar apenas o botão começar"): todos os
confrontos que faltam aparecem, mas só o PRÓXIMO tem "Começar"; os outros
ficam como "a seguir", sem botão, e ganham o "Começar" quando a anterior é
finalizada. Com partida em andamento, nenhum tem botão.
**"+ Nova partida" põe uma partida na fila** (Guilherme, 15/12/2026: "não
deve mostrar os jogos criados"; "deveria ter salvar, para colocar a nova
partida na lista"): a `FolhaNovoJogo` mostra os times do sorteio para tocar
(dois no máximo; com 2 times já vêm marcados) e "Salvar A × B"; embaixo,
"Sortear outros times" e "Montar os times à mão". O "Sortear outros times" vai
ao `/sortear` com `paraPartida: true` (sorteia mesmo com partida feita) e o
resultado ("Times da nova partida", Refazer e troca liberados, escolha dos 2
com 3+) tem "Salvar", que NÃO troca os times do jogo. Nos dois casos a partida
vira `DrawResult.extras` (viaja em `events.sorteio`, sem migração) e entra no
fim da fila da página Partida, depois dos confrontos que faltam na rodada (se
a rodada acabou de virar, antes da nova). O "Começar" só aparece na vez dela;
ao começar sai de `extras` e a partida leva `drawId: "extra:<id>"`, que a
deixa fora da contagem dos confrontos do sorteio e do quem ganha fica.
**Sorteio da nova partida e começar fora da ordem** (Guilherme, 15/12/2026):
o "Sortear outros times" evita as cores já usadas no jogo (`coresDoJogo`,
4º parâmetro de `drawTeams`; só repete cor quando as 8 acabam). Com 3+ times o
resultado lista todos os confrontos marcados ("Quais partidas criar?") e
"Salvar N partidas" põe cada um na fila. Na página Partida o "Começar" do
próximo é só sugestão: tocar em qualquer partida "a seguir" abre
`FolhaComecarDaFila` ("Começar esta partida"; nas partidas a mais, também
"Tirar da fila"). Com partida em andamento, nada começa.
**Torneio com chaves** (pedido do Guilherme, 15/12/2026: "6 times e quero
fazer 2 chaves"): com 4+ times, "Como os times se enfrentam" tem "Chaves e
mata-mata" (`DrawResult.formato = 'chaves'` e `DrawResult.chaves` com os ids dos
times de cada chave, quantos passam e 3º lugar; viaja em `events.sorteio`, sem
migração). Regras em `lib/chaves.ts`: duas chaves montadas em serpentina pelo
nível (`montarChaves`, troca à mão no `EditorDeChaves`), todos contra todos
dentro da chave, fila intercalando A e B; classificação por vitórias, saldo de
sets, saldo de pontos e confronto direto; passam 2 = semifinais cruzadas
(1º A × 2º B, 1º B × 2º A), 3º lugar opcional e final; passa 1 = final direto.
Cada partida leva a marca em `drawId` (`chave:A`, `mata:semi1`, `mata:final`…),
e é dela que a tabela sai. Página `?etapa=classificacao` (botão no alto da
Partida) com as chaves, o mata-mata e o pódio. No profissional (a fazer): só
amistoso e campeonato PRÓPRIO; campeonato externo não depende do técnico.
**Depois de finalizar a partida** (bug do Guilherme, 15/12/2026: "voltou
para o menu"): o placar e o resumo levam à página Partida (`?etapa=jogos`);
o resumo troca "Novo jogo? Mesmos times" por "Ir para a próxima partida"
(com 3+ times, "mesmos times" era o confronto errado). No passo a passo do
amador, o rodapé "Próximo jogo, mesmos times" saiu: a próxima começa pelo
cartão.
**Finalizar o jogo no menu e Estatística só com scout** (pedidos do
Guilherme, 15/12/2026): no amador, "Finalizar o jogo" saiu da página
Partida e virou o último cartão das etapas, que abre `?etapa=encerrar`
("Finalizar e cobrar a diária"/"Finalizar sem cobrar"; apagado com partida
em andamento). O cartão Estatística só aparece quando alguma partida do jogo
teve scout (`parteDetalhada(m).detalhados > 0`); sem scout, a lista fica
Convite › Confirmação › Sorteio › Partida › Finalizar o jogo. O pro não mudou.
**Descrição do jogo e sorteio só com a lista fechada** (pedidos do Guilherme,
20/12/2026): o Novo jogo/Editar do amador tem "Descrição" (opcional, até 200
letras; `Jogo.descricao`, `events.descricao` na migração 062 — sem ela fica só
no aparelho), mostrada no cabeçalho do jogo, numa linha do cartão da Agenda,
no link do atleta (`guest_group` devolve `descricao`, migração 063) e no
convite do WhatsApp ("ℹ️ texto" abaixo do local).
O cartão Sorteio e o rodapé "Sortear" só liberam com a lista FECHADA (o
"Fechar a lista e sortear" saiu do passo a passo); fecha em Confirmação ›
"Fechar a lista", que sem nuvem fecha só no aparelho.
O cartão "Finalizar o jogo" (e os botões da página `?etapa=encerrar`) só
libera com uma partida finalizada e nenhuma em andamento (Guilherme,
20/12/2026); o "Encerrar" do dia esquecido na Agenda (`?encerrar=1`) segue livre.
**Semanal ou avulso, valor e lista no Novo jogo** (pedido do Guilherme,
20/12/2026, migração 064): no amador o formulário tem "Tipo do jogo"
(Semanal/Avulso, `Jogo.avulso`), o valor do jogo (`Jogo.valorCents`,
`events.valor_cents`; nasce com a diária de Ajustes; em branco = não cobra,
substitui o interruptor "Cobrar diária") e "Lista" (Lista de espera = 
`promoverEm` com a data "Convidados entram em", sem padrão do grupo = hora do
jogo; Aberta = `promoverEm` nulo; com Aberta o campo Vagas some e o jogo grava sem limite, pedido do Guilherme em 22/12/2026). Semanal: o valor é só dos convidados.
Avulso: cobrado de TODOS os confirmados ao finalizar (`LancarDiarias` e
`CobrarODia` incluem mensalistas), nunca antecipado (`sincronizar_diarias` e
`guest_group` ignoram o avulso; a antecipada usa o valor do jogo). Sem a 064,
tipo e valor ficam só no aparelho.
O convite do WhatsApp leva "🏐 Jogo semanal/avulso", "💰 valor" e "📋 Lista de espera: convidados entram…/Lista aberta" (`linhasDasOpcoes` em `lib/tipoDoJogo.ts`); o link do atleta mostra tipo e valor abaixo da descrição (`guest_group` da 064 devolve `avulso`, `cobraDiaria`, `valorCents`), e a lista já aparece nos cartões de fase.
**Aumentar vagas na hora** (pedido do Guilherme, 15/12/2026: "não precisa
voltar e editar a agenda"): no Convite e na Confirmação, com convidados na
fila ou na espera por falta de vaga, o cartão âmbar `AumentarVagas` diz
quantos ficaram fora e uma caixa com − e + ("+N · N entram", começa em +1)
para o administrador escolher quantas vagas a mais (não é a quantidade da
fila, pedido dele), e "Passar para N vagas". Lista aberta: os primeiros da
fila entram sozinhos; fechada: os primeiros da espera, até as vagas novas,
são confirmados pelo administrador (`responder` 'confirmado').
**Lista de espera no jogo novo** (bug relatado pelo Guilherme, 14/12/2026): o
`FormJogo` calculava o padrão da promoção a partir de HOJE, não da data do
jogo (que nasce uma semana depois do último); caía no passado e o
`criarJogo` já gravava `promovidoEm`, travando o seletor. Agora usa a data
do jogo. Jogo já liberado sem convidado confirmado pode religar: o seletor
apaga `promovido_em` direto no evento (`desfazerPromocao`, a nuvem antes do
aparelho, porque `salvar_jogos` nunca apaga a marca); com convidado
confirmado, segue recusando.
**Quem ganha fica** (pedido do Guilherme, 14/12/2026, "no sorteio faz mais
sentido"): com 3+ times, a etapa Sorteio tem "Como os times se enfrentam":
Todos contra todos (padrão) ou Quem ganha fica (`DrawResult.formato`, viaja em
`events.sorteio`, sem migração). Na Partida aparece só o próximo confronto
(`proximoQuemGanhaFica` em `lib/diaDeJogo.ts`): o 1º sai da ordem sorteada;
quem ganha fica, quem perde vai ao fim da fila; empate, sai quem já estava em
quadra. Partida fora da sequência (+ Nova partida) não mexe na fila; com
partida em andamento o próximo não aparece.

### Tabela do campeonato (13/12/2026) — profissional

Pedido do Guilherme ("quando for campeonato, quero colocar os jogos, locais e
horários e nome do adversário"), opção "Tabela do campeonato" escolhida por
ele. Migração 056: `events.campeonato` (até 60) e `events.adversario` (até
40), e `salvar_jogos` com as duas. Sem a 056, a leitura cai para as colunas
da 053 (42703) e o envio só ignora os campos.

- No "Novo jogo" do profissional, ao escolher o tipo Campeonato, o cartão
  "Montar a tabela do campeonato" (dentro do formulário, pedido do Guilherme
  em 13/12/2026; antes era um botão solto na Agenda) abre
  `/profissional/campeonato/novo` (`CampeonatoPage`, que recebe o nome e
  Convocação/Convite já escolhidos pelo `state`);
  o cartão é opcional ("às vezes não tem a tabela, só quando inicia o
  campeonato"): o jogo avulso do tipo Campeonato mostra os campeonatos já
  cadastrados para tocar e, com convocação, herda os convocados do último
  jogo daquele campeonato (só a lista; cada um confirma de novo): nome do
  campeonato, Convocação/Convite (vale para todos) e as linhas
  (adversário, data, horário, local); "Adicionar jogo" repete horário e
  local e põe a data uma semana depois. "Criar N jogos" cria cada linha como
  jogo do tipo Campeonato, sem diária. **Convocados do campeonato**
  (Guilherme: "campeonato geralmente são os mesmos atletas convocados"): na
  Convocação, a tela abre a mesma `ConvocacaoSheet` (exportada de `JogoPage`)
  e os escolhidos valem para todos os jogos criados (com ou sem pedir
  confirmação).
- Na convocação de um jogo com campeonato, a folha mostra "Usar nos próximos
  jogos do campeonato" (ligado): aplica a mesma lista aos jogos seguintes do
  mesmo campeonato, abertos, com convocação e ainda não finalizados.
- `FormJogo` (pro): "Adversário" no amistoso e no campeonato, "Nome do
  campeonato" no campeonato; treino limpa os dois.
- A Agenda mostra "× Adversário · Campeonato" no cartão; o cabeçalho do jogo,
  o campeonato na linha do tipo e "× Adversário" em destaque; a escalação já
  abre com o nome do adversário.
- **Compartilhar a tabela** (pedido do Guilherme em 14/12/2026): embaixo da
  tabela de jogos na `CampeonatoPage`, "Mandar a tabela no WhatsApp" e
  "Copiar o texto" (`textoDaTabela`: campeonato, time, cidade e data, e cada
  jogo com adversário, dia, hora e local; cancelado fica de fora, encerrado
  leva ✅). A mensagem termina com o link público da tabela.
- **Link público da tabela** (migração 058, pedido do Guilherme em
  13/12/2026: "um link que possa consultar e compartilhar"): `/#/t/<id do
  campeonato na nuvem>` (`GuestCampeonatoPage`, sem conta). Lê por
  `guest_campeonato(p_id)`, que devolve só nome, cidade, data, nome do time e
  os jogos (adversário, data e hora de Brasília, local, situação; cancelado
  fica de fora; o jogo se liga pelo nome, sem acento de caixa/espaço). Nada de
  atleta. A página marca "Próximo" e "✓ Jogado" e tem "Mandar a tabela no
  WhatsApp" e "Copiar o link". O link só funciona depois que o campeonato
  subiu (057) e a 058 rodou; sem a função, mostra "ainda não está
  disponível".

### Jornada do técnico (14/12/2026) — profissional

Pedido do Guilherme ("imagine que você é um treinador"): amistoso,
campeonato, treino e convocação, relatório em
`timecerto/relatorios/jornada-tecnico-2026-12-14.md`; ele escolheu fazer tudo.

- **Link por jogo** (migração 059): `guest_group(code, p_event uuid default
  null)`; com o id, devolve aquele jogo (aberto, do grupo), senão o próximo
  como antes. No profissional o link leva `?jogo=<id da nuvem>`
  (`linkDoJogo` em `LinksDoJogo.tsx`), então todo jogo aberto pode enviar a
  convocação, não só o próximo. Sem a 059 (PGRST202/22P02), `guestGroup`
  repete só com o código. O amador não muda.
- **Aviso de horário** (`AvisoDeHorario`): jogo aberto no mesmo dia a menos de
  2 h, no Novo jogo e na tabela do campeonato; só avisa, não trava.
- Treino nasce em Convite; amistoso e campeonato em Convocação. Com
  convocação não há Vagas. Trocar uma convocação finalizada para Convite
  pede confirmação.
- Selo do pro: jogo aberto que não é o próximo mostra "Convocação
  aberta/finalizada", não "Agendado". Cartões da Agenda pro com data (dia e
  mês) no lugar do emoji.
- Escalação com a convocação finalizada usa as camisas dela e **abre direto
  na posição em quadra** (pedido do Guilherme, 14/12/2026: "não precisa
  aquela tela anterior"): sem o passo 1, levantador e líbero ficam no alto
  da tela de posição, e a seta volta ao jogo. Camisa muda no Editar da
  página Finalizar. Sem convocação finalizada, os dois passos de antes.
  Partida deste jogo aberta em 0 × 0 (nenhum ponto em set nenhum,
  `partidaSemPontos`): o Escalar (etapa, rodapé e página Finalizar) descarta
  ela e abre a escalação; com ponto marcado, continua levando à Partida.
  **Escalar só salva** (pedido do Guilherme, 14/12/2026: "trocar botão por
  salvar escalação… partida é iniciada pelo botão dentro da agenda"): na
  escalação direta o botão é "Salvar escalação", que guarda a escalação do
  jogo (`useProStore.escalacoes[jogoId]`, só no aparelho) e volta às etapas;
  reabrir o Escalar traz a salva. A etapa Partida diz "Escalação pronta:
  toque para começar" e o toque começa a partida com ela
  (`lib/escalacaoDoJogo.ts`: `escalacaoValida` exige 6 em quadra e todos da
  convocação finalizada; `comecarComEscalacao`); na página da Partida,
  "Começar partida"/"Começar outra partida" e "Mudar a escalação".
- Etapa Finalizar é uma página própria (pedido do Guilherme, 14/12/2026:
  "não precisa ter mais uma tela" e a folha "parecia acima de outra tela"):
  `FinalizarConvocacaoSheet` com `pagina` mostra camisa e CPF de cada
  convocado; editando, número e CPF são campos e um "Salvar" grava os dois
  (CPF vai para a ficha; inválido ou número repetido trava); salvo, fica só
  leitura com "Editar" e "Escalar" (abre a escalação; some com partida no
  placar). O rodapé "Finalizar convocação" das outras páginas
  leva a ela. Sem rodapé na lista de etapas do pro nem com 0 convocados.
  **Encerrar saiu da lista de etapas do pro** (pedido do Guilherme,
  14/12/2026: "essa função deve ser feita pelo finalizar jogo em partida"):
  a página da Partida tem "Finalizar o jogo" (com partida feita ou depois do
  horário; some com partida em andamento com ponto), com confirmação na
  própria página, sem `window.confirm`; partida 0 × 0 aberta é descartada
  antes. No lugar do cartão Encerrar, a etapa **"Estatísticas"**
  (`?etapa=estatistica`): a tabela por atleta (`Estatistica`) e "Scout de
  cada partida", cada uma abrindo o resumo.
- Convocação: "Todos"/"Nenhum" por posição; a lista mostra a posição.
- **Confirmar pela bolinha** (pedido do Guilherme, 14/12/2026): na página
  Convocação, "Confirmados" e "A confirmar" têm uma bolinha ao lado do nome
  (`ListaCorrida` com `onMarcar`, mesmo `alternar` do organizador); tocar
  confirma ou tira. O botão "Confirmar manualmente" saiu da convocação, e
  "Adicionar atleta convidado" fica na própria página. Amador e convite do
  pro seguem com a tela `?etapa=confirmar`.
- **Etapa "Confirmações"** (pedido do Guilherme, 14/12/2026): na convocação
  do pro as confirmações saíram da página Convocação (que fica com convocar,
  "Enviar convocação", a lista dos convocados e "Adicionar atleta
  convidado") e ganharam página própria, `?etapa=confirmacoes`
  (`Confirmados` com `parte`): contagem, "Confirmados" e "A confirmar" com a
  bolinha. A etapa só aparece quando o jogo pede confirmação
  (`pedeConfirmacao`): a marca `Jogo.pedirConfirmacao` (migração 060,
  `events.pedir_confirmacao`, gravada ao salvar a convocação, também pela
  `CampeonatoPage`); nula (jogo de antes ou sem a 060 no banco), deduz:
  algum convocado sem confirmar ou alguém que respondeu pelo link. Sem a 060
  a marca fica só no aparelho (leitura cai para as colunas da 056 em 42703).
  Com "Pedir confirmação" desligado ela some; confirmar todos à mão não a
  tira mais. O rodapé da página é "Salvar", que volta ao menu de etapas (a
  bolinha já grava; pedido do Guilherme, 14/12/2026). Ordem: Convocação ›
  Confirmações › Finalizar convocação › Escalar › Partida › Encerrar.
- **A página Convocação é a lista de escolher** (print do Guilherme,
  14/12/2026: "essa tela deve substituir a segunda"): `ConvocacaoSheet` com
  `pagina` (atletas por posição com "Todos/Nenhum", "Pedir confirmação dos
  atletas", "Adicionar atleta convidado" e, fixo embaixo, "Enviar
  convocação"/"Salvar convocação"); salvar volta às etapas. Saíram o cartão
  "Editar convocação", o botão de envio separado e a lista dos convocados.
  Sem rodapé "Finalizar convocação" nessa página. "Pedir confirmação dos
  atletas" fica fixo no rodapé, acima do botão (pedido do Guilherme). Salvar a mesma lista não
  desfaz a convocação finalizada (só mudar quem está convocado desfaz).
- **"Enviar convocação" na folha** (pedido do Guilherme, 14/12/2026): com
  "Pedir confirmação dos atletas" ligado, o botão da `ConvocacaoSheet` vira
  "Enviar convocação": salva e abre o WhatsApp com a mensagem
  (`textoDaConvocacao` em `LinksDoJogo`, a mesma do botão da página). O grupo
  da nuvem é buscado ao abrir a folha (`prepararEnvioDaConvocacao`), para o
  WhatsApp abrir no toque. Desligado, sem sessão ou na `CampeonatoPage`, fica
  "Salvar convocação".
- **Tipo e adversário na mensagem** (pedido do Guilherme, 14/12/2026): a
  convocação e o convite do pro levam, abaixo do título, "🏐 Amistoso ×
  Adversário" ou "🏆 Campeonato · Nome × Adversário" (`linhaDoTipo` em
  `LinksDoJogo`); treino só "🏐 Treino".
- **Rodapé fixo colado na barra** (print do Guilherme, 14/12/2026): no
  profissional os rodapés fixos ficavam 2,25rem acima da barra de abas, com a
  lista aparecendo no vão. Era a marca `data-tabbar-grupo`, que o `TabLayout`
  ainda ligava no pro para a faixa do grupo, que já tinha saído do celular
  (7f70015). A marca não é mais ligada; vale para todos os rodapés do pro.
- **Aba Agenda** (14/12/2026): no profissional a aba e o título "Jogo"
  viraram "Agenda" (treino, amistoso e campeonato).
- **Link do Google Maps no local** (14/12/2026, sem migração, `lib/mapa.ts`,
  `CampoLocal`): o formulário tem "Local" e o botão "Acessar localização"
  (o campo de colar link saiu a pedido do Guilherme; digitar de novo tira o
  ponto escolhido); nome e link guardados juntos em `place`/`events.location` ("Nome https://…", até 120
  letras, então só cabe o link curto do Compartilhar do Maps). Telas mostram
  o nome tocável (`LocalComMapa`; sem link, abre a busca do Maps pelo nome):
  cabeçalho do jogo, link do atleta, tabela pública. Mensagens (convocação,
  tabela do campeonato) levam "📍 Nome" e "🗺️ link"; a lista do jogo, só o nome.
- **Busca do local enquanto digita** (escolha do Guilherme, 14/12/2026:
  OpenStreetMap, grátis, em vez do Google Places pago): `buscarLocais` em
  `lib/mapa.ts` chama o Photon (photon.komoot.io, sem chave; o Nominatim
  proíbe autocompletar), só Brasil, a partir de 3 letras, 450 ms depois da
  última tecla. Escolher grava "Nome, Cidade" e o link
  `maps.google.com/?q=lat,lon` no mesmo campo. Créditos "© OpenStreetMap" na
  lista.
- **Cidade e bairro do site saem do local** (pedido do Guilherme, 25/12/2026:
  "já estou informando o local e pode pegar pela localização"): no "Abrir no
  site" do Novo jogo os campos Cidade e Bairro sumiram. `acharOnde` em
  `lib/mapa.ts` acha pelo ponto do link (`?q=lat,lon` da busca ou `@lat,lon`
  do link longo, Photon reverse) ou, sem ponto, pelo nome digitado; sem
  achar, a parte depois da vírgula. O resultado fica no aparelho
  (`timecerto:onde-dos-locais`), então o jogo semanal no mesmo local não
  busca de novo. A tela mostra "Aparece na busca em Bairro · Cidade" com
  "Corrigir"; sem achar (link curto do Compartilhar, sem internet), aparece
  só o campo Cidade, e o que se escreve ali vale para o local dali em diante.

### Ficha de habilidades do atleta (14/12/2026) — profissional

Pedido do Guilherme (por voz), aprovado com prints ("Pode publicar"). Exceção
ao congelamento do vôlei pedida por ele. Regras em `lib/habilidades.ts`.

- Em Atletas, tocar no atleta abre `/profissional/atletas/:id`
  (`ProAtletaPage`) com as abas **Habilidades** e **Dados** (`?aba=dados`, o
  `ProPlayerSheet` com `embutido`). A folha de editar sobre o elenco saiu. O
  elenco mostra a nota geral no lugar da categoria (sem nota, a categoria).
- **Duas fontes**: as avaliações do técnico pelos treinos (nota 1 a 5 por
  fundamento: saque, recepção, levantamento, ataque, bloqueio, defesa,
  controle de erros), guardadas com a data em `Player.avaliacoes`
  (`players.avaliacoes`, migração 061, sem tabela nova); e o scout dos jogos
  do time, convertido para 1 a 5 por set em quadra. Avaliar/reavaliar em
  `/profissional/atletas/:id/avaliar` (`ProAvaliarAtletaPage`), que abre com
  as notas da última. Lembrete de reavaliar com 30 dias.
- **O scout só registra o lance que terminou o ponto**: saque, ataque e
  bloqueio têm acerto e erro; recepção, defesa e levantamento só o erro, e a
  tela diz isso ("erros por set"). Só conta set com autor nos pontos (detalhe
  "atleta"); mínimo de 3 sets. As réguas (`notasDoScout`) são ponto de
  partida, a calibrar com jogos reais.
- Nota atual = (técnico × 6 + scout × sets) ÷ (6 + sets). Nota geral =
  média pesada pela posição principal (`PESOS`); o líbero não tem saque,
  ataque nem bloqueio.
- **Evolução** (`EvolucaoDoAtleta`): técnico por avaliação (tracejado azul)
  e scout em média dos últimos 3 jogos (laranja), geral ou por fundamento,
  com a leitura em palavras.
- **Escalação**: a folha de escolher o jogador da posição mostra a nota e o
  fundamento-chave da função (`FUNDAMENTO_CHAVE`) e ordena pela nota dentro
  de cada grupo. Não escala sozinha.
- Sem a 061 no banco, as avaliações ficam só no aparelho (a leitura cai para
  as colunas sem ela em 42703; nenhuma função `guest_*` devolve a coluna).

### Campeonato como cadastro próprio (13/12/2026) — profissional

Pedido do Guilherme: "quando criar uma agenda de campeonato, os campos são
nome do campeonato, cidade e data; daí deve ter a opção de tabela de jogos com
local do jogo, data, horário e adversário". Isto substitui o fluxo da tabela
de uma vez da seção anterior. Migração 057: tabela `campeonatos` (nome,
cidade, data, entrada, convocados uuid[], pedir_confirmacao, status;
`updated_at` decide por gatilho, `synced_at` de chegada; RLS por grupo e
grants). Sem a 057 (42P01/PGRST205), o campeonato fica só no aparelho.

- `Campeonato` em `types`, guardado em `useJogoStore.campeonatos` (mesma chave
  do grupo). Os jogos se ligam pelo NOME (`Jogo.campeonato`);
  `editarCampeonato` renomeia nos jogos também. `jogosDoCampeonato`,
  `chaveDoCampeonato`. Sincronização em `sincronizarCampeonatos`
  (`lib/cloud.ts`, dentro de `sincronizarJogos`): lê todos, mescla, faz
  upsert dos pendentes e relê; criado com o mesmo nome em dois aparelhos é
  adotado pelo nome.
- Novo jogo › Campeonato vira `NovoCampeonato` (nome, cidade, data, quem
  joga) e "Criar campeonato" abre `/profissional/campeonato/:id`
  (`CampeonatoPage`): cartão com nome/cidade/data e "Editar" (também
  "Encerrar o campeonato"), convocados do campeonato (`ConvocacaoSheet`;
  entram em cada jogo novo e, com "usar nos próximos", nos abertos sem
  convocação finalizada) e a **Tabela de jogos**: lista e "Adicionar jogo"
  (adversário, data, horário, local do jogo), um por vez, conforme a tabela
  sai. Cada jogo segue o caminho de sempre.
- A Agenda do profissional mostra "Campeonatos" (abertos) acima dos próximos
  jogos; jogo antigo só com o nome ganha o cadastro sozinho (data do 1º
  jogo). O nome do campeonato no cabeçalho do jogo leva à página dele.

### Barra de abas com Início (14/12/2026)

Pedido do Guilherme: a barra (amador e profissional, e o menu lateral) é
Início, Agenda, Atletas, Financeiro e Menu, todas abas comuns (a Agenda foi
um "+" redondo no meio por algumas horas; ele pediu esta ordem depois). **Início** é a lista de grupos (`/modo`,
`HomePage`, agora dentro do `TabLayout`; sem grupo lembrado a barra não
aparece ali). **O app abre no Início** (`AberturaPage` manda para `/modo`) e
tocar num grupo leva à Agenda dele (o grupo já ativo não é reativado).
`tabOf` escolhe o prefixo mais longo (`/profissional/jogo` é Agenda, não
Atletas).
**Desde 22/12/2026 o Início é o site** (pedido do Guilherme: "no app, o
início deve mostrar o site, e ao clicar em grupos mostrar a tela de início
atual"): a aba Início abre `/buscar` (sempre, sem retomar a tela lembrada), o
app instalado também abre ali (`main.tsx` sem a exceção do `standalone`;
`AberturaPage` manda para `/buscar`) e o "Meus grupos" do topo do site leva à
lista de grupos (`/modo`), que segue acendendo a aba Início. O login continua
voltando para `/modo`.
**Desde 26/12/2026 a aba Início se chama "Grupos"** (Guilherme: "Início
mudar para grupo"); abre `/meus-grupos` do site. A barra é Grupos, Agenda,
Atletas, Financeiro e Menu (por alguns minutos Atletas e Financeiro foram
para dentro do Menu; ele pediu de volta na barra).
**Etiqueta de área** (Guilherme, 26/12/2026: "identificação para mostrar se
estou no menu atleta ou administrador"; `EtiquetaDeArea`): no site, com
conta, "ATLETA" (contorno) ao lado da logo; no app do grupo, "ADMINISTRADOR"
(cheia, laranja) no cartão do grupo do celular e no menu lateral. O "Trocar" saiu do cartão do grupo e da faixa do menu lateral (Guilherme, 26/12/2026, escolha no cartão), e a etiqueta ADMINISTRADOR ficou no lugar dele, maior (`grande`): trocar de grupo é pela aba Grupos; `ListaDeGrupos` ficou sem uso. O botão "Grupos" do cabeçalho do site saiu (Guilherme, 26/12/2026): Grupos fica só na barra de baixo (e nos atalhos do topo no computador). A página Grupos (`/meus-grupos`) tem "+ Criar grupo" no alto (`/grupos/novo`), no lugar do "Criar jogo" (Guilherme, 26/12/2026); jogo se cria pela Agenda. O "Criar grupo" só aparece para quem tem plano (Guilherme: "criar grupo somente quando tiver plano"): dono de grupo com teste, pago, cortesia ou carência (`meusGrupos` + `situacaoDoPlano`, só na tela; o banco não trava). Sem plano, o botão é "Ver planos" (`/planos`), cujo "Testar 30 dias grátis" leva a `/grupos/novo`: o teste do primeiro grupo continua com caminho.

### Seletores de data e horário do app (11/12/2026)

Pedido do Guilherme: no Android o relógio nativo cortava o botão "Definir".
`components/ui/Seletores.tsx` (`CampoData`, `CampoHorario`, `CampoDataHora`)
abre uma folha do próprio app: grade de horas 00–23 e minutos de 5 em 5, e
calendário do mês com "Hoje". Usado no formulário do dia de jogo (data,
horário e promoção), em Promoção (Ajustes), nas datas do Financeiro e no
saldo inicial do caixa. Nascimento (fichas e links) e os filtros do Histórico
seguem nativos.

**Excluir o dia de jogo** (pedido do Guilherme, 11/12/2026): na edição do
dia (lápis), o rodapé "Este dia de jogo" tem Encerrar, Cancelar e, só para o
dia sem resposta, sem sorteio e sem partida, **Excluir** — apaga o evento na
nuvem antes (`excluirJogoNaNuvem`; respostas em cascade) e tira do aparelho.
Com cobrança ou aviso ligado, o banco recusa (foreign key) e a tela oferece
cancelar. Os outros aparelhos tiram o dia que sumiu da nuvem
(`tirarJogosExcluidos`, só jogo já enviado, sem sorteio nem partida). O
"Cancelar" ao lado do "Salvar" virou "Fechar" na edição.

**Troca de grupo no celular** (`GrupoNoCabecalho`): o "nome ▾" pequeno virou
um cartão de largura inteira acima do título, com "Grupo", o nome e o botão
"⇄ Trocar" (o "Maverick ▾" não se entendia, disse o Guilherme).

### Lista de grupos depois do login (11/12/2026)

Pedido do Guilherme ("após o login, aparecer os grupos cadastrados e cadastrar
novo grupo"). O fluxo já existia (`/entrar` → `/modo`, `HomePage`); foi
reforçado: abre com a lista guardada no aparelho (instantânea e sem rede) e a
nuvem atualiza; sem lista guardada mostra "Carregando seus grupos" em vez dos
dois tipos (parecia conta sem grupo). Cada grupo mostra o esporte, o papel e o
selo do plano (`seloDoPlano`, de `situacaoDoPlano`: teste, ativo até, venceu,
vencido). "Cadastrar novo grupo" é botão principal e abre uma **tela
própria** (`/grupos/novo`, `NovoGrupoPage`, pedido do Guilherme no mesmo
dia): a lista só lista. Conta sem grupo vai direto ao cadastro, sem seta de
voltar (`state.primeiro`), com "Só quero marcar um placar agora". A faixa do
grupo e `CriarGrupoAviso` também levam para lá.
**Dados do administrador no cadastro** (pedido do Guilherme, 11/12/2026):
a tela tem "Seus dados de administrador" (nome completo e WhatsApp,
obrigatórios, preenchidos com o que a conta já tem — `meusDadosDeAdmin`),
"O grupo" e "Outro administrador" (opcional: nome e WhatsApp). Sem migração:
o nome vai para `profiles.name` (`salvarMeuNome`) e para `groups.admin_nome`
(até 40 letras), o WhatsApp para `groups.admin_whatsapp` (044), no insert do
grupo. O outro administrador vira um convite de uso único (012) criado logo
depois; a tela de sucesso tem "Mandar o convite no WhatsApp" (toque, porque
depois de um await o navegador barra a janela), direto no número dele.
Depois (mesmo dia): o e-mail do administrador aparece só para leitura (é o
da conta Google, `meusDadosDeAdmin().email`); o outro administrador tem
WhatsApp obrigatório e e-mail opcional. **O convite vai pelo WhatsApp**
(decisão do Guilherme, 11/12/2026; o envio por e-mail saiu), direto no
número da pessoa; o e-mail, se informado, só entra no texto do convite. O link
já vem montado em `criado.link`, sem await no toque. O convite ainda não é
travado ao e-mail: quem abrir o link primeiro vira administrador. No alto, a conta conectada
e "Sair". `meusGrupos` passou a trazer `sport` e as datas do plano. Quem
reabre o app com sessão continua indo direto ao último grupo (`AberturaPage`).

### Multi-grupo (etapa 8, 30/09/2026)

O aparelho guarda um GRUPO ATIVO (`timecerto:grupo-ativo`) e cada store
persistido numa chave dele: `timecerto:v1@<id>`, `...jogos:v1@<id>`,
`...matches:v1@<id>`, `...pro:v1@<id>`. Os stores nascem com
`chaveInicial(base)`; trocar de grupo é `ativarGrupo` em
`store/trocarGrupo.ts`. `findMyGroup(modo)` devolve o grupo ativo daquele
tipo, ou null — nunca outro no lugar, senão a perda de acesso não seria vista.

**Zerar grava.** O persist salva a cada `setState`: zerar o store na chave
nova apagava o que o grupo tinha guardado. Custou o elenco profissional no
teste de 30/09. `reler` zera numa chave de rascunho, e só depois aponta e lê.

**O legado é adotado por TIPO, uma vez.** As chaves antigas misturavam os dois
modos (as partidas de ambos no mesmo store). O primeiro grupo de cada tipo
leva a parte dele (`adotarLegado`), copiando antes de tirar da chave antiga,
e `timecerto:legado-adotado` impede a segunda vez. O legado amador só vai
para o grupo da marca antiga (`timecerto:grupo-nuvem`), quando ela existe.

**Sem grupo ativo, a chave é a antiga** — quem usa só no aparelho, ou escolheu
um tipo em que ainda não tem grupo (`sairDoGrupo`). Criar o grupo adota o
que o aparelho tinha daquele tipo, que é o "os jogadores deste aparelho vão
junto" de sempre.

O banco de teste (`mock-persistente.js`) não aplica RLS: para testar perda
de acesso nele, o grupo tem de sumir da tabela, não só mudar de dono.

**Trocar de grupo no meio da sincronização** (bug de 18/10/2026: "jogos de um
grupo aparecendo em todos"). A rodada roda com o id do grupo de quando
começou; trocar de grupo durante ela apontava os stores para o outro, e o
que vinha da nuvem do grupo A caía na cópia do B (e os jogos novos do B
subiam para o A). Hoje toda leitura/escrita nos stores depois de um `await`
passa por `noGrupo` (`lib/cloud.ts`), que interrompe com `TrocouDeGrupo`; a
rodada para e outra começa no grupo novo. `limparOutrosGrupos` tira da cópia
do grupo, uma vez por abertura, o atleta, jogo ou partida que a nuvem
confirma ser de OUTRO grupo — só com o grupo ativo, nunca na chave antiga.

### Perder o acesso limpa o aparelho

Bug de 29/09/2026: o administrador removido continuava vendo jogos e atletas.
O banco já recusava tudo, mas o app guarda uma cópia no aparelho para
funcionar sem internet, e a sincronização achava o grupo uma vez e nunca mais
conferia.

Hoje `SincronizacaoNuvem` confere o grupo a CADA rodada e guarda no aparelho
(`timecerto:grupo-nuvem`) qual sincronizou. Se a conta não tem mais aquele
grupo, apaga a cópia do modo amador — atletas, jogos, sorteios, partidas; o
profissional é do aparelho e fica. Aparelho de antes da correção, sem a marca:
limpa quando a conta não tem grupo nenhum e a cópia já passou pela nuvem
(`enviadoEm`, e não `remoteId`, que o jogo ganha ao nascer). Erro de rede
nunca limpa: só a resposta do banco.

O mesmo dia mostrou um segundo caso: a conta removida pode ter um grupo
PRÓPRIO. Aí ela "tem grupo", nada limpava, e a sincronização mandaria os
atletas do outro grupo para o dela. Sem marca e com grupo, `copiaEDoGrupo`
confere uma amostra dos ids enviados contra o grupo antes de sincronizar.

### Avisos no celular (web push)

Feito em 25/09/2026, migração 016, com o escopo decidido pelo Guilherme. Quem
ativa **"Me avise pelo celular"** no link (`AvisoDoAtleta`) recebe: vaga
aberta para ele, jogo novo marcado, o próprio time quando é publicado ou muda,
e o aviso manual do administrador. O administrador que ativa em **Ajustes ›
Avisos no celular** (`AvisosDoAdmin`) recebe: alguém saiu da lista fechada, o
chamado aceitou ou recusou, e vaga aberta sem ninguém na espera.

- **Caixa de saída**: todo aviso vira uma linha em `avisos`, gravada pelos
  gatilhos ou por `avisar_inscritos`. Só entra quem tem para onde entregar.
  Um **Database Webhook** chama a Edge Function
  [`enviar-aviso`](supabase/functions/enviar-aviso/index.ts) a cada linha nova.
- **A função marca "saiu" antes de entregar**: chamá-la de fora ou duas vezes
  não inventa nem repete aviso. Inscrição que o serviço de push dá por morta
  (404/410) é apagada.
- **As tabelas não têm política**: só as funções mexem. O administrador sabe
  QUAIS atletas têm aviso (`inscritos_com_aviso`), nunca as chaves.
- **Só endereços dos serviços de push** (Google, Apple, Mozilla, Microsoft),
  no banco e de novo na função: sem isso, alguém cadastraria um endereço
  qualquer e faria o servidor mandar requisições para ele.
- **Jogo novo** é anunciado uma vez (`events.anunciado_em`): ao criar ou
  mudar um jogo, e pela sincronização do administrador (`anunciar_jogo`) —
  que pega o jogo que virou o próximo só porque o anterior passou da janela.
  Os jogos que existiam ao rodar a migração contam como anunciados.
- **Times**: só quem mudou de lugar é avisado; republicar depois de encaixar
  um substituto não avisa o time inteiro.
- **Service worker** (`public/sw.js`) só recebe aviso: não guarda cache nem
  intercepta requisição, para não prender o app numa versão velha.
- **iPhone** só recebe com o site instalado na tela de início (regra da
  Apple, iOS 16.4+); o link mostra como. Quem abre pelo ícone cai no login, e
  o login oferece "Sou jogador: abrir a lista do meu grupo" com o link que o
  aparelho já usou. O painel do jogo mostra quem **não** tem aviso, para
  chamar pelo WhatsApp.
- Horários dos avisos em America/Sao_Paulo (`quando_do_jogo`).

**Configuração (uma vez)**: par de chaves com `npx web-push
generate-vapid-keys`; a **pública** em `VITE_VAPID_PUBLIC_KEY` (`.env` e
Vercel — é pública por natureza); a **privada** só em Edge Functions ›
Secrets, junto com `VAPID_PUBLIC_KEY` e `VAPID_SUBJECT` (mailto:). Sem a
chave pública no app, nada de avisos aparece.

**Não dá para testar no navegador do painel do Claude**: ele não registra
service worker. O fluxo das telas foi testado com o navegador simulado; a
entrega de verdade, só num celular.

### Jogo: a presença mora no jogo, não no jogador (amador)

Fase A feita em 24/09/2026, aprovada pelo Guilherme. **`Player.present` não
existe mais.** Quem vem sai das confirmações de cada Jogo
(`useJogoStore`, `timecerto:jogos:v1`; regras puras em `lib/jogo.ts`), e
`usePresentes(jogoId)` devolve quem joga: mensalista confirmado sempre,
convidado confirmado se tem vaga. Sorteio, partida direta e a página do jogo
leem dali; `drawTeams` recebe a lista pronta. Duas fontes para a mesma coisa é
como o app volta a divergir de si mesmo.

- **Vários jogos programados ao mesmo tempo** (pedido do Guilherme em
  24/09/2026): a aba Jogo lista todos, e tocar num abre a página dele, com
  Confirmados, Times, Partidas e Estatística. Encerrar e cancelar são à mão,
  na edição do jogo; o jogo sai de "Próximos" também 12 h depois do horário.
- **Os links mostram o PRÓXIMO jogo**: o mais cedo ainda aberto, a partir de
  12 h atrás (`proximoJogo` em `lib/jogo.ts`, a mesma regra de `guest_group`
  na migração 013). Os outros jogos esperam a vez: a página deles diz qual
  está nos links, e só o próximo oferece convite, lista fechada e publicar.
- **O esporte é do jogo** (migração 014, pedido do Guilherme em 25/09/2026).
  A aba Jogo não tem mais seletor de esporte no topo: ele é escolhido ao
  criar o jogo, aparece no cartão e é um dos filtros. Isto substitui o plano
  de `docs/telas-amador.md` de levar o esporte para Ajustes como configuração
  do grupo. **Abrir um jogo põe o app no esporte dele** (`setSport` em
  `JogoPage`), e é assim que sorteio, partida e níveis do elenco seguem o jogo
  sem cada tela saber de onde veio. Consequência aceita: Atletas mostra os
  níveis do esporte do último jogo aberto. Depois do sorteio o esporte não muda.
  Os links usam o esporte do jogo — posições e a posição do convidado.
- **Status do jogo é derivado, nunca guardado** (`statusDoJogo` em
  `lib/jogo.ts`): cancelado/encerrado pelo organizador; em jogo com partida ao
  vivo; o próximo recebe inscrições até a lista fechar; os outros programados
  são agendados; passou da janela de 12 h sem encerrar, "não encerrado". O
  mesmo selo (`SeloStatus`) no cartão, na página e no filtro.
- **Filtros da lista**: modalidade, dia e status. Filtrando, os anteriores
  aparecem abertos — recolhidos, esconderiam o resultado.
- **O sorteio e as partidas pertencem ao jogo**: `Jogo.sorteio` e
  `Match.jogoId`. O sorteio sai da página do jogo (`/sortear` com `jogoId` no
  estado) e o resultado abre em `/resultado?jogo=ID`; sem `?jogo`, vale o
  último sorteio local (`lastResult`), para a partida direta antiga.
- **`Confirmacao.seq` é a ordem de chegada** e decide a fila. Nasce quando a
  pessoa passa a confirmada; confirmar de novo não muda; sair e voltar vai
  para o fim. Sem ele a fila vira ordem de cadastro, que não é justo.
- **Migração do `present`** (`migrarPresent`): na primeira carga depois de
  todos os stores hidratarem (`MigracaoPresent` em `App.tsx`), sem jogo aberto
  e com presentes, nasce o Jogo de hoje com uma confirmação por presente,
  **sem limite de vagas** — um limite inventado mandaria para a fila quem
  estava na lista. Jogo e marca gravam juntos; o `present` só sai depois. Se
  cair no meio, ou roda inteira de novo, ou não roda mais.
- **Adoção** (`mesclarJogos` em `lib/cloud.ts`): ao ler a nuvem, o Jogo
  migrado do `present` que ainda não tem id da nuvem se liga ao evento aberto
  que já existe, em vez de criar outro. É o que impede a lista da semana de
  sumir na atualização. Todo jogo novo já nasce com o id da nuvem.
- **Vale a resposta mais recente** entre o toque do organizador e o link.
- `Jogo.listaFechada` é só ESPELHO de `events.list_closed`, para o botão de
  sortear saber o que dizer sem carregar o Supabase.

**Fase B, feita em 24/09/2026: os toques do organizador sobem para a nuvem.**
Antes, o link não via quem o administrador confirmava — e, pior, achava que
havia vaga onde não havia, e quem entrava pelo link furava a fila de espera.
A sincronização (`SincronizacaoNuvem`) envia em lote, 1,5 s depois do último
toque, as confirmações com `origem: 'organizador'` e `enviadoEm !== at`
(`pendentesDeEnvio`); `enviarRespostas` grava `vou`/`nao_vou` com
`answered_at` = hora do toque (é o que ordena a fila no link). **"Sem resposta"
é gravado como `sem_resposta`, não apagado** (migração 013): apagar a linha
não contava a um segundo aparelho que o organizador desmarcou alguém. Os links
leem `sem_resposta` como nulo. Sem sinal, a confirmação espera e vai depois —
o toque nunca espera a rede. As respostas da nuvem são lidas antes do envio,
para as do link entrarem primeiro. Resposta que veio do link nasce enviada.

As confirmações da migração do `present` têm hora no início dos tempos: o
`present` antigo não pode vencer, nem sobrescrever na nuvem, um "não vou" que
a pessoa deu de verdade pelo link.

Adicionar jogador em Atletas não confirma ninguém; o "Adicionar avulso" do
Jogo confirma.

### Tela de sorteio

Primeiro a quantidade de times; **jogadores por time saem da divisão**: vagas
do jogo ÷ times (14 vagas em 2 times = 7), ou confirmados ÷ times em jogo sem
limite. O organizador muda à mão, **de 1 a 10** — pedido do Guilherme em
24/09/2026 (zero não forma time). Trocar a quantidade de times refaz a conta.

Quando o sistema de jogo pede levantadores, **quem levanta se marca ali
mesmo** (`Levantadores` em `DrawPage.tsx`), convidado incluído — antes o aviso
mandava "para a tela anterior", que não edita posição. Grava a posição no
cadastro, então vale para os próximos sorteios.

Pagamento (mensalidade, avulso) fica para a etapa do financeiro.

### Lista fechada e times no link (amador)

Feito em 23/09/2026, migração 008. **Fechar a lista não é encerrar o jogo.**
`events.closed` tira o jogo do link — é o que "Abrir outro jogo" faz com o
anterior. `events.list_closed` só para de aceitar resposta: o jogo continua no
link, com quem confirmou e depois com os times. Antes existia só o `closed`, e
o botão "Fechar confirmações" fazia o jogo sumir das duas telas — não havia
onde mostrar time nenhum. O botão saiu.

A lista **fecha antes do sorteio**, no mesmo botão. Aberta, uma resposta que
chegasse depois mudaria quem tem vaga, e os times no link deixariam de bater
com a lista que o próprio link mostra. Sem sinal, o app avisa e deixa sortear
assim mesmo — sorteio é local. **Reabrir a lista tira os times do link**: time
velho no link é pior que nenhum.

`events.teams` guarda **só ids da nuvem** (`PublishedTeams` em `lib/cloud.ts`).
O nome sai da lista que `guest_group` já devolve, com apelido; o nível nunca
sai do aparelho. Publicar é explícito, no resultado: publicar sozinho
mostraria cada "Refazer" no link. Só o sorteio do **próximo** jogo tem botão
de publicar — é o único que os links mostram.

O sorteio **completo** (com níveis, para "Refazer" e começar partida em outro
aparelho) viaja em `events.sorteio`, que só membros do grupo leem — os mesmos
que já leem `players`, com os níveis; o convidado dos links não passa por ali.
`events.teams` é a versão pública, e só muda ao publicar.

Com a lista fechada e sem times, o link se atualiza a cada 20 s até eles
chegarem.

### Roteiro do Amador

O foco atual é o **modo amador**; o profissional espera. Ordem combinada:

1. Mensalistas e convidados — **feito**
2. Do convite ao sorteio: fechar a lista, sortear só quem tem vaga, times no link — **feito**
3. Partidas na nuvem: histórico em outro aparelho — **feito** (migração 013); falta resultados e estatística no link
4. Financeiro: mensalidade, avulso, Pix, quem pagou — **fase 1 feita** (migração 017)
5. Acabamento: co-organizador, offline no ginásio (service worker), avisos

Todo acesso do convidado passa pelas funções `guest_*` do esquema, que
conferem código ou token. **Nenhuma tabela é aberta para `anon`** — não
crie política para `anon`; crie uma função `guest_*` nova.

### Base única — fase 1: atletas (amador)

Feita em 24/09/2026, migração 010. **A nuvem é a base comum do elenco amador
em todos os aparelhos da conta**; cada aparelho é uma cópia que funciona sem
sinal. `syncAmador` (`lib/cloud.ts`) envia o que ESTE aparelho editou e traz o
que os outros editaram. Quem dispara é `SincronizacaoNuvem` (em `App.tsx`,
carregada só com sessão salva): ao abrir, ao voltar ao app, quando a internet
volta, a cada 30 s e 1,5 s depois de qualquer edição.

- **Duas horas por jogador.** `updated_at` é a hora da EDIÇÃO e decide quem
  vence; `synced_at` é a hora de CHEGADA, carimbada pelo gatilho do banco, e é
  por ela que cada aparelho lê "o que mudou desde a última vez"
  (`leituraNuvem`). Separar as duas impede um relógio atrasado de perder
  mudanças.
- **Vale a edição mais recente, decidido no servidor** (`salvar_jogadores`):
  só sobrescreve se o `updated_at` que chega for maior. Depois de enviar, o
  aparelho **relê as linhas que mandou** — a recusa é silenciosa e não muda
  `synced_at`, e sem a releitura o aparelho ficava com a versão velha,
  reenviando para sempre. Aconteceu no teste; está coberto.
- **Nada é desativado por ausência.** O `upsertAndRetire` do amador saiu: ele
  deixava um segundo aparelho de elenco diferente apagar os links. Excluir vira
  marca (`deleted_at`) guardada em `excluidos` até subir; por isso recusar e
  juntar pedido funcionam sem sinal e o pedido não volta.
- **Inativo sem marca de exclusão** é resto do mecanismo antigo, às vezes
  errado: não apaga nada no aparelho, e quem ainda tem a pessoa a reenvia —
  ela volta aos links.
- **Primeira sincronização depois da atualização:** jogador sem hora de edição
  e já na nuvem segue a versão de lá (`LEGADO` = início dos tempos); o que
  nunca subiu é somado. Antes, o elenco inteiro é copiado para
  `timecerto:elenco-antes-da-nuvem`, para recuperação manual.
- Toda edição de jogador passa por `useAppStore` e carimba `updatedAt`. A
  mescla da nuvem usa `setState` direto, para não carimbar de novo.

O id da nuvem nasce no aparelho (`crypto.randomUUID`, em `remoteId`), então um
envio só resolve novos e existentes.

O **profissional** continua no modelo antigo (`syncPro`): o aparelho é a fonte
e a nuvem recebe uma cópia. Nascimento/altura/peso da nuvem vencem (quem
preencheu foi o atleta).

As telas que falam com o banco são carregadas sob demanda (`lazy` em
`App.tsx`): o cliente do Supabase não entra no pacote do placar.

### Base única — fase 2: jogos, sorteios e partidas (amador)

Feita em 25/09/2026, migração 013, com a lista de jogos. Mesmo desenho da fase
1 — `updated_at` decide, `synced_at` é a leitura incremental, o servidor
recusa a edição mais velha e o aparelho relê o que mandou. A ordem de uma
rodada importa: **atletas, jogos, partidas** (`SincronizacaoNuvem`), porque
respostas, sorteio e partida falam de jogadores pelo id da nuvem, e a partida
fala do jogo pelo id da nuvem.

- **Jogo = evento** (`salvar_jogos`). Sobem data, local, vagas, status e o
  sorteio; `list_closed` e `teams` NÃO passam por ali — são gravados na hora,
  por quem fecha a lista ou publica, e o aparelho só os espelha. `closed`
  acompanha o status, porque as funções dos links olham `closed`.
- **Partida encerrada sobe inteira em `matches.dados`** (`salvar_partidas`),
  com os ids de jogador trocados pelos da nuvem (`trocarJogadores`) e o jogo
  em `event_id`. As tabelas `games`/`rallies` continuam vazias: o link de
  resultados (`guest_matches`) ainda lê de lá, e é outra etapa.
- **Excluir partida vira lápide** (`useMatchStore.excluidas`), como o atleta.
- **Sobe a partida do modo do grupo ativo** (15/10/2026): na pelada as do
  amador, no time as do profissional, para que o scout de um administrador
  apareça para os outros. Antes só o amador subia, e a partida do time ficava
  presa no aparelho de quem marcou. Sem grupo ativo (legado) só sobe o amador.
- **Esporte do jogo recebido**: o evento não tem coluna de esporte; o jogo que
  chega de outro aparelho pega o do sorteio, ou o do aparelho. A Estatística
  usa o esporte das próprias partidas — no teste, um jogo recebido sem sorteio
  ficou com o esporte padrão e a tabela saiu vazia.
- Jogador que não está no elenco do aparelho sai do sorteio e da partida
  recebidos, em vez de virar um id solto.

### Scout pelo link (migração 041)

Pedido do Guilherme em 15/10/2026 — exceção pedida por ele ao congelamento
do vôlei. Dentro da partida, o ícone de link no cabeçalho do placar
(`PassarParaOLink`) sobe a partida ao vivo para `partidas_ao_vivo` e manda
quem marca para `/#/s/TOKEN` (`GuestScoutPage`), sem conta.

- **Uma fonte por partida.** Ao criar o link, a partida SAI do aparelho do
  administrador (`discardMatch`) e ele vai para `/ao-vivo/:id` (`AoVivoPage`).
  Duas fontes marcando a mesma partida não se juntam.
- **O mesmo placar.** `ScoreboardPage` lê o store e o elenco de
  `PlacarContexto`: no app, `useMatchStore` e `useRoster`; no link, um store
  próprio (`criarStoreDePartida('timecerto:scout-link')`) e o elenco que veio
  com o link. No link não há descartar nem ajustes do scout — marca pontos,
  tipo de ponto, jogador, substituição e próximo set, no detalhe que o admin
  escolheu.
- **Um celular por link** (`aparelho` = `meuAparelho()`): o primeiro que abre
  fica com ele; os outros veem "link em uso". Não expira sozinho — o admin
  libera em `/ao-vivo/:id`, e o celular antigo passa a receber `em_uso`.
- **Offline**: o link guarda a partida no aparelho e sobe 800 ms depois de
  cada toque, quando a rede volta e a cada 15 s. O ponto nunca espera a rede.
- **Ids da nuvem** no `estado` (`aoVivoComIds`); o jogo vai em `event_id`.
- **Encerrar** (pelo link ou pelo admin) grava em `matches.dados` com
  `partidaEncerrada`, e a partida chega ao histórico de todos pela
  sincronização. O link reaberto mostra "Jogo encerrado".
- **Os admins acompanham** lendo a tabela a cada 3 s (sem realtime); o cartão
  "Ao vivo pelo link" (`PartidasPeloLink`) aparece em Jogo e em Partidas. Os
  gráficos são os do resumo (`ScoutDaPartida`).

### Rede do jogo — demonstração (v2, 22/12/2026)

Feita na branch `v2` e levada para a main em 22/12/2026 a pedido do Guilherme
("pode levar tudo, daí vou testando"): em produção, `/` sem sessão abre a
página inicial da rede (`InicioRedePage`), não mais a de vendas (`/conheca`
segue). Ainda com dados de exemplo (`lib/rede/demo.ts`, store
`timecerto:rede-demo:v1`, nada vai ao banco). Responsiva: página inicial,
resultados (`/jogos`) e planos crescem até `max-w-6xl`; a página do jogo e a
do plano têm coluna fixa com o botão no `lg` (`Pagina rodapeSoNoCelular`).
Regra do Guilherme: não mexer no histórico do profissional.
**O site abre na página da rede mesmo com conta** (pedido do Guilherme,
22/12/2026): `main.tsx` manda o endereço sem `#/…` para `#/buscar`, menos no
app instalado (`display-mode: standalone`), que segue abrindo nos grupos; com
sessão salva o topo mostra "Meus grupos" (`/modo`).
**Login do atleta de verdade** (22/12/2026, migração 065, tabela `atletas`):
`/rede/entrar` usa o mesmo login Google do administrador (conta única) e, na
primeira vez, a ficha (nome, apelido, WhatsApp, nascimento, responsável e
aceite se menor — conferido num gatilho —, posição, nível, quadra/areia).
RLS: só a própria conta lê, grava e apaga a dela; organizador ainda não lê.
`lib/rede/fichaNuvem.ts`; a página é um pedaço à parte (traz o Supabase).
Sem a 065, a ficha fica só no aparelho. Sem nuvem (local), a demonstração de
antes.
**Sem exemplos em produção** (Guilherme, 22/12/2026): com o Supabase configurado, `JOGOS`/`TODOS_OS_JOGOS` são vazios (busca e início sem jogos, sem a faixa de demonstração, `/rede/organizador` leva a `/modo`) e a conta de verdade começa zerada em Meus jogos; os exemplos ficam em `JOGOS_DE_EXEMPLO`, só no app local. A bola do início é a da logo (`BolaDaLogo` em `Logo.tsx`).
**Jogo do app na busca do site** (migração 066, 22/12/2026, pedido do Guilherme): no formulário do jogo amador (Novo jogo e Editar, "Publicar jogo no site": Só o grupo/Abrir no site, campos em `components/jogo/CamposDaRede.tsx`; Guilherme: "tudo no mesmo formulário", sem cartão no Convite) o pedido fica em `Jogo.redePendente` e a sincronização (`enviarJogosParaARede` em `lib/redeNaNuvem.ts`, depois dos jogos) grava em `jogos_na_rede` (cidade, bairro, nível, quadra/areia, público, formato, vagas para quem é de fora, entrada direta/aprovação, prazo do Pix; RLS por `can_manage_group`). O site lê por `rede_jogos()`/`rede_jogo(id)` (anon, security definer): só jogo aberto na rede, programado, de grupo amador com plano em dia, com o essencial e as INICIAIS de quem vai; vagas mostradas nunca passam das que sobram no jogo. `lib/rede/jogos.ts` chama o PostgREST por `fetch` (sem o cliente do Supabase no pacote da rede). **Pedido de vaga de verdade** (migração 067, 22/12/2026, regras do Guilherme: paga SEMPRE antes, prazo do Pix do jogo): tabela `pedidos_de_vaga` sem grant (só funções `rede_*`); situações aprovacao › pagar (até `pagar_ate`, vence sozinho na leitura) › conferir (comprovante no bucket privado `comprovantes-rede`, pasta = id do pedido) › confirmado, ou recusado/cancelado/vencido. A reserva segura vaga e aparece no site como iniciais (`rede_livres`, `rede_jogo_json` refeito). Site: `lib/rede/pedidosNuvem.ts` (cliente do Supabase sob demanda, via `usePedidoDaNuvem`) copia o pedido para `useRede.pedidos` no formato da demonstração; Pix copia e cola com a chave do grupo (`groups.pix_chave`), só com a vaga reservada; sem fila de espera pelo site ainda (lotado = desligado); depois de pago, desistir é com o organizador. App: `PedidosDoSite` no Convite e na Confirmação do jogo (aprovar, ver comprovante, "Recebi o Pix", "Não achei o Pix" devolve com novo prazo e motivo, recusar, WhatsApp do atleta). Confirmar (`rede_confirmar`) cria/reusa o jogador convidado (ligado à conta por `players.user_id`), põe "vou" na lista mesmo fechada e lança o Pix como pagamento ("Vaga pelo site") no Financeiro; depois dispara `timecerto:sincronizar`. Sem a 067, o site mostra o erro ao pedir e o cartão do app não aparece. **Cancelar e "Não vou poder ir"** (migração 073, pedido do Guilherme em 22/12/2026): antes de pagar, "Cancelar" no site (`rede_desistir`); depois de mandar o comprovante ou já na lista, "Não vou poder ir" (`rede_nao_vou`): o pedido é cancelado com `nao_vai_em` e, se estava na lista, a resposta vira "não vou" (os gatilhos chamam o próximo da espera). O valor fica com o organizador: na lista o Pix já é crédito no Financeiro; em conferência ainda não entrou. O app mostra o aviso em vermelho em `PedidosDoSite` até "Ciente" (`rede_ciente`, `ciente_em`). Sem a 073, o site diz para falar com o organizador. **Lista em imagem** (pedido do Guilherme, 22/12/2026: "não será mais em texto pra evitar edição da lista"): "Compartilhar a lista" e "Mandar a lista no grupo" (app) e "Mandar a lista atualizada no grupo" (link do atleta) geram uma PNG no aparelho (`lib/imagemDaLista.ts`, canvas): logo do app, logo do grupo (o grupo ainda não tem logo: vão as iniciais), dia, hora, local, vagas disponíveis, confirmados (M/C), fila e espera, hora em que foi gerada. Compartilha pela folha do aparelho (`navigator.share` com arquivo) com o link na legenda; sem essa opção (computador), baixa a imagem. O convite com a lista vazia segue em texto. **Lista no site** (migração 079, pedido do Guilherme em 22/12/2026: "não terá mais lista de WhatsApp, será tudo via app"): na página do jogo no site, no cartão "Quem vai", "Compartilhar a lista" gera a mesma imagem com os nomes, só para quem está na lista com a conta ligada (`rede_lista_do_jogo`, authenticated: cadastro do grupo com `players.user_id` e resposta vou/espera/chamado; devolve o `guest_group`). A conta da lista sai de `dadosDaListaDoLink` (`lib/listaDoLink.ts`), a mesma do link /c e /v. A página pública segue com as iniciais. Os links /c e /v continuam. Sem a 079, o botão não aparece. **Imagem de divulgação do jogo** (pedido do Guilherme, 22/12/2026): no site, o botão "Divulgar" da página do jogo (era "Enviar", texto) gera uma PNG 1080×1350 (`lib/rede/imagemDoJogo.ts`): logo, "Jogo aberto", título, grupo, dia, hora, local, quadra/areia, público, formato, nível, valor por convidado, vagas (ou lista de espera) e o endereço do site; sem nome de ninguém. Compartilha com o link na legenda; sem essa opção, baixa e copia o link. No app, o "Convidar para o jogo" do amador (Convite, lista vazia) manda a mesma imagem (`BotaoDeDivulgacao` em `LinksDoJogo`, `DivulgacaoDoJogo` sem os dados da busca, vagas nulas = "Vagas abertas"), com o convite e o link na legenda; no computador baixa a imagem e abre o WhatsApp com o texto (pedido do Guilherme, 22/12/2026). Jogo aberto no site (`jogos_na_rede.aberto`, `useLinkDoSite`): a legenda do convite e a da lista levam o link do site `#/j/<id>` para se inscrever; fora do site, o link do grupo (/c). **Nomes de quem vai** (pedido do Guilherme, 22/12/2026): o cartão da Agenda do app mostra o nome ou apelido de cada confirmado (`VagasDoJogo`, até 16 e "+N"), no lugar das bolinhas com iniciais; o site NÃO: a página é pública e há menores nos grupos, então segue só com as iniciais (a 077 mostrou o primeiro nome por minutos; a 078 voltou atrás, decisão do Guilherme). No site o preço leva "convidado" e o mensalista vê "sem cobrança pelo site". Jogo avulso (migração 080, `rede_jogo_json` devolve `avulso`): o site diz "por pessoa", inclusive para o mensalista, que confirma pelo site e é cobrado pelo organizador ao finalizar; sem a 080, segue como semanal. **Lista aberta sem limite no site** (migração 081, pedido do Guilherme em 22/12/2026): com a lista Aberta o formulário não pede "Vagas para quem é de fora" e grava `jogos_na_rede.vagas` nulo; com `events.slots` também nulo, `rede_livres` devolve 999 e `rede_jogo_json` manda `semLimite`, e o site mostra "Vagas abertas" (sem bolinhas vazias nem "N/M"). O rodapé da imagem de divulgação tem duas linhas (o endereço comprido cobria o texto). **Fila de espera com o jogo lotado** (migração 094, pedido do Guilherme em 25/12/2026: "pode fazer, depois revisamos na prática"): jogo com plano lotado não desliga mais o "Quero jogar": o pedido entra como `espera` (sem pagar, a mesma situação da 076). Abriu vaga, `rede_vencer` chama o primeiro para pagar com o prazo do jogo (entrada com aprovação: a espera vai ao organizador só quando há vaga); não pagou, vence e chama o próximo. Gatilho `zz_rede_espera_ao_liberar` em `attendance` (saiu do "vou") e em `pedidos_de_vaga` (reserva/confirmado cancelado, recusado ou vencido) chama a espera na hora; prazo vencido anda na leitura do pedido ou do Convite. O administrador recebe aviso no celular quando alguém sai da espera; o atleta do site não tem aviso no celular, acompanha pela página e por Meus jogos. O Grátis segue sem espera. **Lista de espera no site** (migração 075, pedido do Guilherme em 22/12/2026): `rede_jogo_json` devolve `convidadosEntramEm` (fase só de mensalistas: `promover_em` no futuro sem `promovido_em`) e `listaFechada`; o cartão da busca e a página do jogo mostram o aviso âmbar "Lista de espera para convidados" (`AvisoDeEspera` em `components/rede/Rede.tsx`). Só aviso: o pedido de vaga segue igual. **Espera sem pagar e e-mail na ficha** (migração 076, decisões do Guilherme em 22/12/2026): na fase só dos mensalistas o pedido pelo site vira `espera` (sem Pix, mesmo lotado; `rede_fase_mensalistas`); acabada a fase, `rede_vencer` passa os primeiros, na ordem do pedido, para `pagar` com o prazo do jogo até as vagas que sobram (entrada com aprovação: a espera toda vai para `aprovacao`). No site é a situação `fila` ("Entrar na lista de espera"). Conta ligada a mensalista cancela sozinha o pedido sem pagamento daquele grupo (gatilho `rede_mensalista_ligado`). Na ficha do jogador amador (`ContaDoSite`), sem conta ligada, o administrador digita o Gmail (`ligar_conta_por_email`, `players.conta_email`): conta existente liga na hora; senão liga quando a pessoa entra no site com esse e-mail (`rede_ligar_pelo_email`, chamada por `rede_sou_mensalista` e `rede_ficha_do_grupo`). E-mail já usado por outro cadastro do grupo é recusado. **Entrar com código no e-mail** (decisão do Guilherme, 22/12/2026, para quem não tem Gmail): em `/rede/entrar`, "Entrar com outro e-mail" usa `signInWithOtp`/`verifyOtp` (código de 6 a 8 números). Só aparece com `VITE_ENTRAR_COM_EMAIL=1`, porque o e-mail padrão do Supabase só entrega para a equipe do projeto (2 por hora): precisa de SMTP próprio e do modelo "Magic Link" com `{{ .Token }}`. Ligado em produção em 22/12/2026: SMTP do Brevo (`smtp-relay.brevo.com`, remetente o Gmail do Guilherme), código nos modelos Magic Link e Confirm signup, variável na Vercel. O login do administrador (`/entrar`) segue só Google. **Mensalista entra direto pelo site** (migração 074, pedido do Guilherme em 22/12/2026): conta ligada a um MENSALISTA do grupo do jogo (`players.user_id`) não vê "Quero jogar" nem paga: a página do jogo mostra "Vou"/"Não vou poder ir" (`rede_sou_mensalista`, `rede_mensalista_responder`, com as regras do link dos mensalistas: lista fechada = espera, chamado aceita, atraso não entra; sem a conferência do aparelho) e `/j/:id/vaga` volta ao jogo. Convidado ligado e conta sem ligação seguem pedindo vaga. Sem a 074, tudo como antes. **Conta do site × cadastro do grupo** (migração 069, bug do Guilherme em 22/12/2026: pediu pelo site e virou um convidado novo em vez do mensalista que já era): o cadastro não guarda e-mail, então o pedido mostra ao organizador quem do grupo parece ser a pessoa (mesmo WhatsApp, nome ou apelido; `rede_cadastro_json`), mais "Escolher no cadastro do grupo", e o "É ele" (`rede_ligar_cadastro`) grava a conta em `players.user_id` — dali em diante o Gmail é reconhecido sozinho. Nunca junta sozinho (opção escolhida pelo Guilherme). Se o site já tinha criado o duplicado, junta: lista, pagamentos, cobranças e pedidos passam para o cadastro de sempre e o duplicado é excluído (deleted_at, viaja). **Conta na ficha** (migração 070, pedido do Guilherme): a ficha do jogador amador (`PlayerSheet`) mostra "Conta do site" com o e-mail (`conta_do_jogador`, só administrador) e "Desligar" (`desligar_conta_do_jogador`), para quando a pessoa troca de conta Google; desligada, o próximo pedido volta a sugerir o cadastro. Trocar o WhatsApp não quebra nada: a ligação é pela conta, o número só serve à sugestão. **Nascimento digitado em DD/MM/AAAA** (pedido do Guilherme, 22/12/2026: o campo nativo seguia o idioma do navegador e aparecia MM/DD): `CampoNascimento` na ficha do site, no link de cadastro `/r`, no link do atleta `/a` e na ficha do jogador amador; guarda AAAA-MM-DD. A ficha do profissional não mudou. **Ficha do site só para quem é novo** (migração 071, pedido do Guilherme em 22/12/2026: um atleta do grupo caiu na ficha inteira): obrigatórios só nome, WhatsApp e nascimento (o nascimento descobre o menor, que precisa do responsável); posição, nível e onde joga são opcionais (`atletas.posicao`/`nivel` aceitam nulo). Conta já ligada a um cadastro do grupo pula a ficha: `rede_ficha_do_grupo()` devolve nome, apelido, WhatsApp, nascimento, posição e nível do cadastro, e o site grava a ficha sozinho (faltando o nascimento, ou menor, abre o formulário já preenchido). O "É ele" completa posição, nível e apelido em branco da ficha com o cadastro. Sem a 071, segue como antes (a leitura do grupo devolve nada). **Convite do mensalista** (migração 072, pedido do Guilherme em 22/12/2026): em Novo atleta, "Ligar as contas do site" (`LinkDasContas`) manda no WhatsApp o link `/#/g/<groups.conta_code>` (`ContasDoGrupoPage`); a pessoa entra com o Google (volta direto ao link, sem ficha), toca no próprio nome ("Quem é você?", só nomes sem conta, sem telefone nem nascimento) e pede a ligação (`rede_pedir_ligacao`, tabela `ligacoes_de_conta` sem grant, um pedido por conta e grupo). O administrador confirma no topo de Atletas ("Contas do site para confirmar", `LigacoesDeConta`: "É ele"/"Não é", com o e-mail e o nome do Google; avisa quando outra conta pediu o mesmo nome). `aprovar_ligacao` grava `players.user_id` e completa a ficha do site como o "É ele". Nunca liga sozinho. Sem a 072, o cartão e o link não aparecem. Sem a 066, a busca fica vazia e o cartão não aparece. Sair em "Meus jogos" sai da conta inteira. Jogos e pedidos seguem de
exemplo. Fluxo do jogador desenhado com o
Guilherme passo a passo: `/buscar` (e `/` sem sessão: a página inicial que explica o site, refeita em 22/12 a pedido do Guilherme), `/jogos` (resultados), `/j/:id`, `/j/:id/vaga`,
`/j/:id/pagar`, `/j/:id/avaliar`, `/rede/entrar`, `/meus-jogos`,
`/rede/organizador` (pedidos com nota, conferência do Pix, avaliação dos
convidados, regras do jogo) e `/planos`, `/planos/amador`,
`/planos/profissional`. Regras decididas: conta única (todo mundo atleta, vira
administrador ao criar grupo); atleta não paga a plataforma; quem vem pela
busca paga SEMPRE antes, por Pix direto ao organizador, com comprovante e
conferência; prazo de pagamento é campo de cada jogo; falta ou desistência,
o adm devolve ou deixa crédito; nota do convidado (1–5 + etiquetas, aparece
com 3 avaliações, só para organizadores), mão dupla como no Airbnb.

## Mapa

```
src/
  lib/
    sports.ts       Config de cada esporte: posições, tamanhos de time
    rotation.ts     Sistemas do vôlei (6x0, 4x2, 6x2, 5x1, fixo)
    draw.ts         Algoritmo de sorteio balanceado + cores de time
    volley.ts       Catálogo de fundamentos, regras de set
    volleyStats.ts  Estatísticas derivadas dos rallies + paleta dos gráficos
    stats.ts        Estatísticas genéricas (V/E/D, presença, sequência)
    share.ts        Texto formatado para WhatsApp
    court.ts        Quadra, rodízio, validação da escalação
    pro.ts          Categorias, naipe, idade, atleta → Player
  store/
    useAppStore.ts    Jogadores amadores, esporte, settings, elencos
    useProStore.ts    Elenco profissional, filtro, última escalação
    useMatchStore.ts  Partida ao vivo + partidas encerradas
    useRoster.ts      Os dois cadastros juntos, para achar nome por id
    useHydrated.ts    Espera a leitura do localStorage — ver Armadilhas
  pages/            Uma página por rota
  components/
    ui/ players/ sports/ scout/ charts/
  types/index.ts    Todos os tipos do domínio
```

## Dois modos

A rota `/` é um menu com **Amador** e **Profissional**. `useAppStore.mode`
guarda a escolha.

- **Amador** (`/amador`) — pelada: cadastro, presença, sorteio, placar.
  Os três esportes.
- **Profissional** (`/profissional`) — treinador: elenco com categoria,
  naipe, nascimento, altura, peso e posição; escalação manual
  (`/profissional/escalacao`) com quadra, reservas, líbero, rodízio, placar e
  scout já em modo atleta. **Só vôlei** — entrar nesse modo força
  `sport = 'volei'`.

**Os cadastros são separados — são praticamente dois apps.** O amador vive em
`useAppStore.players` (e no futuro será confirmado por link no WhatsApp); o
profissional em `useProStore` (`timecerto:pro:v1`), com dados que ninguém
pede numa pelada. Um não aparece no outro.

O que ainda é compartilhado é o motor da partida: placar, scout, resumo e
estatística falam `Player`. O atleta profissional entra neles por
`proToPlayer`, e essas telas acham nomes por `useRoster()`, que junta os dois
cadastros. Não leia `useAppStore.players` numa tela de partida — o nome do
atleta profissional some.

A partida encerrada guarda `Match.mode`; o histórico de cada modo mostra só as
suas. Partida sem `mode` é de antes da separação e conta como amador.

**Idade nunca é guardada**: guarda-se `birthDate` e `ageOn` calcula. A
categoria é sugerida pelo **ano** de nascimento (`suggestAgeGroup`), como as
federações contam — Sub-17 é quem completa no máximo 16 no ano. Master nunca
é sugerido, é escolha. Depois que alguém escolhe a categoria à mão, a data não
a sobrescreve; o formulário só mostra a sugestão ao lado.

O filtro de categoria e naipe do elenco é o mesmo recorte que a escalação usa
como "disponíveis".

## Regras do domínio — não invente, confira aqui

### Sorteio (`lib/draw.ts`)

Quatro camadas, nesta ordem:

1. Goleiros (futebol) e levantadores (vôlei) primeiro, em serpentina do mais
   forte ao mais fraco. **Todos** os especialistas são distribuídos, não só os
   exigidos pelo sistema — sobrando levantadores, a diferença entre times nunca
   pode passar de 1. Concentrar especialistas foi um bug real, não repita.
2. O resto é ordenado por nível (5→1) com embaralhamento **dentro** de cada
   faixa. É isso que impede dois sorteios seguidos de darem o mesmo time.
3. Cada jogador entra no time com menor soma de estrelas que ainda tem vaga,
   com preferência por times que precisam da posição dele.
4. Roda 40 vezes e devolve o de menor desequilíbrio. Sai cedo no perfeito.

No vôlei, **o sistema de jogo manda no sorteio**: `settersNeeded(rotation)`
define quantos levantadores por time. 6x0 não reserva ninguém, 5x1 e fixo
pedem 1, 4x2 e 6x2 pedem 2. Não existe mais o toggle binário de levantador.

### Quadra e rodízio (`lib/court.ts`)

Numeração oficial: `4 3 2` na rede, `5 6 1` no fundo. **A 1 saca.** O rodízio é
horário — quem está na 2 vai para a 1, a 1 vai para a 6, e assim por diante.
`rotateCourt` implementa isso; seis chamadas voltam ao início.

`validateLineup` cobra o sistema de jogo: número de levantadores em quadra,
posições vazias, jogador repetido, e avisa quando os dois levantadores de um
4x2/6x2 não estão opostos (três posições de distância no ciclo `1,6,5,4,3,2`).

Erro bloqueia o início da partida; aviso só alerta.

### Quadra durante a partida

**Quem está onde é DERIVADO dos rallies, nunca guardado.** O set guarda só
`Game.lineup`: a quadra do primeiro saque, quem sacou primeiro e a lista de
substituições com o rally em que cada uma entrou. `courtStateAt` refaz o set
a cada render. É isso que mantém o `undoRally` certo sem código extra — guardar
a quadra atual exigiria desfazer rodízio à mão.

O time gira só no **side-out**: ganhar o ponto sobre o saque do adversário.
Ponto no próprio saque mantém o sacador. O sistema `fixo` conta a rotação mas
não mexe na quadra.

Antes do primeiro ponto do set, trocar alguém de lugar é **ajuste de
escalação** (`setStartCourt`) e não gasta substituição; o primeiro saque também
só pode ser escolhido nessa hora. Depois, é `substitute`, contado contra o
limite de 6 por set — o app avisa quando passa, mas não bloqueia.

O set seguinte começa com a escalação **inicial** do anterior e o primeiro
saque alternado. Desfazer tira primeiro a substituição feita depois do último
ponto, e só então o ponto.

No scout do atleta, "quem fez?" lista só quem está em quadra mais o líbero.

### Correção do placar

No cartão de cada time, **+** fica acima do número e **−** abaixo, nos dois
modos; o meio do cartão continua sendo o toque que abre o scout. O `+` marca um
ponto `indefinido`, sem abrir o scout. O `−` (`removePoint`) tira o **último
ponto daquele time**, mesmo que não seja o último rally: reconta o placar
gravado nos rallies seguintes, puxa uma casa para trás as substituições feitas
depois dele e reabre o set se ele tinha fechado. Como a quadra é derivada,
rodízio e saque se corrigem sozinhos.

### Scout de vôlei (`lib/volley.ts`, `types/index.ts`)

**Scout só no profissional** (Guilherme, 25/12/2026: "as ferramentas
avançadas somente para o profissional"; para cada esporte, antes um estudo
das regras e de como os técnicos trabalham). No amador (`!live.pro`) o placar
é só placar: tocar no time marca o ponto, a engrenagem tem só "Set até" e o
link, e a partida antiga reaberta com scout também marca em 1 toque. Saíram do
amador: o cartão e a aba Estatística do jogo, os gráficos e o PDF do resumo,
pontos/saldo/gráficos no perfil do atleta, o "Sistema de jogo" da partida
rápida e o Histórico ("não precisa Histórico no amador": botão da Agenda some
e `/historico` leva à Agenda). Nada foi apagado: os rallies antigos seguem
gravados.

O modelo inteiro se apoia numa dualidade: **todo ponto é mérito de quem marcou
(`kind: 'ponto'`) ou erro do adversário (`kind: 'erro'`).** Não existe terceira
opção. Toda estatística sai daí — não crie um terceiro tipo.

Os botões são ordenados por frequência real de jogo (ataque ~45%, erro de
ataque ~20%, erro de saque ~15%, bloqueio ~8%, ace ~5%). Ordem alfabética ou
"lógica" atrasa o registro e a pessoa abandona.

Três níveis de detalhe (`ScoutMode`): `placar` (1 toque), `time` (2 toques),
`atleta` (3 toques). Existem porque um set de 25 no modo atleta são 75 toques —
um técnico faz, um jogador de pelada não. Nunca remova a saída
"Só marcar o ponto": sem ela a pessoa trava e larga a ferramenta no meio.

Time convidado sem elenco cadastrado não recebe a pergunta de autoria.

### Dinheiro

Sempre em centavos, inteiro. Nunca float.

## Convenções

Interface e comentários em **português**. Nomes de código em inglês quando for
termo técnico (`playerId`, `teamSize`), em português quando for domínio
brasileiro (`levantador`, `rodizio`).

Mobile-first. Alvos de toque grandes — o app é usado em pé, olhando para a
quadra. Largura de referência: 390px.

Tema escuro, único. Tokens em `src/index.css` sob `@theme`: `brand-*` (verde)
e `ink-*` (cinzas). Não use cores cruas do Tailwind para a interface.

**Texto sobre a cor da posição é branco** (pedido do Guilherme, 14/12/2026:
"a cor da fonte atual não dá destaque"), com sombra leve (`textShadow`):
quadra e reservas da escalação, folha de escolher o jogador, quadra do
placar (`CourtPanel`) e "quem fez" do scout (`PointSheet`). Na folha, quem
já está em quadra escurece a cor (sombra interna), não fica transparente.

Gráficos usam a paleta validada em `lib/volleyStats.ts` (`SERIES`, `STATUS`) —
ela passou por checagem de contraste e daltonismo contra o fundo escuro. Não
troque por cores escolhidas no olho.

Nunca deixe o número sozinho. Toda estatística vem com a leitura do que ela
significa — é isso que separa este app de um placar.

## Armadilhas já pagas

**Mensagem para o grupo do WhatsApp.** `wa.me` não aponta para grupo, e o
WhatsApp não deixa abrir um grupo com o texto já escrito. Testado em
12/11/2026: copiar a lista e abrir o grupo pelo link de convite (a pessoa cola
e envia) foi recusado pelo Guilherme — "se não dá para enviar o texto direto
no grupo, não faz sentido". "Mandar a lista no grupo" e o convite seguem no
`wa.me` com o texto pronto. Postar sozinho: robô bane; API oficial de grupos
da Meta só serve a grupos criados pela empresa e é paga.

**Dois WhatsApps no Android** (19/11/2026). Com WhatsApp e WhatsApp Business,
o `wa.me` abre o que o Android tem como padrão ("Sempre"), e o site não
consegue fazer o Android perguntar de novo. Nos botões de lista do link
(`GuestGroupPage`), o Android abre pelo pacote (`lib/whatsapp.ts`, intent do
Chrome): o comum por padrão, e "Tem dois WhatsApps? Mandar pelo WhatsApp
Business" troca e fica lembrado no aparelho. O site não sabe quais apps estão
instalados, então o link aparece em todo Android. Sem o app escolhido, cai no `wa.me`. iPhone e
computador seguem no `wa.me`. O app todo abre por ali (`abrirWhatsappComTexto`,
com telefone quando há): `shareOnWhatsApp`, cobranças, chamar da espera, fim do
dia. O administrador escolhe em Ajustes › WhatsApp deste celular (só Android).

**Tela em branco** (Guilherme, 14 e 15/12/2026). O app inteiro estava num
`Suspense` com `fallback={null}` e sem barreira de erro: pedaço (chunk) que
não chegava depois de um deploy, ou erro ao montar uma tela, deixava só o
fundo azul. Hoje `ProtecaoDeTela` (`components/ui/ProtecaoDeTela.tsx`) envolve
o app: erro de carga recarrega uma vez (marca de 30 s, a mesma do
`vite:preloadError` em `main.tsx`) e, se voltar, mostra "Tem versão nova do
app" com "Recarregar"; outro erro mostra "Esta tela não abriu", a mensagem e
"Recarregar"/"Voltar ao início". O `Suspense` de fora e o do `TabLayout`
mostram `Carregando`, com "Recarregar" depois de 8 s.

**Recarga só em pedaço que não carregou** (15/12/2026, mapa de fluxos). O Vite 8
embrulha a corrente `import('@/lib/cloud').then(...)` inteira, então um erro de
rede da nuvem também dispara `vite:preloadError`. Recarregar em qualquer erro
fazia o "Novo jogo" recarregar o app sem internet. `main.tsx` só recarrega
quando a mensagem é de módulo/CSS que não carregou; o resto segue para o
`.catch` de quem chamou.

**Mapa de fluxos, lote 1** (15/12/2026, aprovado pelo Guilherme): "Fechar
times" fecha também a lista dos links (jogo aberto, com nuvem); a seta da
Partida rápida volta ao jogo ou à Agenda, e o resumo sem jogo e o placar
descartado voltam à Agenda do modo, não ao Início; resumo aberto pelo
Histórico volta ao Histórico (`state.doHistorico`); a página Finalizar o jogo
não abre mais a janela de confirmação do navegador (a página é a
confirmação); no jogo finalizado, "Reabrir o jogo", "Lançar a diária" e
"Cobrar as diárias" são botões de 44 px.

**Hidratação.** `localStorage` não é lido instantaneamente. Qualquer página que
redirecione quando não encontra algo (`<Navigate>`) precisa esperar
`useHydrated()` antes de decidir. Sem isso o app expulsa o usuário para a home
e — pior — perde a partida em andamento quando o app é reaberto.

**Corrida de redirecionamento.** Ao encerrar a partida, o store zera `live` e o
redirecionamento de segurança do placar dispara antes da navegação chegar,
engolindo a tela de resumo. `ScoreboardPage` usa um estado `leaving` para isso.

**Overflow horizontal.** Linha com botão de largura fixa ao lado de conteúdo
flexível estoura a viewport no celular. Use `flex-wrap`, `min-w-0` e `shrink-0`.

**Grants em tabela nova (Supabase, desde 30/10/2026).** O Supabase deixou de
dar acesso automático pela API a tabela nova no schema `public`. Toda migração
que cria tabela traz os GRANTs na mesma migração, senão o app recebe
"permission denied for table". Regra: `anon` nada (links passam pelas funções
`guest_*`), `authenticated` só os verbos que o app usa direto e que têm
política RLS, `service_role` tudo (Edge Functions). Modelo pronto em
`supabase/modelo_tabela_nova.sql`. Ao recriar o banco (projeto novo, preview,
`db reset`), rode `supabase/grants.sql` depois do esquema e das migrações e
acrescente nele cada tabela nova.

## Testes

Não há suíte automatizada. O padrão usado até aqui, e que funciona bem:

- Lógica pura (sorteio, estatísticas): script `tsx` avulso com cenários
  montados à mão, rodado com `npx tsx --tsconfig tsconfig.app.json`, conferindo
  invariantes (quantos levantadores por time, se todos foram alocados, se a
  variedade entre sorteios é suficiente). Foi assim que os bugs do sorteio
  apareceram.
- Fluxo de tela: Playwright em viewport 390x844 contra `npm run preview`,
  clicando o caminho real e tirando screenshot. Foi assim que os dois bugs de
  navegação apareceram. Escute `pageerror` e `console`.

Apague os scripts de teste avulsos antes de commitar.

## Deploy

GitHub `gmuller1977/timecerto` → Vercel, build automático no push para `main`.
Produção: https://timecerto-theta.vercel.app

`vercel.json` define build, headers do manifest e cache dos assets.

## Fase 2 — o que falta

Feito: login do organizador, grupo na nuvem, convites, presença, e jogos,
sorteios e partidas entre aparelhos (migração 013).
Falta: resultados no link (as partidas sobem em `matches.dados`, mas
`guest_matches` lê `games`/`rallies` e devolve vazio — o convidado ainda não vê
resultados), login por WhatsApp, financeiro do grupo, ranking.
O esquema está em `supabase/schema.sql` com RLS por grupo e papéis
(dono/organizador/jogador).

### Pendências anotadas (26/09/2026)

- **Testar os avisos no celular num aparelho de verdade.** A configuração
  foi toda feita em 25/09 (migração 016, segredos VAPID, Edge Function
  `enviar-aviso` — endereço automático `clever-resp…` —, webhook
  `avisar-celular` e `VITE_VAPID_PUBLIC_KEY` na Vercel, conferida no build
  publicado). Falta o teste ponta a ponta: um Android ativa "Me avise pelo
  celular" no link e o administrador manda "Avisar pelo celular". Se não
  chegar: `avisos.enviado_em` vazio = webhook; `resultado` com falhas = ver
  os logs da função.
- **Ideia do Guilherme, só para avaliar: avisos direto no WhatsApp**, em vez
  de (ou além de) notificação do navegador — um "agente" que manda as
  atualizações e talvez receba "vou / não vou" pela conversa. O caminho
  oficial é a WhatsApp Business Platform (Cloud API da Meta): número próprio
  do app, conta Business, mensagem iniciada pelo app só com modelo aprovado
  e opt-in de quem recebe, cobrança por mensagem conforme a categoria.
  Automação de conta pessoal (bibliotecas não oficiais) viola os termos do
  WhatsApp e arrisca banir o número — descartado. **Decidido em 26/09/2026:
  fica a notificação no celular**; o WhatsApp oficial só volta à mesa se, na
  prática, o "abriu vaga" ficar sem resposta com frequência.

O ponto mais delicado dessa fase: **o scout não pode parar por falta de
internet.** Ginásio tem sinal ruim. Qualquer sincronização precisa ser
otimista, com fila local e reconciliação depois — nunca bloquear o registro
de um ponto esperando rede.
