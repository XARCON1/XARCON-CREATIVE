# XARCON HQ en producción

El sitio público es una SPA Vite en Vercel. HQ usa Firebase Authentication con Google, Firestore para operaciones y Cloud Storage para archivos. El formulario público entra por `POST /api/inquiry` y conserva los hilos en `crmConversations`. Los permisos se verifican en Firestore y Storage con cada solicitud. Los comandos de Commander registran revisiones humanas sin ejecutar acciones externas.

## Publicación coordinada

1. En Vercel, abre el proyecto existente que sirve `www.xarcontech.com`. Confirma en **Settings → Git** el repositorio `XARCON1/XARCON-CREATIVE`, la rama de producción y el último despliegue recuperable. Revisa en Firebase que el proyecto sea `xarcon` y que Google siga habilitado en **Authentication → Sign-in method**. Conserva los dominios actuales de Authentication.
2. En Google Cloud Console, proyecto `xarcon`, crea en **IAM y administración → Cuentas de servicio** una cuenta exclusiva para el formulario. Asigna un rol personalizado para Firestore con `datastore.databases.get`, `datastore.entities.get`, `datastore.entities.create` y `datastore.entities.update`. La cuenta requiere transacciones y acceso al documento de cuota. Guarda la credencial JSON en el gestor de secretos que administra el equipo y configura la variable sensible `XARCON_FIREBASE_SERVICE_ACCOUNT` en **Vercel → Settings → Environment Variables → Production**. Genera un valor aleatorio independiente de 32 bytes o más y configura `XARCON_INQUIRY_RATE_SECRET` en la misma pantalla. Rota ambas credenciales desde los paneles de administración. Las variables `VITE_FIREBASE_*` existentes son configuración pública del cliente.
3. Confirma el bucket ya aprovisionado en **Firebase → Storage**. Configura CORS para descargar con el SDK autenticado en el dominio de producción. Si hay orígenes empresariales adicionales en la política actual, incorpora los dos dominios al archivo existente antes de aplicarlo. Ejemplo para un bucket que solo sirve la web XARCON:

   ```json
   [
     {
       "origin": ["https://xarcontech.com", "https://www.xarcontech.com"],
       "method": ["GET"],
       "maxAgeSeconds": 3600
     }
   ]
   ```

   ```bash
   gcloud storage buckets update gs://xarcon.firebasestorage.app --cors-file=cors.json
   ```

4. Ejecuta build, auditoría y pruebas de emulador. Publica la versión mediante el proyecto existente de Vercel. Confirma que el nuevo despliegue sirve `/admin`, preserva el destino de `/contacto` y atiende `/api/inquiry`. El método GET de esa API debe devolver 405 y el formulario sin campos requeridos debe devolver 400. Usa una solicitud auténtica autorizada para verificar el flujo de escritura en producción.
5. Publica las reglas de Firestore y Storage desde el mismo commit con una sesión ya autorizada en Firebase. Este paso cierra la escritura directa del formulario antiguo y habilita los nuevos permisos y el historial.

   ```bash
   npx firebase-tools@15.2.1 deploy --only firestore:rules,storage --project xarcon
   ```

   La consola también acepta publicar `firestore.rules` en **Firestore Database → Rules** y `storage.rules` en **Storage → Rules**. Cuando Storage solicite acceso de servicio para consultar Firestore, permite la vinculación del proyecto existente. Verifica con Owner y un miembro autorizado la lectura y escrituras que les corresponden. Verifica carga y descarga de un archivo autorizado y confirma la aparición de la acción en el historial.
6. En **Vercel → Firewall**, revisa volumen, origen y rutas. Si identificas un patrón abusivo específico, configura una regla personalizada con esos atributos y observa sus coincidencias antes de pasar a bloqueo. Conserva las reglas y cuotas del plan existente. Vercel cobra por ciertas funciones de WAF, entre ellas rate limiting por uso y reglas administradas. El código mantiene su propio límite de cuatro consultas por IP cada diez minutos. Las respuestas 429 de aplicación todavía llegan a la función. Las acciones de mitigación del firewall ocurren antes del cómputo de solicitudes CDN que Vercel describe en su documentación.

