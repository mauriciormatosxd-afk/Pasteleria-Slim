# Pruebas automáticas · Pastelería SLIM

Carpeta **independiente**: no modifica ningún archivo del proyecto. Los tests cargan los
scripts reales de `js/` dentro de un navegador simulado (jsdom) y los prueban tal cual están.

## Cómo añadirla

1. Copia esta carpeta `testing/` en la raíz del repositorio (junto a `index.html` y `js/`).
2. Desde ella:

```bash
cd testing
npm install
npm test
```

`testing/.gitignore` ya excluye `node_modules/`, así que el commit solo sube las pruebas.
Requiere Node.js 18 o superior. No necesita internet ni cuentas de Supabase al ejecutarse.

Si la carpeta está en otro lugar: `PROJECT_DIR=/ruta/al/proyecto npm test`.

## Cómo se ve el resultado

`npm test` muestra, por cada archivo de pruebas: qué prueba, cuántas pruebas pasaron, el tiempo del
archivo en ms y cada prueba con su propio tiempo. Al final imprime una tabla resumen con el tiempo
de cada archivo y el tiempo real total. Las pruebas marcadas con `!` son fallos o limitaciones
conocidas ya documentadas (cuentan como OK). Si algo falla, se muestra el detalle del error.

Los archivos corren en paralelo, por eso la suma de sus tiempos supera al tiempo real total.
El formato clásico de Jest sigue disponible con `npm run test:verbose`.

## Qué se prueba

| Archivo | Qué cubre |
|---|---|
| `01-estatico` | Las 12 páginas HTML: enlaces `src`/`href` locales existen, `lang`, viewport y título; catálogo `PRODUCTS` (ids únicos, precios, imágenes existentes) y `LOCALES` |
| `02-carrito` | `SlimCart`: envío S/ 80 / gratis desde S/ 300 / recojo, cupón 10 %, un carrito por cliente, `adoptGuest`, JSON dañado |
| `03-cuentas` | `SlimAuth` en modo demostración: registro, correo duplicado, login, hash de contraseña, sesión sin secretos, `updateProfile`; `escapeHtml` |
| `04-reclamos` | Plazo de 15 días hábiles y formulario completo del Libro de Reclamaciones (correlativo por local, escapado de HTML, menor de edad) |
| `05-busqueda-seguridad` | Búsqueda por nombre/categoría/sin resultados y XSS en `?q=` |
| `06-pedidos-supabase-simulado` | `SlimDB.saveOrder` y `saveClaim` contra un Supabase simulado (recojo, domicilio, ítems, sin sesión, rollback) |
| `07-simulacion-200-usuarios` | 200 navegadores independientes registrándose y comprando; 200 pedidos simultáneos con códigos únicos y 10 % de fallos sin pedidos huérfanos |

## Cambiar la cantidad de usuarios de la simulación

Por defecto `07-simulacion-200-usuarios` usa 200 usuarios. Se indica directamente en el comando:

```bash
npm test 350                                              # 350 usuarios en toda la suite
npm test 350 tests/07-simulacion-200-usuarios.test.js     # 350 usuarios, solo la simulación
npm test -- tests/02-carrito.test.js                      # otra suite (usuarios por defecto)
```

(`run-tests.js` convierte ese número en la variable de entorno `USUARIOS`, que también se puede
definir a mano, p. ej. `$env:USUARIOS=350` en PowerShell.)

Medido en un equipo de 4 GB: 500 usuarios ≈ 17 s y 1,2 GB de RAM; 1000 usuarios ≈ 41 s y 1,7 GB.
El número crece de forma casi lineal en tiempo y memoria, así que conviene no pasar de unos pocos miles.

## Hallazgos marcados como `[FALLO CONOCIDO]` (`test.failing`)

Jest da por bueno un `test.failing` mientras el problema exista, y avisa cuando se corrija
(entonces se cambia `test.failing` por `test`).

1. **XSS en la búsqueda** (`05`): `initSearch` en `js/main.js` inserta `?q=` en `innerHTML` sin
   escapar. Corrección: usar `escapeHtml(q)` (ya existe en `js/auth.js`).
2. **Registros simultáneos en el mismo navegador** (`03`): en modo demostración `register()` lee la
   lista de usuarios antes del `await` y la escribe después, así que dos pestañas a la vez se pisan.

También hay un test que documenta que `addBusinessDays` **no descuenta feriados**.

## Qué NO cubre (y por qué)

- **Supabase real** (RLS, límites de Auth, capacidad): requiere un proyecto de pruebas. Aquí se
  usa un Supabase simulado en `helpers/fakeSupabase.js`, que nunca toca la red ni el proyecto real.
- **Navegadores reales** (E2E, accesibilidad, responsivo): serían una segunda fase con Playwright.
- Los datos del proveedor en `js/config.js` (`PROVIDER`) siguen como `[Completar: ...]`; el Libro de
  Reclamaciones los necesita antes de publicarse.
