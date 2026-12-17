# PROTECTTÚ — como publicar

## 1. Firebase (5 minutos)
1. console.firebase.google.com → o seu projeto → **Build → Authentication → Sign-in method → Anónimo → Ativar**.
2. **Authentication → Settings → Authorized domains** → adicione `SEU-UTILIZADOR.github.io`.
3. **Build → Realtime Database → Criar base de dados** → separador **Regras** → cole o conteúdo de `database.rules.json` → **Publicar**.
4. ⚙ **Configurações do projeto → Seus apps → Web (`</>`)** → copie a config para `firebase-config.js`.
   O `apiKey` correto começa por `AIza…` (o valor antigo `1:…:android:…` era um App ID Android).
5. (Recomendado) Google Cloud → Credenciais → restrinja a chave a `https://SEU-UTILIZADOR.github.io/*`.

## 2. GitHub Pages
Envie **todo o conteúdo desta pasta** para a raiz do repositório (Settings → Pages → branch main / root).
Apague os ficheiros antigos: `app.html`, `app.js`, `login-comunidade.html`, `pricipal.html`.

## 3. Depois de cada atualização
Aumente `CACHE_VERSION` em `sw.js` para os telemóveis receberem a versão nova.

## Notas
- Entrada: `index.html` (efeito) → `home.html` (painel). A app instalada abre direto em `home.html`.
- A web **não envia SMS sozinha**: o S.O.S abre a app de SMS com o texto pronto e a pessoa carrega em Enviar.
- Se o utilizador limpar os dados do browser, perde a identidade anónima e entra outra vez com a senha.

## Central de Controlo (só administrador) — `central.html`
1. Authentication → Sign-in method → ativar **E-mail/Senha**.
2. Authentication → Users → **Adicionar utilizador** (o seu e-mail + palavra-passe forte). Copie o **UID**.
3. Realtime Database → Dados → adicione `admins` → `COLE_O_UID` = `true` (booleano).
4. Publique de novo as regras de `database.rules.json`.
5. Abra `…/central.html`. Bloqueia sozinha após 15 min sem atividade.

## Polícia na Central
Na Central (coluna da direita) registe as unidades: nome, número e posição (botão "Marcar posição no mapa").
Quando um S.O.S fica sem resposta mais do que o tempo escolhido, a Central mostra a unidade mais próxima com Ligar e SMS.
**Republique as regras** (`database.rules.json`): há uma secção nova `config/police`.

## Anti-roubo (novo)
1. Republique `database.rules.json` (novas secções: `chat`, `anti`, `antiSecret`, `antiProof`, `antiPub`, `presence`).
2. Na app: **Anti-roubo** → preencha a ficha (IMEI com `*#06#`) → guarde o **código de recuperação** (aparece uma vez; não fica no telemóvel).
3. Marque «Ativar localização anti-roubo» e ative o **Guardião** em S.O.S. Com a app aberta, envia posição + bateria de 3 em 3 min.
4. Roubo: noutro aparelho abra **Anti-roubo → código de recuperação → Marcar como ROUBADO**. A Central (aba Anti-roubo) também mostra e marca.
5. Entregue sempre o relatório à polícia; não recupere o aparelho sozinho.

## Comunidade
Abas: Alertas · Conversa · Membros · Sobre (inclui «Como funciona»). Alarme comum: o S.O.S toca em todos os membros com a app aberta (cada utilizador pode desligar em S.O.S).

