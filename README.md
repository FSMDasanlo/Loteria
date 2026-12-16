# Lotería de Navidad

## Acceso con Google y migración de cuentas

Antes de actualizar, comprueba que los datos antiguos están guardados en Firestore y exporta una copia desde la aplicación anterior. La importación copia todos los años de Firestore, no datos que solo estén guardados en el navegador.

Para desplegar:

1. Activa el proveedor Google en Firebase Authentication y añade el dominio de la aplicación a los dominios autorizados.
2. Activa Cloud Functions en el proyecto (requiere el plan Blaze) y despliega la función: `firebase deploy --only functions --project loteria-navidad-b196c`.
3. Publica esta versión de la aplicación y las reglas de `firestore.rules`: `firebase deploy --only firestore:rules --project loteria-navidad-b196c`. La aplicación antigua dejará de poder acceder a los datos al aplicar las reglas nuevas; coordina ambos despliegues.
4. Entra con Google y pulsa **Importar cuenta anterior** antes de guardar datos en la nueva cuenta. Introduce el usuario y la contraseña anteriores.

La importación conserva el documento antiguo, no sobrescribe el destino y solo permite reclamar una cuenta antigua una vez. Si el destino ya tiene datos, no se fusionan automáticamente. Si la respuesta se interrumpe, se puede reintentar con las mismas cuentas.

Las reglas anteriores permitían acceder a datos y hashes de contraseñas a cualquier sesión anónima. Aplicar las reglas nuevas no revierte posibles accesos previos; cambia cualquier contraseña antigua que se haya reutilizado en otros servicios.

Para ejecutar las pruebas de migración: `npm test --prefix functions`.
Para probar las reglas y la migración concurrente con el emulador: `firebase emulators:exec --project demo-loteria --only firestore "node functions\rules-emulator.cjs"`.
