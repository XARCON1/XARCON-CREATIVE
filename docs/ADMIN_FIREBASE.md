# XARCON HQ — Firebase Authentication
El acceso administrativo requiere Google Sign-In y correo verificado. El Owner conserva
lectura y escritura completas. Un invitado Viewer puede consultar las colecciones operativas
de HQ y navegar por Commander y Entorno sin modificar registros ni ejecutar misiones.

## Habilitar o revocar un Viewer
1. En Firebase Console, proyecto `xarcon`, publicar el archivo `firestore.rules` de este repositorio.
2. En Firestore Database > Data, crear la colección `adminMembers` si todavía no existe.
3. Crear un documento con ID igual al correo verificado del invitado (minúsculas), y un campo
   `role` de tipo string con valor `viewer`. El invitado inicia sesión mediante Google.
4. Para revocar los permisos de lectura, eliminar el documento o quitar el rol `viewer`;
   los cambios de membresía se reflejan al volver a iniciar sesión, y las reglas protegen
   las nuevas solicitudes de datos en el servidor.

Los correos de invitados no deben quedar en el código público. Un usuario no puede crear
ni editar su propia membresía. Owner conserva sus permisos. Storage permanece Owner-only,
pues la vista de Documentos aún no está conectada a archivos. Los formularios públicos mantienen
su regla validada de creación original. Los roles no conceden acceso a GitHub, Vercel o Firebase Console.

## Configuración
Mantener Google habilitado en Authentication y los dominios de la web autorizados.
No introducir credenciales del SDK Admin ni llaves privadas en el frontend.
