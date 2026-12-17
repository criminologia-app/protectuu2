// Simula as escritas REAIS da app contra database.rules.json (motor de regras «targaryen»).
// Uso:  npm install targaryen   &&   node tests/rules_test.js
const t = require('targaryen'), crypto = require('crypto'), fs = require('fs'), path = require('path');
const FILE = process.env.RULES || path.join(__dirname, '..', 'database.rules.json');
const rules = JSON.parse(fs.readFileSync(FILE, 'utf8')), EMAIL_MODE = JSON.stringify(rules).includes('auth.token.email');
const NOW = 1790000000000, SV = { '.sv': 'timestamp' }, ADMIN_EMAIL = ((rules.rules.index.$cid['.write'].match(/auth\.token\.email === '([^']+)'/) || [])[1] || 'nenhum@exemplo.com');
const pbk = (cid, pw) => crypto.pbkdf2Sync(pw, 'protecttu:' + cid, 200000, 32, 'sha256').toString('hex');
let db = t.database(rules, EMAIL_MODE ? {} : { admins: { ADM1: true } }, NOW), fails = 0, total = 0;
const U = (uid) => ({ uid, provider: 'anonymous' }), ADM = EMAIL_MODE ? { uid: 'ADM1', provider: 'password', token: { email: ADMIN_EMAIL, email_verified: true } } : { uid: 'ADM1', provider: 'password' }, NOVO = { uid: 'N1', provider: 'password', token: { email: ADMIN_EMAIL, email_verified: false } };
function check(name, res, want) { total++; const ok = res.allowed === want; if (!ok) { fails++; } console.log((ok ? '  ✔ ' : '  ✘ ') + name + (ok ? '' : '   → ' + (res.info || '').split('\n').slice(0, 5).join(' | ').slice(0, 320))); }
function w(name, auth, p, val, want = true) { const r = db.as(auth).write(p, val); check(name, r, want); if (r.allowed && want) db = r.newDatabase; }
function rd(name, auth, p, want = true) { check(name, db.as(auth).read(p), want); }
const cid = 'bairro-luz', k = pbk(cid, 'senha1234'), hash = 'a1b2c3d4e5f60718';
console.log('1) Criar e entrar numa comunidade');
w('criar comunidade', U('U1'), '/communities/' + cid, { meta: { name: 'Bairro Luz', adminUid: 'U1', created: SV }, secret: { joinKey: k }, members: { U1: { name: 'Ana', joined: SV, key: k, phone: '+244923111111' } } });
w('registar no índice da Central', U('U1'), '/index/' + cid, { name: 'Bairro Luz', adminUid: 'U1', created: SV });
w('outro utilizador não cria por cima', U('U2'), '/communities/' + cid, { meta: { name: 'X', adminUid: 'U2', created: SV }, secret: { joinKey: k }, members: { U2: { name: 'Rui', joined: SV, key: k } } }, false);
w('entrar com a senha certa', U('U2'), `/communities/${cid}/members/U2`, { name: 'Rui', joined: SV, key: k, phone: '+244924000222' });
w('senha errada é recusada', U('U3'), `/communities/${cid}/members/U3`, { name: 'Eva', joined: SV, key: pbk(cid, 'errada123') }, false);
rd('membro lê o meta da comunidade', U('U2'), `/communities/${cid}/meta`); rd('não-membro não lê', U('U9'), `/communities/${cid}/meta`, false); rd('ninguém lê o segredo', U('U2'), `/communities/${cid}/secret`, false);
console.log('2) Chat, S.O.S e alarme');
w('membro envia mensagem no chat', U('U2'), `/communities/${cid}/chat/m1`, { uid: 'U2', user: 'Rui', text: 'Olá', ts: SV });
w('não-membro não escreve no chat', U('U9'), `/communities/${cid}/chat/m2`, { uid: 'U9', user: 'X', text: 'spam', ts: SV }, false);
w('S.O.S com posição e contactos (for)', U('U1'), `/communities/${cid}/alerts/a1`, { uid: 'U1', user: 'Ana', text: 'S.O.S', type: 'sos', ts: SV, lat: -8.83, lng: 13.28, for: { [hash]: true } });
w('«Já vi / vou ajudar» (resposta)', U('U2'), `/communities/${cid}/alerts/a1/acks/U2`, SV);
w('resposta em nome de outro é recusada', U('U2'), `/communities/${cid}/alerts/a1/acks/U1`, SV, false);
console.log('3) Presença e posição');
w('anunciar presença', U('U2'), '/presence/U2', { cid, name: 'Rui', ts: SV });
w('partilhar posição aproximada', U('U2'), '/presence/U2', { cid, name: 'Rui', ts: SV, lat: -8.839, lng: 13.289 });
w('posição inválida é recusada', U('U2'), '/presence/U2', { cid, name: 'Rui', ts: SV, lat: 999, lng: 13.289 }, false);
console.log('4) Segurança (ocorrências, avisos, perguntas)');
w('reportar ocorrência', U('U2'), '/incidents/i1', { t: 'assalto', lat: -8.838, lng: 13.288, ts: SV, u: 'U2', d: 'Dois homens de mota' });
w('tipo de ocorrência inválido é recusado', U('U2'), '/incidents/i2', { t: 'xyz', lat: -8.8, lng: 13.2, ts: SV, u: 'U2' }, false);
w('ocorrência em nome de outro é recusada', U('U2'), '/incidents/i3', { t: 'assalto', lat: -8.8, lng: 13.2, ts: SV, u: 'U1' }, false);
rd('qualquer utilizador lê as ocorrências', U('U5'), '/incidents');
w('utilizador comum não publica avisos', U('U2'), '/notices/n1', { title: 'Aviso', text: 'Teste', sev: 'info', ts: SV }, false);
w('administrador (e-mail verificado) publica aviso', ADM, '/notices/n1', { title: 'Aviso', text: 'Teste', sev: 'perigo', ts: SV, lat: -8.83, lng: 13.28, rad: 3 });
if (EMAIL_MODE) w('e-mail NÃO verificado não é administrador', NOVO, '/notices/n2', { title: 'Aviso', text: 'Teste', sev: 'info', ts: SV }, false);
w('utilizador faz uma pergunta', U('U2'), '/questions/U2/q1', { text: 'Posso reportar de forma anónima?', ts: SV });
w('utilizador não se auto-responde', U('U2'), '/questions/U2/q1/answer', 'Sim', false);
w('administrador responde', ADM, '/questions/U2/q1/answer', 'Sim, sem nome.'); rd('utilizador lê a sua pergunta', U('U2'), '/questions/U2'); rd('outro utilizador não lê', U('U5'), '/questions/U2', false);
rd('administrador lê o índice (Central)', ADM, '/index'); rd('utilizador comum não lê o índice', U('U2'), '/index', false);
console.log('5) Apagar comunidade');
w('outro utilizador não apaga a comunidade', U('U2'), '/communities/' + cid, null, false);
w('o criador apaga a sua comunidade', U('U1'), '/communities/' + cid, null);
w('o criador apaga o seu registo no índice', U('U1'), '/index/' + cid, null);
console.log(`\nRESULTADO DAS REGRAS (${path.basename(FILE)}): ${total - fails}/${total} como esperado`); process.exit(fails ? 1 : 0);
