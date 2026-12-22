# Lotería de Navidad

## Acceso y despliegue

Activa el proveedor Google en Firebase Authentication y añade el dominio de la aplicación a los dominios autorizados. Publica la aplicación y despliega las reglas con `firebase deploy --only firestore:rules --project loteria-navidad-b196c`.

## Premios

En la tabla, «Tu premio» es el premio bruto calculado sobre el importe jugado y «Premio total» es el bruto calculado sobre lo gastado. Los resúmenes muestran ambas estimaciones netas con el cálculo de impuestos existente. El premio según lo gastado es una proyección sobre ese importe, que puede incluir comisiones e intercambios.

## Copias de seguridad

El botón ⇩ exporta todos los años en un archivo JSON. El botón ⇧ importa una copia creada por la aplicación: después de confirmar, reemplaza por completo los años presentes en el archivo y conserva los demás. La importación requiere conexión a Firestore.

La opción de importar una cuenta anterior ya no aparece en la aplicación. La función de migración desplegada anteriormente no se elimina automáticamente.

Para ejecutar las pruebas: `npm test --prefix functions`. Para probar las reglas de Firestore con el emulador: `firebase emulators:exec --project demo-loteria --only firestore "node functions\rules-emulator.cjs"`.
