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
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = p => esc(p.texto).split('\n').filter(l => !l.includes('Tempo estimado')).join('\n')
  .replace(/📍 Endereço: (https?:\/\/[^\s<]+)/, (m, u) => '📍 Endereço: <a href="' + u + '" target="_blank" rel="noopener">' + esc(p.endereco || 'Abrir no mapa') + '</a>')
  .replace(/(Sabor e tamanho|Frutas|Acompanhamentos|Coberturas): (.+)/g, '$1: <mark>$2</mark>');

let pend = {}, fin = {}, aberto = {}, refDia = null, primeira = true;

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
setTimeout(() => {
  const car = $('carregando');
  if(car && car.style.display !== 'none'){ car.style.display = 'none'; if(!auth.currentUser) $('login').style.display = 'block'; }
}, 8000);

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
  if(!u) return;
  ligarTela();
  $('dia').value = hoje();
  db.ref('pedidos').orderByChild('status').equalTo('novo').on('value', snap => {
    const novos = snap.val() || {};
    if(!primeira && Object.keys(novos).some(id => !pend[id])){ avisar(); }
    primeira = false; pend = novos; desenhar();
  });
  ouvirDia();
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

function item(id, p, botao, fechado){
  const d = String(p.tel || '').replace(/\D/g, '');
  let h = '<div class="it"><div class="cab"' + (fechado ? ' style="cursor:default"' : ' onclick="alt(\'' + id + '\')"') + '><b>#' + esc(p.numero) + ' ' + esc(p.nome) + '</b><span>' + esc(p.hora) + ' • ' + reais(p.total) + '</span></div>';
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
  $('v-pend').innerHTML = ip.length ? ip.map(id => item(id, pend[id], '<div class="btns"><button class="fin" onclick="finalizar(\'' + id + '\')">Finalizar</button><button class="can" onclick="cancelar(\'' + id + '\')">Cancelar</button></div>')).join('') : '<p class="vazio">Nenhum pedido aguardando</p>';
  $('soma').textContent = ifn.length + ' pedido(s) • Total: ' + reais(ifn.reduce((t, id) => t + Number(fin[id].total || 0), 0));
  $('l-fin').innerHTML = ifn.length ? ifn.map(id => item(id, fin[id], '', true)).join('') : '<p class="vazio">Nenhum pedido finalizado neste dia</p>';
// ===== TOQUE NA ENgrenAGEM DO PAINEL =====
function alternarPainel(){
  const p = document.getElementById('painel');
  if(p.classList.contains('aberto')){ p.classList.remove('aberto'); return; }
  if(!painelLiberado()){ abrirTranca(); return; }
  abrirPainel(p);
}
}