[Precios del WAF](https://vercel.com/docs/vercel-firewall/vercel-waf/usage-and-pricing) · [Descarga autenticada y CORS](https://firebase.google.com/docs/storage/web/download-files#cors_configuration)

## Operación

- **Equipo.** Owner agrega el correo de Google, departamento y permisos en **HQ → Equipo**. El rol Consulta tiene lectura. Los miembros históricos con `role: viewer` y sin lista explícita conservan acceso a CRM, ventas, proyectos, tareas, finanzas y Commander. La edición implica lectura del módulo. Para enlazar registros, asigna también lectura de los catálogos de los que dependen. Revoca acceso cambiando **Acceso habilitado** a **No**.
- **Ventas y proyectos.** Crea la cotización con cliente y, cuando corresponda, oportunidad y catálogo. Registra la aceptación y usa **Crear proyecto** para generar una sola ficha vinculada. Agrega presupuesto de costos, fases y entregas desde Proyecto. Los contratos se adjuntan en Documentos.
- **Finanzas.** Crea una cuenta por cobrar o por pagar y registra cada pago nuevo con **Registrar abono**. El saldo histórico inicial no duplica ingresos o egresos previos. Revisa los registros anteriores y concilia sus saldos de apertura con los movimientos existentes antes de emitir el primer informe gerencial. La utilidad de caja se calcula como cobros menos egresos pagados en la misma moneda. El margen de caja se calcula sobre el ingreso cobrado y queda sin valor cuando no hubo ingresos. Costos compartidos se muestran en empresa y solo afectan un proyecto cuando se vinculan a él. Cada membresía conserva el precio y periodicidad contratados. En **Suscripciones** se emite manualmente la cuota que corresponda y en **Cobros** se registra el pago.
- **Commander.** Para revisar una entrega, propuesta o pago, crea la solicitud en **Aprobaciones**. Otro usuario con permiso de edición de Aprobaciones registra su decisión. La acción empresarial se completa en su módulo por un operador autorizado.

## Respaldo y recuperación

- Conserva el SHA de la versión anterior de código, reglas e índices. El rollback de Vercel solo revierte la aplicación. Si se vuelve a una versión con formulario de escritura directa, la continuidad del contacto requiere coordinar la versión de sus reglas y el endpoint.
- Usa los respaldos del proyecto en el plan disponible. En Firestore, guarda una copia diaria con 14 días de retención si el presupuesto del proyecto lo permite. Comprueba trimestralmente una restauración a una base separada y valida conteos y relaciones de clientes, proyectos, cuotas y bitácora. Aplica reglas antes de exponer una restauración.
- En Storage, verifica la política de recuperación del bucket y conserva copias de los archivos fuera del mismo bucket según el plan aprobado. Conserva los nombres y rutas de objetos para poder recuperar los vínculos de Documentos. La identidad de Firebase Authentication se protege y respalda por separado según el acceso organizacional disponible.
- Frente a una alerta de Vercel, consulta **Usage** y **Firewall** por dominio y ruta. Registra el pico, la respuesta aplicada y consumo posterior.

[Respaldos y restauración de Firestore](https://firebase.google.com/docs/firestore/backups)

## Verificación local

```bash
npm ci
npm run build
npm audit
npx firebase-tools@15.2.1 emulators:exec --only firestore,storage --project demo-xarcon 'npm run check:hq'
npm run check:entorno
```

Las pruebas de reglas y API utilizan el proyecto `demo-xarcon`. `check:entorno` usa Chromium y una escena de prueba local para verificar la puerta de acceso, la visualización WebGL y el recorrido de Commander.
