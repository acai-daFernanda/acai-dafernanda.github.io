firebase.initializeApp({
  apiKey: 'AIzaSyDDnDQ9i50ikw2FKnapgCT18-NPrhtds6U',
  authDomain: 'acai-da-fernanda.firebaseapp.com',
  databaseURL: 'https://acai-da-fernanda-default-rtdb.firebaseio.com',
  projectId: 'acai-da-fernanda'
});
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
const auth = firebase.auth(), db = firebase.database();
auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
const $ = id => document.getElementById(id);
const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const reais = n => 'R$ ' + Number(n || 0).toFixed(2).replace('.', ',');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const jsq = s => esc(String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
const fmt = p => esc(p.texto).split('\n').filter(l => !l.includes('Tempo estimado')).join('\n')
  .replace(/📍 Endereço: (https?:\/\/[^\s<]+)/, (m, u) => '📍 Endereço: <a href="' + u + '" target="_blank" rel="noopener">' + esc(p.endereco || 'Abrir no mapa') + '</a>')
  .replace(/(Sabor e tamanho|Frutas|Acompanhamentos|Coberturas): (.+)/g, '$1: <mark>$2</mark>');

let pend = {}, fin = {}, aberto = {}, refDia = null, refDisp = null, primeira = true;

let ac;
function sino(){
  try{
    ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume();
    [0, 0.7].forEach(d => [[1, .5], [2.4, .25], [4.1, .12]].forEach(([m, v]) => {
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + d;
      o.frequency.value = 660 * m; o.connect(g); g.connect(ac.destination);
      g.gain.setValueAtTime(v * .9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
      o.start(t); o.stop(t + 1.5);
    }));
  }catch(e){}
}
function avisar(){
  sino();
}
document.addEventListener('click', () => { try{ ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); }catch(e){} }, { once: true }); // primeiro toque: libera o som

function entrar(){
  $('erro').textContent = '';
  auth.signInWithEmailAndPassword($('email').value.trim(), $('senha').value).catch(() => { $('erro').textContent = 'E-mail ou senha incorretos.'; });
}

// ===== ALERTA NO CELULAR (ntfy.sh — grátis, chega com o celular bloqueado) =====
// O "tópico" funciona como uma senha: quem souber o nome recebe/postar. Não divulgue.
const NTFY_TOPIC = atob('YWNhaS1kYS1mZXJuYW5kYS14N2sybTlxNA=='); // codificado para não aparecer no "ver código"
function enviarAlerta(titulo, mensagem){
  try{
    fetch('https://ntfy.sh/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topic: NTFY_TOPIC,
        title: titulo,
        message: mensagem,
        priority: 4,
        tags: ['bell'],
        click: location.origin + '/admin.html',
        icon: location.origin + '/icon-192.png'
      })
    }).catch(() => {});
  }catch(e){}
}
function testarAlerta(){
  enviarAlerta('🔔 Teste — Açaí da Fernanda', 'Se você recebeu isso, os alertas de pedido estão funcionando!');
  alert('Alerta de teste enviado! Veja no celular.');
}

// rede lenta/offline: não deixa a tela "Abrindo painel" presa para sempre
// espera o Firebase Auth inicializar antes de decidir o que mostrar
function esconderCarregando(){
  const car = $('carregando');
  if(car && car.style.display !== 'none'){
    car.style.display = 'none';
    if(!auth.currentUser) $('login').style.display = 'block';
  }
}
// Timeout de segurança (15s) - só esconde se o auth ainda não resolveu
setTimeout(esconderCarregando, 15000);
// Listener do auth já chama esconderCarregando implicitamente via onAuthStateChanged

// ===== TELA SEMPRE LIGADA (o celular não apaga e não perde pedido) =====
let wakeLock = null;
const TELA_KEY = 'tela_ligada_acai';
const telaDesejada = () => localStorage.getItem(TELA_KEY) !== 'off';
function atualizarBotaoTela(){
  const b = $('btn-tela'); if(!b) return;
  if(!('wakeLock' in navigator)){ b.style.display = 'none'; return; }
  b.textContent = telaDesejada() ? '🔆 Tela ligada' : '🔅 Tela normal';
  b.title = telaDesejada() ? 'A tela não apaga enquanto o painel está aberto. Toque para desligar.' : 'A tela pode apagar. Toque para manter ligada.';
}
async function ligarTela(){
  if(!telaDesejada() || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
  if(wakeLock) return;
  try{
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => { wakeLock = null; atualizarBotaoTela(); });
  }catch(e){ wakeLock = null; }
  atualizarBotaoTela();
}
async function desligarTela(){
  try{ if(wakeLock) await wakeLock.release(); }catch(e){}
  wakeLock = null; atualizarBotaoTela();
}
function alternarTela(){
  try{ localStorage.setItem(TELA_KEY, telaDesejada() ? 'off' : 'on'); }catch(e){}
  if(telaDesejada()) ligarTela(); else desligarTela();
}
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible') ligarTela(); });
atualizarBotaoTela();

