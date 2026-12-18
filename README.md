# Municipal Español de Talca

Sitio público del club y panel de gestión para la directiva.
Sin servidor propio: páginas estáticas (GitHub Pages) + Firebase (base de datos y cuentas),
igual que YourLift.

## Páginas

| Página | Para qué |
|---|---|
| `index.html` | Sitio público: foto de la plantilla, plantilla, proyección (menores), calendario, próximos rivales, tabla general, socios, plantillas históricas y link a las estadísticas de LNB Chile |
| `socio.html` | Portal del socio: entra con un enlace a su correo (sin contraseña), ve sus cuotas y paga |
| `admin.html` | Panel de la directiva |

### El panel (`admin.html`)

| Sección | Qué hace |
|---|---|
| Resumen | Ingresos (auspicios + cuotas) y gastos (variables + sueldos) por mes, balance, cuentas por pagar, gastos por categoría. **Excel completo** del año e **Informe PDF** para reuniones (año o un mes) |
| Ingresos | Auspiciadores: fecha, nombre, asunto, descripción, monto |
| Gastos | Balones, comida, viajes, staff, agua, luz, gas, internet, arriendos y contratos… con proveedor, N° de documento y estado (pagado / por pagar). «Repetir cada mes» crea de una vez las cuotas de un contrato |
| Socios y cuotas | Valor de la cuota, socios, grilla de meses pagados (clic para registrar), envío del enlace de acceso al correo |
| Jugadores | Plantilla y proyección, sueldo, meses de contrato → total del contrato, pagado y saldo; pago de cada mes |
| Historia del club | Línea de tiempo con campeonatos (estrellas), temporadas, representación internacional, recintos, dirigentes y figuras. «Cargar historia investigada» copia `datos/historia.json` para corregirla y completarla |
| Calendario, Tabla general, Plantillas históricas, Sitio y foto | Lo que se ve en el sitio público. «Archivar plantilla actual» guarda la temporada en el histórico |
| Usuarios del panel | Crear cuentas y darles rol |

Roles: **Administrador** ve todo. **Editor** solo lo deportivo y el sitio (no ve sueldos ni finanzas).

Cada lista tiene su botón **Excel**. El PDF se genera con el diálogo de impresión del
navegador: elegir «Guardar como PDF».

## Modo demo

Mientras `js/config.js` no tenga la configuración de Firebase, todo funciona con datos de
ejemplo guardados solo en el navegador: el panel acepta cualquier correo. Sirve para
probar antes de conectar la base real.

## Puesta en marcha

### 1. Publicar el sitio (GitHub Pages)

Settings → Pages → Source: «Deploy from a branch», rama `main`, carpeta `/ (root)`.
Para un dominio propio, agregar el archivo `CNAME`.

### 2. Conectar Firebase

1. Crear un proyecto en <https://console.firebase.google.com> y una app web. Copiar su
   configuración en `js/config.js` (`firebase: { apiKey, authDomain, projectId, ... }`).
2. **Firestore Database** → crear la base (región `southamerica-west1`, Santiago).
3. **Authentication** → Sign-in method → activar **Correo/contraseña** y, dentro de él,
   **Vínculo de correo electrónico (acceso sin contraseña)** (lo usan los socios).
   En Settings → Authorized domains, agregar el dominio del sitio.
4. Publicar las reglas de seguridad: `firebase deploy --only firestore:rules`
   (o copiar `reglas/firestore.rules` en la consola).
5. **Primer administrador**: en Authentication → Users, «Add user» con tu correo y clave.
   Copia su UID y en Firestore crea el documento `admins/<UID>` con los campos
   `email` (tu correo) y `rol` = `administrador`. Desde ahí, los demás usuarios se crean
   en el panel.

### 3. Pago de cuotas

Dos formas (se elige en `js/config.js`, `modoPago`):

- **`'link'`** (simple, sin costo de servidor): crear en Mercado Pago (o Webpay/Flow) un
  link de pago y pegarlo en el panel → Sitio y foto → «Link de pago». El socio paga ahí y
  tesorería marca el mes en Socios y cuotas.
- **`'mercadopago'`** (automático): el socio elige los meses, paga en Mercado Pago
  (tarjetas, débito, Webpay) y la cuota queda pagada sola. Requiere plan Blaze de Firebase:
  ```
  cd functions && npm install && cd ..
  firebase functions:secrets:set MP_ACCESS_TOKEN   # Access Token de producción de Mercado Pago
  firebase deploy --only functions
  ```

### 4. Socios

Agregar cada socio en el panel con su correo y usar «Enviar acceso» para enviarle el enlace
de entrada al portal. El socio también puede pedirlo solo desde `socio.html`.

## Estructura

```
index.html socio.html admin.html
css/estilos.css      sitio público y portal (blanco, franjas rojo/amarillo)
css/admin.css        panel e informe para imprimir
js/config.js         configuración (Firebase, modo de pago)
js/datos.js          base de datos: Firestore o modo demo
js/sitio.js js/socio.js js/admin.js
js/exportar.js       Excel e informes PDF
js/vendor/xlsx.full.min.js   SheetJS 0.18.5 (Apache 2.0)
functions/           Mercado Pago (Cloud Functions)
reglas/              reglas de seguridad de Firestore
img/                 logo y escudo
pruebas/humo.js      prueba automática (modo demo)
```

## Prueba

```
node pruebas/humo.js
```

Abre las tres páginas en un navegador (Playwright), recorre todas las secciones, crea
gastos, ingresos, jugadores y cuotas, descarga Excel y genera el informe. Sale con código
0 si todo funciona.
