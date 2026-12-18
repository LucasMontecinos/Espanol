// Cloud Functions: pago de cuotas de socios con Mercado Pago (Checkout Pro).
// Mercado Pago en Chile acepta tarjetas de crédito, débito (Redcompra/Webpay) y saldo MP.
//
// Configurar una vez:
//   firebase functions:secrets:set MP_ACCESS_TOKEN   (Access Token de producción de Mercado Pago)
//   firebase deploy --only functions
// Y en js/config.js poner modoPago: 'mercadopago'.
const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const admin = require('firebase-admin');

admin.initializeApp();
const db = admin.firestore();
const MP_ACCESS_TOKEN = defineSecret('MP_ACCESS_TOKEN');
const REGION = 'us-central1';
const PERIODO = /^\d{4}-(0[1-9]|1[0-2])$/;

async function mp(ruta, opciones = {}) {
  const r = await fetch('https://api.mercadopago.com' + ruta, {
    ...opciones,
    headers: { Authorization: `Bearer ${MP_ACCESS_TOKEN.value()}`, 'Content-Type': 'application/json', ...(opciones.headers || {}) },
  });
  const cuerpo = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Mercado Pago ${r.status}: ${JSON.stringify(cuerpo).slice(0, 300)}`);
  return cuerpo;
}

/** El socio (con sesión) pide pagar unos meses: devuelve la URL del checkout. */
exports.crearPagoCuota = onCall({ region: REGION, secrets: [MP_ACCESS_TOKEN] }, async req => {
  const email = String(req.auth?.token?.email || '').toLowerCase();
  if (!email || !req.auth.token.email_verified) throw new HttpsError('unauthenticated', 'Debes entrar con tu correo.');

  const periodos = [...new Set(Array.isArray(req.data?.periodos) ? req.data.periodos : [])];
  if (!periodos.length || periodos.length > 12 || !periodos.every(p => PERIODO.test(p))) {
    throw new HttpsError('invalid-argument', 'Meses inválidos.');
  }
  const socios = await db.collection('socios').where('email', '==', email).limit(1).get();
  if (socios.empty) throw new HttpsError('permission-denied', 'El correo no está registrado como socio.');
  const socio = { id: socios.docs[0].id, ...socios.docs[0].data() };

  const cfg = (await db.doc('sitio/config').get()).data() || {};
  const cuota = Math.round(Number(cfg.cuotaMensual) || 0);
  if (!cuota) throw new HttpsError('failed-precondition', 'La cuota no está configurada.');

  // no cobrar meses ya pagados
  const yaPagados = await Promise.all(periodos.map(p => db.doc(`pagosCuota/${socio.id}_${p}`).get()));
  const aPagar = periodos.filter((_, i) => !yaPagados[i].exists);
  if (!aPagar.length) throw new HttpsError('already-exists', 'Esos meses ya están pagados.');

  const volver = typeof req.data.volver === 'string' && /^https:\/\//.test(req.data.volver) ? req.data.volver : null;
  const proyecto = process.env.GCLOUD_PROJECT;
  const pref = await mp('/checkout/preferences', {
    method: 'POST',
    body: JSON.stringify({
      items: [{
        title: `Cuota socio Municipal Español de Talca (${aPagar.length} ${aPagar.length === 1 ? 'mes' : 'meses'})`,
        description: aPagar.join(', '), quantity: 1, currency_id: 'CLP', unit_price: cuota * aPagar.length,
      }],
      payer: { email, name: socio.nombre },
      external_reference: `${socio.id}|${aPagar.join(',')}|${cuota}`,
      notification_url: `https://${REGION}-${proyecto}.cloudfunctions.net/mpWebhook`,
      ...(volver ? {
        back_urls: { success: volver + '?pago=ok', pending: volver + '?pago=pendiente', failure: volver + '?pago=error' },
        auto_return: 'approved',
      } : {}),
      statement_descriptor: 'ESPANOL TALCA',
    }),
  });
  return { url: pref.init_point };
});

/** Aviso de Mercado Pago: si el pago está aprobado, marca las cuotas como pagadas. */
exports.mpWebhook = onRequest({ region: REGION, secrets: [MP_ACCESS_TOKEN] }, async (req, res) => {
  try {
    const tipo = req.query.type || req.query.topic || req.body?.type;
    const id = req.query['data.id'] || req.body?.data?.id || (tipo === 'payment' ? req.query.id : null);
    if (tipo !== 'payment' || !id || !/^\d+$/.test(String(id))) { res.sendStatus(200); return; }

    // se consulta el pago directo a Mercado Pago: no se confía en el cuerpo del aviso
    const pago = await mp(`/v1/payments/${id}`);
    if (pago.status !== 'approved') { res.sendStatus(200); return; }

    const [socioId, lista, cuota] = String(pago.external_reference || '').split('|');
    const periodos = String(lista || '').split(',').filter(p => PERIODO.test(p));
    const socio = await db.doc(`socios/${socioId}`).get();
    if (!socio.exists || !periodos.length) { res.sendStatus(200); return; }

    const lote = db.batch();
    for (const p of periodos) {
      lote.set(db.doc(`pagosCuota/${socioId}_${p}`), {
        socioId, email: socio.data().email, periodo: p, monto: Number(cuota) || Math.round(pago.transaction_amount / periodos.length),
        fecha: new Date().toISOString().slice(0, 10), medio: 'mercadopago', mpId: String(pago.id), estado: 'pagado',
      }, { merge: true });
    }
    await lote.commit();
    res.sendStatus(200);
  } catch (err) {
    console.error(err);
    res.sendStatus(500); // Mercado Pago reintenta
  }
});