auth.onAuthStateChanged(u => {
  const car = $('carregando'); if(car) car.style.display = 'none';
  $('login').style.display = u ? 'none' : 'block';
  $('app').style.display = u ? 'block' : 'none';
  if(!u){ if(refDisp){ try{ refDisp.off(); }catch(e){} refDisp = null; } return; }
  ligarTela();
  $('dia').value = hoje();
  db.ref('pedidos').orderByChild('status').equalTo('novo').on('value', snap => {
    const novos = snap.val() || {};
    if(!primeira && Object.keys(novos).some(id => !pend[id])){ avisar(); }
    primeira = false; pend = novos; desenhar();
  });
  ouvirDia();
  ouvirDisponibilidade();
});

function ouvirDia(){
  if(refDia) refDia.off();
  refDia = db.ref('pedidos').orderByChild('dia').equalTo($('dia').value || hoje());
  refDia.on('value', snap => {
    fin = {};
    snap.forEach(c => { if(c.val().status === 'finalizado') fin[c.key] = c.val(); });
    desenhar();
  });
}

function aba(a){
  $('v-pend').style.display = a === 'pend' ? 'block' : 'none';
  $('v-fin').style.display = a === 'fin' ? 'block' : 'none';
  $('t-pend').className = a === 'pend' ? 'on' : '';
  $('t-fin').className = a === 'fin' ? 'on' : '';
}
function alt(id){ aberto[id] = !aberto[id]; desenhar(); }
function finalizar(id){ db.ref('pedidos/' + id).update({ status: 'finalizado', fin: Date.now() }); }

