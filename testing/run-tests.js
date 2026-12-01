"use strict";
/**
 * Lanzador de las pruebas. Permite indicar la cantidad de usuarios de la simulación
 * directamente en el comando:
 *
 *   npm test            -> 200 usuarios (valor por defecto)
 *   npm test 350        -> 350 usuarios
 *   npm test 350 tests/07-simulacion-200-usuarios.test.js   -> 350 usuarios, solo esa suite
 *   npm test -- tests/02-carrito.test.js                    -> otra suite, usuarios por defecto
 *
 * Cualquier argumento que no sea el número de usuarios se pasa tal cual a Jest.
 */
const { spawnSync } = require("child_process");

const args = process.argv.slice(2);
const index = args.findIndex((arg) => /^\d+$/.test(arg));

const env = { ...process.env };
if (index !== -1) {
  const users = Number(args[index]);
  if (users < 1) {
    console.error("La cantidad de usuarios debe ser un número mayor que 0.");
    process.exit(1);
  }
  env.USUARIOS = String(users);
  args.splice(index, 1);
}

const jest = require.resolve("jest/bin/jest");
const result = spawnSync(process.execPath, [jest, ...args], { stdio: "inherit", env });
process.exit(result.status === null ? 1 : result.status);
