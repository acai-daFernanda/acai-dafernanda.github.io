const functions = require('firebase-functions');
const admin = require('firebase-admin');
admin.initializeApp();

const db = admin.database();
const messaging = admin.messaging();

// Quando um pedido novo é criado (/pedidos/{id}), envia push para todos os tokens
exports.novoPedidoPush = functions.database.ref('/pedidos/{pedidoId}').onCreate(async (snapshot, context) => {
  const pedido = snapshot.val();
  if (!pedido || pedido.status !== 'novo') return null;

  // Busca todos os tokens de dispositivos cadastrados
  const tokensSnap = await db.ref('tokens').once('value');
  const tokens = tokensSnap.val() || {};
  const listaTokens = Object.keys(tokens);

  if (listaTokens.length === 0) {
    console.log('Nenhum token cadastrado para enviar push.');
    return null;
  }

  const numero = pedido.numero || '?';
  const nome = pedido.nome || 'Cliente';
  const total = pedido.total ? 'R$ ' + Number(pedido.total).toFixed(2).replace('.', ',') : 'R$ 0,00';
  const hora = pedido.hora || '';

  const payload = {
    notification: {
      title: 'Açaí da Fernanda',
      body: `Pedido #${numero} de ${nome} — ${total} — ${hora}`,
      icon: 'icon-192.png'
    },
    data: {
      tipo: 'pedido_novo',
      numero: String(numero),
      nome: nome,
      total: total,
      url: '/'
    },
    android: {
      priority: 'high',
      notification: {
        icon: 'icon-192.png',
        color: '#2D0C5E',
        sound: 'default'
      }
    },
    apns: {
      payload: {
        aps: {
          sound: 'default',
          badge: 1
        }
      }
    },
    tokens: listaTokens
  };

  try {
    const response = await messaging.sendMulticast(payload);
    console.log(`Push enviado para ${response.successCount} dispositivo(s), falhou em ${response.failureCount}.`);
    if (response.failureCount > 0) {
      const falhas = [];
      response.responses.forEach((resp, idx) => {
        if (!resp.success) falhas.push(listaTokens[idx]);
      });
      console.log('Tokens com falha:', falhas);
    }
  } catch (erro) {
    console.error('Erro ao enviar push:', erro);
  }

  return null;
});
