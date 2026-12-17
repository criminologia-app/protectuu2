# PROTECTTÚ — app nativa (Android e iPhone)

A app nativa usa **o mesmo código do site**, dentro de uma «casca» (Capacitor). Assim há uma só base de código.

## O que precisa
- **Android:** um computador com Node.js (versão LTS atual) e o **Android Studio**.
- **iPhone:** um **Mac** com **Xcode** e uma conta **Apple Developer** (99 USD/ano). Não é possível compilar para iPhone em Windows/Linux.
- **Google Play:** conta de programador (25 USD, pagamento único).

## Passos (Android)
```bash
cd mobile
npm install
npx cap add android          # cria a pasta android/ (só uma vez)
npm run icons                # gera ícones e splash a partir de mobile/assets
npm run android              # copia o site, sincroniza e abre o Android Studio
```
No Android Studio: **Build → Build Bundle(s)/APK(s) → Build APK** (para instalar à mão) ou **Android App Bundle** (para a Play Store).

## Passos (iPhone, num Mac)
```bash
cd mobile && npm install
npx cap add ios && npm run icons
npm run ios                  # abre o Xcode → escolher a equipa → Run / Archive
```

## O logo
Substitua `images/logo-source.png` (quadrada, 1024×1024) e corra `python3 tools/make-icons.py` na pasta principal: gera os ícones do site **e** os desta pasta (`mobile/assets`).

## Firebase
No Firebase Console → Authentication → Settings → Domínios autorizados, confirme que `localhost` está na lista (a app nativa corre em `https://localhost`).

## Antes de publicar nas lojas
- Política de privacidade (URL público): descreva localização, IMEI, telefones e conversa.
- Formulário «Segurança dos dados» (Google Play) e «Privacidade da app» (Apple).
- Justificação das permissões de localização.

## Guardião em segundo plano (Android) — já incluído, por testar
`npm run android` agora também corre `npm run native`, que instala na pasta `android/`:
- `GuardianService` — serviço em primeiro plano (notificação «Guardião ativo») que lê o acelerómetro **com o ecrã apagado ou a app fechada**;
- `GuardianPlugin` — a ponte com o site; `BootReceiver` — retoma depois de reiniciar o telemóvel;
- as permissões no `AndroidManifest.xml`.

Na app, em **S.O.S → Guardião em segundo plano**: Ativar → autorizar → conceder permissões (notificações, SMS, localização) → «Desativar otimização de bateria».
Movimento brusco → notificação «Senhor/Senhora X, está bem?» com bip → sem resposta: **sirene no volume máximo, SMS aos contactos com a localização** e, ao abrir a app, aviso à comunidade.

**Não foi compilado nem testado num telemóvel** (só verificada a sintaxe do Java). Teste num Android real e envie-nos os erros do Android Studio, se houver.

**Importante:** o `appId` tem de continuar `ao.protecttu.app` (os ficheiros Java ficam nessa pasta).

### Limites reais
- **iPhone:** a Apple não permite vigiar movimentos em segundo plano. Fica só o «Modo discreto» com a app aberta.
- **Tecno, Infinix, Itel, Xiaomi, Huawei:** estes sistemas desligam serviços em segundo plano. Ative o «arranque automático», bloqueie a app nos recentes e desative a otimização de bateria (a app mostra o estado).
- **Bateria:** o serviço mantém o processador acordado; consome mais.
- **SMS automático e Google Play:** a Google só permite a permissão SEND_SMS a apps de SMS por defeito. Esta versão serve para **instalar o APK diretamente** (fora da loja). Para a Play Store seria preciso outro desenho (envio por servidor).
- **Nunca é 100%:** o sistema pode parar o serviço. Não é um dispositivo de segurança certificado.

## O que a app nativa ainda NÃO faz (fase seguinte)
O **alarme comum noutros telemóveis com a app fechada** (notificações push) e a localização contínua em segundo plano. Só um aparelho real permite testá-los.


## Permissões novas (reconstrua a app)
`CALL_PHONE` (ligar diretamente) e `SEND_SMS` (SMS automático no S.O.S manual). Depois de `npm run sync`/`apply-native`, compile de novo e conceda as permissões no cartão «Guardião» da app. O código Java foi verificado só quanto à sintaxe; teste num telemóvel real.
