// Configuración del sitio del Club Español de Talca.
//
// Mientras `firebase.apiKey` esté vacío, el sitio funciona en MODO DEMO:
// los datos se guardan solo en este navegador (localStorage) y el panel
// acepta cualquier correo y clave. Sirve para probarlo antes de conectar
// la base real. Ver README.md → "Conectar Firebase".
export const CONFIG = {
  firebase: {
    apiKey: '',
    authDomain: '',
    projectId: '',
    storageBucket: '',
    messagingSenderId: '',
    appId: '',
  },

  // Cómo pagan los socios su cuota:
  //  'mercadopago' → botón que abre el checkout de Mercado Pago (tarjetas,
  //                  débito/Webpay, etc.) y la cuota queda pagada sola al
  //                  aprobarse. Necesita la función de functions/ desplegada.
  //  'link'        → botón que abre el link de pago fijo que se configura en
  //                  el panel (Mercado Pago, Webpay, Flow...). Tesorería
  //                  marca la cuota como pagada a mano.
  modoPago: 'link',

  // Región de las Cloud Functions (si se usa 'mercadopago').
  regionFunciones: 'us-central1',
};
