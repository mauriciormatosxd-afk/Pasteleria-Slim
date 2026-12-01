"use strict";
/**
 * Reporter propio de Jest: por cada archivo de pruebas muestra qué se probó,
 * cada prueba con su tiempo en ms y, al final, una tabla resumen.
 * (Para volver al formato clásico de Jest: npm run test:verbose)
 */
const path = require("path");

const WIN = process.platform === "win32";
const SYM = { ok: WIN ? "√" : "✓", fail: WIN ? "×" : "✕", skip: "-", known: "!" };
const useColor = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;
const paint = (code) => (text) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : String(text));
const green = paint(32);
const red = paint(31);
const yellow = paint(33);
const cyan = paint(36);
const dim = paint(2);
const bold = paint(1);

const users = () => {
  const n = Number.parseInt(process.env.USUARIOS, 10);
  return n > 0 ? n : 200;
};

// Qué prueba cada archivo (se muestra como encabezado de su bloque).
const DESCRIPCIONES = {
  "01-estatico.test.js": () =>
    "Integridad del sitio: enlaces y recursos de cada página HTML, catálogo de productos y locales.",
  "02-carrito.test.js": () =>
    "Carrito de compras: envío, cupón, total, agregar/vaciar y un carrito por cliente.",
  "03-cuentas.test.js": () =>
    "Cuentas de usuario: registro, login, contraseña, sesión y escapeHtml.",
  "04-reclamos.test.js": () =>
    "Libro de Reclamaciones: plazo de 15 días hábiles y formulario completo.",
  "05-busqueda-seguridad.test.js": () =>
    "Búsqueda de productos y seguridad contra XSS en el parámetro ?q=.",
  "06-pedidos-supabase-simulado.test.js": () =>
    "Guardado de pedidos y reclamos contra un Supabase simulado (sin red).",
  "07-simulacion-200-usuarios.test.js": () =>
    `Simulación de ${users()} usuarios: registros, carritos y pedidos simultáneos.`,
};

const ms = (value) => `${Math.round(value)} ms`;
const seconds = (value) => `${(value / 1000).toFixed(1)} s`;
const isKnown = (title) => /^\[(FALLO|LIMITACIÓN) CONOCID[OA]\]/.test(title);

class ResumenReporter {
  constructor() {
    this.rows = [];
  }

  onRunStart() {
    process.stdout.write(`\n${bold("PRUEBAS DE PASTELERÍA SLIM")}  ${dim(`(simulación: ${users()} usuarios)`)}\n`);
  }

  onTestResult(_test, result) {
    const file = path.basename(result.testFilePath);
    const tests = result.testResults;
    const failed = tests.filter((t) => t.status === "failed").length;
    const passed = tests.filter((t) => t.status === "passed").length;
    const suiteMs = result.perfStats.end - result.perfStats.start;
    const describe = DESCRIPCIONES[file] ? DESCRIPCIONES[file]() : "";

    this.rows.push({ file, total: tests.length, passed, failed, ms: suiteMs });

    const out = [];
    out.push("");
    out.push(bold(cyan(`==== ${file} ====`)));
    if (describe) out.push(`Qué prueba: ${describe}`);
    const status = failed === 0 && !result.testExecError ? green("OK") : red("CON FALLOS");
    out.push(`Resultado:  ${status}  ${passed} de ${tests.length} pruebas  |  tiempo del archivo: ${bold(ms(suiteMs))}`);

    let group = null;
    for (const t of tests) {
      const key = t.ancestorTitles.join(" > ");
      if (key !== group) {
        group = key;
        if (key) out.push(`  ${bold(key)}`);
      }
      const time = dim(`(${t.duration == null ? "-" : ms(t.duration)})`);
      let symbol;
      if (t.status === "failed") symbol = red(SYM.fail);
      else if (t.status === "passed" && isKnown(t.title)) symbol = yellow(SYM.known);
      else if (t.status === "passed") symbol = green(SYM.ok);
      else symbol = dim(SYM.skip);
      out.push(`    ${symbol} ${t.title} ${time}`);
    }
    if (result.failureMessage) out.push("", result.failureMessage);
    process.stdout.write(`${out.join("\n")}\n`);
  }

  onRunComplete(_contexts, results) {
    const rows = [...this.rows].sort((a, b) => a.file.localeCompare(b.file));
    const width = Math.max(7, ...rows.map((r) => r.file.length));
    const line = "-".repeat(width + 38);
    const out = ["", bold("RESUMEN"), line];
    out.push(`${"Archivo".padEnd(width)}  ${"Pruebas".padStart(7)}  ${"OK".padStart(4)}  ${"Fallo".padStart(5)}  ${"Tiempo".padStart(9)}`);
    for (const r of rows) {
      const fail = r.failed ? red(String(r.failed).padStart(5)) : String(r.failed).padStart(5);
      out.push(`${r.file.padEnd(width)}  ${String(r.total).padStart(7)}  ${String(r.passed).padStart(4)}  ${fail}  ${ms(r.ms).padStart(9)}`);
    }
    out.push(line);

    const wall = Date.now() - results.startTime;
    const bad = results.numFailedTests + results.numRuntimeErrorTestSuites;
    out.push(
      `${bold("TOTAL")}  ${results.numTotalTests} pruebas | ${green(`${results.numPassedTests} OK`)} | ` +
        `${bad ? red(`${results.numFailedTests} con fallos`) : "0 con fallos"} | ` +
        `${results.numTotalTestSuites} archivos | tiempo real: ${bold(`${ms(wall)} (${seconds(wall)})`)}`,
    );
    out.push(dim(`${SYM.known} = fallo o limitación conocida, ya documentada (cuenta como OK). Los archivos corren en paralelo: sus tiempos se solapan.`));
    out.push("");
    process.stdout.write(out.join("\n"));
  }
}

module.exports = ResumenReporter;