function rotuloData(p){
  let dia = p.dia;
  if(!dia && p.ts) dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(p.ts));
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(dia || ''))) return '';
  const at = hoje();
  const ont = new Date(Date.parse(at + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
  if(dia === at) return 'Hoje';
  if(dia === ont) return 'Ontem';
  return dia.slice(8, 10) + '/' + dia.slice(5, 7);
}
function item(id, p, botao, fechado){
  const d = String(p.tel || '').replace(/\D/g, '');
  const dt = fechado ? '' : rotuloData(p);
  let h = '<div class="it"><div class="cab"' + (fechado ? ' style="cursor:default"' : ' onclick="alt(\'' + jsq(id) + '\')"') + '><b>#' + esc(p.numero) + ' ' + esc(p.nome) + '</b><span>' + (dt ? esc(dt) + ' • ' : '') + esc(p.hora) + ' • ' + reais(p.total) + '</span></div>';
  if(aberto[id] && !fechado){
    h += '<div class="corpo">' +
      (d ? '<p>📞 ' + (d.length >= 10 ? '<a href="https://wa.me/' + (d.length > 11 ? d : '55' + d) + '" target="_blank" rel="noopener">' + esc(p.tel) + '</a>' : esc(p.tel)) + '</p>' : '') +
      '<div class="txt">' + fmt(p) + '</div>' + botao + '</div>';
  }
  return h + '</div>';
}

function cancelar(id){
  if(confirm('Tem certeza que quer cancelar este pedido? Ele sai da lista e não conta no total.')) db.ref('pedidos/' + id).update({ status: 'cancelado', fin: Date.now() });
}
async function limparTudo(){
  if(!confirm('Tem certeza que quer apagar TODOS os pedidos finalizados e cancelados, de todos os dias? O total vendido será zerado e não dá para desfazer.')) return;
  try{
    const up = {};
    for(const st of ['finalizado', 'cancelado']) (await db.ref('pedidos').orderByChild('status').equalTo(st).once('value')).forEach(c => { up[c.key] = null; });
    if(!Object.keys(up).length) return alert('Não há pedidos para apagar.');
    await db.ref('pedidos').update(up);
    $('geral').style.display = 'none';
  }catch(e){ alert('Não foi possível apagar os pedidos.'); }
}

function totalGeral(){
  $('geral').style.display = 'block'; $('geral').textContent = 'Calculando...';
  db.ref('pedidos').orderByChild('status').equalTo('finalizado').once('value').then(snap => {
    let n = 0, t = 0;
    snap.forEach(c => { const p = c.val(); n++; t += Number(p.total || 0); });
    $('geral').textContent = n ? n + ' pedido(s) • Total vendido: ' + reais(t) : 'Nenhum pedido finalizado ainda';
  }).catch(() => { $('geral').textContent = 'Não foi possível calcular.'; });
}

function desenhar(){
  const ids = o => Object.keys(o).sort((a, b) => o[b].ts - o[a].ts);
  const ip = ids(pend), ifn = ids(fin);
  $('t-pend').textContent = 'Aguardando (' + ip.length + ')';
  document.title = (ip.length ? '(' + ip.length + ') ' : '') + 'Pedidos | Açaí da Fernanda';
  $('v-pend').innerHTML = ip.length ? ip.map(id => item(id, pend[id], '<div class="btns"><button class="fin" onclick="finalizar(\'' + jsq(id) + '\')">Finalizar</button><button class="can" onclick="cancelar(\'' + jsq(id) + '\')">Cancelar</button></div>')).join('') : '<p class="vazio">Nenhum pedido aguardando</p>';
  $('soma').textContent = ifn.length + ' pedido(s) • Total: ' + reais(ifn.reduce((t, id) => t + Number(fin[id].total || 0), 0));
  $('l-fin').innerHTML = ifn.length ? ifn.map(id => item(id, fin[id], '', true)).join('') : '<p class="vazio">Nenhum pedido finalizado neste dia</p>';
}

// ===== PAINEL DE CONTROLE (estoque, preços, tempos, loja) =====
const FIREBASE_URL = 'https://acai-da-fernanda-default-rtdb.firebaseio.com';
const HORA_ABRE = 13, HORA_FECHA = 22;
const TEMPOS_PADRAO = { e: '30 a 50 minutos', r: '15 a 20 minutos' };
const NOMES_TAM = ['200ml', '300ml', '500ml', '700ml', '1 Litro'];
let ultimoSalvar = 0;

// ===== TRANCA DO PAINEL: e-mail da loja libera uma vez por aparelho =====
// A proteção de verdade é o login do Firebase + regras do banco. Esta tranca é só uma trava de tela.
const CHAVE_PAINEL = 'painel_liberado';

function painelLiberado(){
  try{ return localStorage.getItem(CHAVE_PAINEL) === '1'; }catch(e){ return false; }
}

function abrirTranca(){
  const i = document.getElementById('tranca-email');
  const t = document.getElementById('tranca');
  if(!i || !t) return;
  document.getElementById('tranca-erro').textContent = '';
  i.value = '';
  t.style.display = 'flex';
  setTimeout(() => { try{ i.focus(); }catch(e){} }, 60);
}

function fecharTranca(){
  const t = document.getElementById('tranca');
  if(t) t.style.display = 'none';
}

function liberarPainel(){
  const i = document.getElementById('tranca-email');
  const v = String(i?.value || '').trim().toLowerCase();
  const emailLogado = String((auth.currentUser && auth.currentUser.email) || '').trim().toLowerCase();
  if(emailLogado && v === emailLogado){
    try{ localStorage.setItem(CHAVE_PAINEL, '1'); }catch(e){}
    fecharTranca();
    abrirPainelControle();
  } else {
    document.getElementById('tranca-erro').textContent = 'E-mail incorreto. Use o mesmo e-mail do login da loja.';
    try{ i?.select(); }catch(e){}
  }
}

function bloquearPainel(){
  try{ localStorage.removeItem(CHAVE_PAINEL); }catch(e){}
  const p = document.getElementById('painel-controle');
  if(p) p.classList.remove('aberto');
  const t = document.createElement('div');
  t.textContent = '🔒 Painel bloqueado neste aparelho.';
  t.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:500;background:#2D0C5E;color:#FACC15;font-weight:700;padding:12px 20px;border-radius:999px;box-shadow:0 4px 14px rgba(0,0,0,.4);text-align:center';
  document.body.appendChild(t); setTimeout(() => t.remove(), 3500);
}

function abrirPainelControle(){
  const p = document.getElementById('painel-controle');
  if(!p) return;
  p.classList.add('aberto');
  try{ localStorage.setItem('equipe_acai', '1'); }catch(e){}
  montarBotoesControle();
}

function carregarDisponibilidade(){
  try { return JSON.parse(localStorage.getItem('disp_acai') || '{}'); } catch(e){ return {}; }
}

function salvarDisponibilidade(d){
  try{ localStorage.setItem('disp_acai', JSON.stringify(d)); }catch(e){}
  if(!FIREBASE_URL) return;
  ultimoSalvar = Date.now();
  // Só grava as chaves de configuração, e usando o login do painel (o banco recusa quem não está logado).
  const resto = {};
  ['sabor','fruta','acomp','cobert','bairros','taxa','precos','tempos','extras','loja','soRetirada'].forEach(k => { if(d[k] !== undefined) resto[k] = d[k]; });
  db.ref('disp_acai').update(resto)
    .catch(() => alert('Não foi possível salvar para todos os clientes. Confira sua internet e tente de novo.'));
}

// ===== TEMPO REAL: painel de outro atendente atualiza sozinho =====
function canonico(v){
  if(Array.isArray(v)) return '[' + v.map(canonico).join(',') + ']';
  if(v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonico(v[k])).join(',') + '}';
  return JSON.stringify(v);
}

let redesenharPendente = false;
function painelControleAberto(){
  const p = document.getElementById('painel-controle');
  return !!(p && p.classList.contains('aberto'));
}
function campoDoPainelEmEdicao(){
  const a = document.activeElement, p = document.getElementById('painel-controle');
  return !!(a && p && p.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
}
function atualizarPainelControle(){
  if(!painelControleAberto()) return;
  if(campoDoPainelEmEdicao()){ redesenharPendente = true; return; }
  redesenharPendente = false;
  montarBotoesControle();
}
document.addEventListener('focusout', () => {
  setTimeout(() => {
    if(redesenharPendente && painelControleAberto() && !campoDoPainelEmEdicao()){
      redesenharPendente = false;
      montarBotoesControle();
    }
  }, 200);
});

function ouvirDisponibilidade(){
  if(refDisp){ try{ refDisp.off(); }catch(e){} }
  refDisp = db.ref('disp_acai');
  refDisp.on('value', snap => {
    try{
      const d = snap.val() || {};
      delete d.contador; delete d.visitas; delete d.mais_pedidos;
      const atual = localStorage.getItem('disp_acai');
      if(atual){
        try{ if(canonico(JSON.parse(atual)) === canonico(d)) return; }catch(e){}
      }
      localStorage.setItem('disp_acai', JSON.stringify(d));
      atualizarPainelControle();
    }catch(e){}
  });
}

async function sincronizarRemoto(){
  if(!FIREBASE_URL || document.visibilityState === 'hidden' || Date.now() - ultimoSalvar < 6000) return;
  try{
    const d = (await (await fetch(FIREBASE_URL + '/disp_acai.json')).json()) || {};
    delete d.contador; delete d.visitas; delete d.mais_pedidos;
    if(JSON.stringify(d) === localStorage.getItem('disp_acai')) return;
    localStorage.setItem('disp_acai', JSON.stringify(d));
    montarBotoesControle();
  }catch(e){}
}

const diaBR = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

function minutosAgoraBR(){
  const p = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
  return Number(p.find(x => x.type === 'hour').value) * 60 + Number(p.find(x => x.type === 'minute').value);
}

function foraDoHorario(){ const m = minutosAgoraBR(); return m < HORA_ABRE * 60 || m >= HORA_FECHA * 60; }

function proximaHoraBR(h){
  const br = new Date(Date.now() - 3 * 3600e3);
  let alvo = Date.UTC(br.getUTCFullYear(), br.getUTCMonth(), br.getUTCDate(), h);
  if(alvo <= br.getTime()) alvo += 24 * 3600e3;
  return alvo + 3 * 3600e3;
}

function lojaModo(){ const d = carregarDisponibilidade(); return (d.loja && d.loja.ate > Date.now() && d.loja.modo) || 'auto'; }

function lojaFechada(){ const m = lojaModo(); return m === 'fechada' ? true : m === 'aberta' ? false : foraDoHorario(); }

function textoAjusteManual(){
  const d = carregarDisponibilidade();
  if(lojaModo() === 'auto') return '';
  return ' (ajuste manual até ' + new Date(d.loja.ate).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + ')';
}

function temposAtuais(){ const d = carregarDisponibilidade(); return Object.assign({}, TEMPOS_PADRAO, d.tempos || {}); }

function precoExtra(){ const d = carregarDisponibilidade(); return Object.assign({ f: 2, a: 2 }, d.extras || {}); }

function estaIndisponivel(tipo, nome){
  const d = carregarDisponibilidade();
  return d[tipo] && d[tipo][nome] === false;
}

function alternarDisponibilidade(tipo, nome){
  const d = carregarDisponibilidade();
  if(!d[tipo]) d[tipo] = {};
  const novoValor = !(d[tipo][nome] !== false);
  d[tipo][nome] = novoValor;
  try{ localStorage.setItem('disp_acai', JSON.stringify(d)); }catch(e){}
  montarBotoesControle();
  ultimoSalvar = Date.now();
  // Grava só o item alterado para não sobrescrever o que o outro atendente mudou.
  db.ref('disp_acai').child(tipo).child(nome).set(novoValor)
    .catch(() => alert('Não foi possível salvar para todos os clientes. Confira sua internet e tente de novo.'));
}

function alternarLoja(){
  const abrir = lojaFechada();
  const fora = foraDoHorario();
  const d = carregarDisponibilidade();
  d.loja = abrir ? (fora ? { modo: 'aberta', ate: proximaHoraBR(HORA_FECHA) } : { modo: 'auto', ate: 0 })
               : (fora ? { modo: 'auto', ate: 0 } : { modo: 'fechada', ate: proximaHoraBR(HORA_ABRE) });
  salvarDisponibilidade(d); montarBotoesControle();
}

function retiradaSo(){ const d = carregarDisponibilidade(); return !!(d.soRetirada && d.soRetirada.ate > Date.now()); }

function alternarSoRetirada(){
  const d = carregarDisponibilidade(); d.soRetirada = { ate: retiradaSo() ? 0 : proximaHoraBR(0) };
  salvarDisponibilidade(d); montarBotoesControle();
}

async function zerarVisitas(){
  if(!FIREBASE_URL) return;
  if(!confirm('Zerar as visitas de hoje? Os pedidos não são afetados.')) return;
  try{
    await db.ref('disp_acai/visitas/' + diaBR()).set(0);
    atualizarPedidosHoje();
  }catch(e){ alert('Não foi possível zerar agora. Tente de novo.'); }
}

async function atualizarPedidosHoje(){
  const el = document.getElementById('pedidos-hoje'); if(!el) return;
  const [ano, mes, dia] = diaBR().split('-');
  const rotulo = 'Hoje (' + dia + '/' + mes + '): ';
  if(!FIREBASE_URL){ el.textContent = rotulo + '—'; return; }
  try{
    const [v, p] = await Promise.all(['visitas', 'contador'].map(k => fetch(FIREBASE_URL + '/disp_acai/' + k + '/' + diaBR() + '.json').then(r => r.json())));
    el.textContent = rotulo + (typeof v === 'number' ? v : 0) + ' visitas • ' + (typeof p === 'number' ? p : 0) + ' pedidos';
  }catch(e){ el.textContent = rotulo + '—'; }
}

async function atualizarMaisPedidos(){
  const el = document.getElementById('mais-pedidos'); if(!el || !FIREBASE_URL) return;
  try{
    const dados = (await (await fetch(FIREBASE_URL + '/disp_acai/mais_pedidos.json')).json()) || {};
    const ini = new Date(Date.parse(diaBR() + 'T00:00:00Z') - 6 * 864e5).toISOString().slice(0, 10), soma = {};
    Object.keys(dados).filter(d => d >= ini).forEach(d => Object.entries(dados[d]).forEach(([cat, itens]) => Object.entries(itens).forEach(([nome, q]) => { (soma[cat] = soma[cat] || {})[nome] = ((soma[cat] || {})[nome] || 0) + q; })));
    el.innerHTML = '<p style="font-weight:700;color:#FACC15;margin:0 0 4px;font-size:13px">Mais pedidos (últimos 7 dias)</p>' +
      ['Sabores', 'Tamanhos', 'Frutas', 'Acompanhamentos', 'Coberturas'].map(cat => {
        const top = Object.entries(soma[cat] || {}).sort((a, b) => b[1] - a[1]).slice(0, 3);
        return '<p style="font-size:12px;margin:2px 0;color:#FACC15"><strong>' + cat + ':</strong> ' + (top.length ? top.map(([nm, q]) => esc(nm) + ' (' + esc(q) + ')').join(', ') : '—') + '</p>';
      }).join('');
  }catch(e){}
}

function montarBotoesControle(){
  const container = document.getElementById('botoes-controle');
  if(!container) return;
  const grupos = [
    {titulo:'Sabores', itens:[['sabor','Açaí'],['sabor','Cupuaçu'],['sabor','Mangaba']]},
    {titulo:'Frutas', itens:[['fruta','Banana'],['fruta','Uva Verde'],['fruta','Morango'],['fruta','Manga'],['fruta','Abacaxi']]},
    {titulo:'Acompanhamentos', itens:[['acomp','Leite em Pó'],['acomp','Paçoca'],['acomp','Amendoim'],['acomp','Ovomaltine'],['acomp','Sucrilhos'],['acomp','Chocoboll'],['acomp','Granola'],['acomp','Granulado'],['acomp','Confete']]},
    {titulo:'Coberturas', itens:[['cobert','Cobertura de Chocolate'],['cobert','Cobertura de Morango'],['cobert','Cobertura de Leite Condensado']]}
  ];
  const fechadaAgora = lojaFechada();
  let html = `<button class="btn-ctrl ${fechadaAgora?'off':'ok'}" style="width:100%;padding:14px;font-size:16px;margin:4px 0 4px" onclick="alternarLoja()">${fechadaAgora?'🔓 ABRIR LOJA agora':'🔒 FECHAR LOJA agora'}</button><p style="font-size:12px;margin:0 0 6px;color:#FACC15">Horário automático: abre às ${HORA_ABRE}h e fecha às ${HORA_FECHA}h. Agora: ${foraDoHorario()?'fora do horário':'dentro do horário'}. Loja ${fechadaAgora?'FECHADA':'ABERTA'}${textoAjusteManual()}.</p>`;
  html += `<button class="btn-ctrl ${retiradaSo()?'off':'ok'}" style="width:100%;padding:14px;font-size:16px;margin:2px 0 6px" onclick="alternarSoRetirada()">${retiradaSo()?'🛵 ATIVAR ENTREGA de novo (hoje só retirada)':'🏪 SÓ RETIRADA hoje'}</button>`;
  grupos.forEach(g => {
    html += `<p style="font-weight:700;color:#FACC15;margin:10px 0 4px;font-size:13px">${g.titulo}</p><div style="display:flex;flex-wrap:wrap">`;
    g.itens.forEach(([tipo,nome]) => {
      const off = estaIndisponivel(tipo, nome);
      html += `<button class="btn-ctrl ${off?'off':'ok'}" onclick="alternarDisponibilidade('${tipo}','${nome}')">${off?'🚫':'✅'} ${nome.replace('Cobertura de ','')}</button>`;
    });
    html += '</div>';
  });
  const pr = (k, titulo, grade) => {
    const d = carregarDisponibilidade();
    const arr = d.precos && d.precos[k];
    let h = `<p style="font-size:12px;margin:8px 0 4px;color:#FACC15">${titulo}</p><div style="display:flex;flex-wrap:wrap;gap:6px">`;
    NOMES_TAM.forEach((nm, i) => { h += `<label style="font-size:11px">${nm}<br><input id="pr-${k}${i}" type="number" step="0.5" min="0" value="${esc(arr && arr[i] != null ? arr[i] : '')}" style="width:68px;padding:6px;border-radius:8px;border:1px solid #7B2CBF;background:#2D0C5E;color:#FACC15;font-weight:700"></label>`; });
    return h + '</div>';
  };
  html += `<p style="font-weight:700;color:#FACC15;margin:14px 0 0;font-size:13px">Preços (R$)</p>` + pr('t', 'Tradicional', 'grade-tradicional') + pr('n', 'Com Nutella', 'grade-nutella') + `<button class="btn-ctrl ok" style="width:100%;padding:12px;margin-top:10px" onclick="salvarPrecos()">💾 Salvar preços</button>`;
  const tpo = temposAtuais();
  html += `<p style="font-weight:700;color:#FACC15;margin:14px 0 4px;font-size:13px">Tempo estimado</p><div style="display:flex;gap:6px;flex-wrap:wrap"><label style="font-size:11px">Entrega<br><input id="tp-e" value="${esc(tpo.e)}" style="width:130px;padding:6px;border-radius:8px;border:1px solid #7B2CBF;background:#2D0C5E;color:#FACC15;font-weight:700"></label><label style="font-size:11px">Retirada<br><input id="tp-r" value="${esc(tpo.r)}" style="width:130px;padding:6px;border-radius:8px;border:1px solid #7B2CBF;background:#2D0C5E;color:#FACC15;font-weight:700"></label></div><button class="btn-ctrl ok" style="width:100%;padding:12px;margin-top:10px" onclick="salvarTempos()">💾 Salvar tempos</button>`;
  const pex = precoExtra();
  html += `<p style="font-weight:700;color:#FACC15;margin:14px 0 4px;font-size:13px">Preço de cada extra (R$)</p><div style="display:flex;gap:6px;flex-wrap:wrap"><label style="font-size:11px">Fruta extra<br><input id="ex-f" type="number" step="0.5" min="0" value="${esc(pex.f)}" style="width:80px;padding:6px;border-radius:8px;border:1px solid #7B2CBF;background:#2D0C5E;color:#FACC15;font-weight:700"></label><label style="font-size:11px">Acomp. extra<br><input id="ex-a" type="number" step="0.5" min="0" value="${esc(pex.a)}" style="width:80px;padding:6px;border-radius:8px;border:1px solid #7B2CBF;background:#2D0C5E;color:#FACC15;font-weight:700"></label></div><button class="btn-ctrl ok" style="width:100%;padding:12px;margin-top:10px" onclick="salvarExtras()">💾 Salvar extras</button>`;
  html = `<p id="pedidos-hoje" style="font-weight:700;color:#2D0C5E;background:#FACC15;border-radius:10px;padding:8px 12px;margin:0 0 8px;font-size:15px">Pedidos de hoje: ...</p>` + `<button class="btn-ctrl off" style="width:100%;padding:10px;margin:0 0 8px;font-size:13px" onclick="zerarVisitas()">🔄 Zerar visitas de hoje</button><div id="mais-pedidos" style="margin:0 0 10px;padding:8px 10px;border:1px solid #7B2CBF;border-radius:10px;font-size:12px;color:#FACC15">Carregando mais pedidos...</div>` + html;
  container.innerHTML = html;
  atualizarPedidosHoje(); atualizarMaisPedidos();
}

function salvarPrecos(){
  const le = k => NOMES_TAM.map((_, i) => parseFloat(String(document.getElementById('pr-' + k + i).value).replace(',', '.')));
  const t = le('t'), n = le('n');
  if([...t, ...n].some(v => isNaN(v) || v < 0)){ alert('Preencha todos os preços com números válidos.'); return; }
  const d = carregarDisponibilidade(); d.precos = { t, n };
  salvarDisponibilidade(d); montarBotoesControle(); alert('Preços salvos!');
}

function salvarTempos(){
  const d = carregarDisponibilidade();
  d.tempos = { e: document.getElementById('tp-e').value.trim().slice(0, 40) || TEMPOS_PADRAO.e, r: document.getElementById('tp-r').value.trim().slice(0, 40) || TEMPOS_PADRAO.r };
  salvarDisponibilidade(d); montarBotoesControle(); alert('Tempos salvos!');
}

function salvarExtras(){
  const f = parseFloat(String(document.getElementById('ex-f').value).replace(',', '.')), a = parseFloat(String(document.getElementById('ex-a').value).replace(',', '.'));
  if(isNaN(f) || isNaN(a) || f < 0 || a < 0){ alert('Preencha com números válidos.'); return; }
  const d = carregarDisponibilidade(); d.extras = { f, a };
  salvarDisponibilidade(d); montarBotoesControle(); alert('Preços dos extras salvos!');
}

// ===== ALTERNAR PAINEL DE CONTROLE (botão engrenagem) =====
function alternarPainel(){
  const p = document.getElementById('painel-controle');
  if(!p) return;
  if(p.classList.contains('aberto')){ p.classList.remove('aberto'); return; }
  if(!painelLiberado()){ abrirTranca(); return; }
  abrirPainelControle();
}