## Instalar em qualquer telemóvel (novo)
- **Site/PWA:** abra o endereço; Android/Chrome mostra «Instalar»; iPhone/Safari → Partilhar → Adicionar ao ecrã principal. A página `convite.html` explica e instala.
- **Convite por QR:** menu **Convidar** (Comunidade ou Início). O QR é gerado no aparelho e abre `convite.html?c=<comunidade>` → instala → abre «Entrar» já com o nome da comunidade. A senha **não** vai no QR.
- **Endereço público:** em *Convidar* guarde o endereço real do site (https://…). Com endereço local o QR não funciona noutros telemóveis.
- **Logo:** substitua `images/logo-source.png` e corra `python3 tools/make-icons.py`.
- **App nativa (Android/iPhone):** pasta `mobile/` — ver `mobile/README-MOBILE.md`.

## Central (administrador)
Botão «Acesso do administrador» no fim da página Início, ou `central.html`. Se não conseguir entrar, a página mostra o que falta e o seu **UID**.


---
## Novidades (dezembro 2026)

### ENTRADA NA CENTRAL POR E-MAIL E PALAVRA-PASSE
Já não precisa de copiar UIDs. Faça uma vez:
1. Firebase → Authentication → Sign-in method → ativar **E-mail/Senha**; em *Settings → User actions* **desative o registo de novos utilizadores**.
2. Authentication → Users → **Add user** com o seu e-mail e a sua palavra-passe.
3. `python3 tools/set-admin-email.py o-seu@email.com` e **publicar** o `database.rules.json` (Realtime Database → Regras).
4. Entre na Central. Se pedir, use «Enviar e-mail de verificação», abra a mensagem e carregue em «Já verifiquei».
(O método antigo — nó `admins/UID = true` — continua a funcionar.)

### Central: globo 3D e tabelas
Visão geral (anel) e separador **Mapa**: globo que se arrasta e aproxima; **ciano** = utilizador, **vermelho a pulsar** = S.O.S ativo (últimas 24 h, não tratado), **laranja** = aparelho roubado, **azul** = polícia. Ao lado, tabelas de **todas as comunidades** e de **todos os utilizadores com a sua comunidade**; clicar numa comunidade filtra, clicar num utilizador aproxima o globo. Botão «Ruas» mostra o mapa de ruas.
A posição de um utilizador só aparece se ele a **partilhar** (Comunidade → Sobre → «Partilhar a minha posição…», desligado por defeito) ou se tiver enviado um alerta com posição.

### Segurança (utilizador) e Segurança (Central)
- Ecrã **Segurança**: nível de risco da zona, mapa de zonas (células de ≈550 m: vermelho/amarelo/verde, com base nas ocorrências reportadas nos últimos 60 dias), reportar ocorrência (posição arredondada a ≈100 m, 1 por 2 min), conselhos, pesquisa de respostas, perguntas à Central e avisos da Central.
- Central → **Segurança**: publicar avisos (para todos ou para uma zona), responder às perguntas, moderar/apagar ocorrências.
- Regras novas em `database.rules.json` (`incidents`, `notices`, `questions`, posição na `presence`) — **republique-as**.

### Chamadas
Botões **Ligar** (`tel:`) nos contactos do ecrã S.O.S e nos membros da comunidade. Na app Android, com a permissão «Fazer chamadas», liga diretamente; o S.O.S manual também envia os SMS sozinho (permissão SMS). Chamadas de voz pela Internet dentro da app **não** estão incluídas.

### Testes
`pip install playwright && playwright install chromium && python3 tests/run_tests.py` — 47 verificações (chat, S.O.S, SMS, alarme para a comunidade, Central, Segurança) contra uma base de dados **simulada**. Não testam o Firebase real, as regras nem a app Android.


### SMS DE SOCORRO IMEDIATO (app Android)
Ao premir o S.O.S (ou quando o Guardião dispara), a app Android **toca a sirene e envia logo o SMS a todos os contactos**, sem abrir a app de mensagens e sem esperar pelo GPS: o 1.º SMS leva a última posição conhecida (ou «localização a seguir»); quando o GPS responde, segue um 2.º SMS com a localização atualizada (só se a posição mudou mais de 150 m).
Requisitos: instalar a **app Android** (APK), conceder a permissão de **SMS** e ter **saldo** no cartão. Em «Guardião em segundo plano» há o botão **Enviar SMS de teste aos contactos** — faça-o uma vez para confirmar.
Na versão web/PWA o sistema **não permite** enviar SMS sozinho: a app de mensagens abre já preenchida e é preciso carregar em «Enviar». No iPhone não é possível em nenhuma versão.
O envio nativo (Java) foi verificado quanto à sintaxe e a lógica da app foi testada com uma ponte Android simulada; falta testar num telemóvel real.


### PUBLICAR NO GITHUB PAGES
1. Use o **`protecttu-site.zip`** (só o que o site precisa; ≈60 ficheiros, abaixo do limite de 100 por envio do GitHub). Envie **todos** os ficheiros e a pasta `images`, **substituindo** os antigos: misturar versões antigas e novas é a causa mais comum de botões que deixam de funcionar.
2. Abra **`https://O-SEU-SITE/diagnostico.html`**: diz que ficheiros **faltam** e quais estão **desatualizados** (versão antiga). Depois de corrigir, carregue em «Limpar a cache da app e recarregar».
3. O mapa de ruas (`leaflet.js`) é opcional: se faltar, o resto continua a funcionar.
4. Se os ficheiros estão no GitHub mas dão 404, crie um ficheiro vazio `.nojekyll` na raiz do repositório.

### NÃO CONSIGO CRIAR COMUNIDADES
1. Abra **`https://O-SEU-SITE/diagnostico.html`** e carregue em **«Testar o Firebase agora»**. Faz, passo a passo, o mesmo que a app (configuração, login anónimo, ligação à base de dados, criar e apagar uma comunidade de teste) e diz **qual passo falha e o que fazer**:
   - *Login anónimo* falha → Firebase → Authentication → Sign-in method → **Anónimo** → Ativar.
   - *Ligação à base de dados* falha / «não respondeu» → o `databaseURL` em `firebase-config.js` tem de ser **exatamente** o endereço de Realtime Database → Dados (com a região) e a base de dados tem de estar criada.
   - *Criar comunidade de teste* falha com PERMISSION_DENIED → as regras. Realtime Database → Regras → cole **`database.rules.json`** → Publicar. Se o Firebase mostrar um **erro vermelho**, o ficheiro foi recusado e as regras antigas continuam ativas: publique então **`database.rules.simples.json`** (mesma segurança de dados; o administrador da Central é definido só por `admins/UID = true`).
2. O nome da comunidade tem de ter 3–40 caracteres e não pode já existir. O seu nome: 1–40 caracteres.
3. O site tem de abrir por **https://** (a senha é protegida com a API de cifra do navegador, que só existe em páginas seguras).
4. O login anónimo **não** exige «Authorized domains» (isso só é preciso para login com Google/e-mail).
5. O criador pode agora **apagar** a sua comunidade (regras novas); os testes das regras estão em `tests/rules_test.js` (`npm install targaryen && node tests/rules_test.js`, ou `RULES=database.rules.simples.json node tests/rules_test.js`).
