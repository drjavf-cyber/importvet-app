/**
 * Importvet · Lectura diaria de facturas desde Gmail
 *
 * Busca los correos "Envío de Documentos Electrónicos · Factura Electrónica",
 * toma el XML adjunto y lo envía a la app, que verifica que la factura sea de
 * Importvet y rebaja la facturación pendiente.
 *
 * Instalación (una sola vez), en script.google.com con la cuenta que recibe los correos:
 *   1. Nuevo proyecto → borra lo que aparece y pega este archivo completo → Guardar.
 *   2. Configuración del proyecto (engranaje) → Propiedades del script → agrega:
 *        APP_URL      https://importvet-app2.vercel.app
 *        CRON_SECRET  (la misma frase que pusiste en Vercel)
 *   3. Arriba elige la función "instalar" → Ejecutar → acepta los permisos.
 *   Listo: corre solo todos los días a las 7:00.
 */

const BUSQUEDA = 'subject:(documentos electronicos factura) has:attachment';
const ETIQUETA = 'Importvet/Factura procesada';

/** Crea la revisión diaria y procesa de inmediato los últimos 30 días */
function instalar() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'revisarFacturas')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('revisarFacturas').timeBased().everyDays(1).atHour(7).create();
  revisar_(30);
}

/** La que corre todos los días */
function revisarFacturas() {
  revisar_(7);
}

function revisar_(dias) {
  const props = PropertiesService.getScriptProperties();
  const url = (props.getProperty('APP_URL') || '').replace(/\/+$/, '');
  const secreto = props.getProperty('CRON_SECRET');
  if (!url || !secreto) throw new Error('Faltan APP_URL o CRON_SECRET en Propiedades del script.');

  const etiqueta = GmailApp.getUserLabelByName(ETIQUETA) || GmailApp.createLabel(ETIQUETA);
  const hilos = GmailApp.search(`${BUSQUEDA} newer_than:${dias}d -label:"${ETIQUETA}"`, 0, 100);
  let enviados = 0;

  hilos.forEach(hilo => {
    let todoOk = true;
    hilo.getMessages().forEach(msg => {
      xmlsDe_(msg).forEach(xml => {
        const r = UrlFetchApp.fetch(`${url}/api/facturas`, {
          method: 'post',
          contentType: 'application/xml',
          payload: xml.getBytes(),
          headers: { Authorization: `Bearer ${secreto}`, 'x-origen': `correo: ${xml.getName()}` },
          muteHttpExceptions: true,
        });
        const code = r.getResponseCode();
        Logger.log(`${msg.getSubject()} · ${xml.getName()} → ${code} ${r.getContentText().slice(0, 300)}`);
        // 400 = el adjunto no trae una factura legible: no vale la pena reintentar
        if (code >= 500 || code === 401) todoOk = false;
        enviados++;
      });
    });
    if (todoOk) hilo.addLabel(etiqueta);
  });
  Logger.log(`Revisados ${hilos.length} correos, ${enviados} XML enviados.`);
}

/** XML adjuntos, incluidos los que vienen dentro de un .zip */
function xmlsDe_(msg) {
  const out = [];
  msg.getAttachments({ includeInlineImages: false }).forEach(a => {
    const nombre = a.getName().toLowerCase();
    if (nombre.endsWith('.xml')) out.push(a.copyBlob());
    else if (nombre.endsWith('.zip')) {
      Utilities.unzip(a.copyBlob()).forEach(b => { if (b.getName().toLowerCase().endsWith('.xml')) out.push(b); });
    }
  });
  return out;
}
