"use strict";
/**
 * Carga los scripts REALES del proyecto dentro de un navegador simulado (jsdom),
 * sin modificar ningún archivo del proyecto. Cada llamada a createEnv() equivale
 * a abrir una pestaña nueva con su propio localStorage.
 */
const fs = require("fs");
const path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");

// Por defecto el proyecto es la carpeta que contiene a /testing.
// Se puede cambiar con la variable de entorno PROJECT_DIR.
const PROJECT_DIR = process.env.PROJECT_DIR
  ? path.resolve(process.env.PROJECT_DIR)
  : path.resolve(__dirname, "..", "..");

const projectPath = (...parts) => path.join(PROJECT_DIR, ...parts);
const readProjectFile = (relativePath) =>
  fs.readFileSync(projectPath(relativePath), "utf8");

const BLANK_PAGE = "<!doctype html><html><head></head><body></body></html>";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(predicate, { timeout = 3000, interval = 5 } = {}) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const value = predicate();
    if (value) return value;
    await sleep(interval);
  }
  throw new Error("waitFor: la condición no se cumplió a tiempo");
}

// Ejecuta un script del proyecto como lo haría <script src="..."> en el navegador:
// los const/let/function de nivel superior quedan en el ámbito global de la página.
function runScript(window, relativePath) {
  const element = window.document.createElement("script");
  element.textContent = `${readProjectFile(relativePath)}\n//# sourceURL=${relativePath}`;
  window.document.body.appendChild(element);
}

/**
 * @param {object}   options
 * @param {string}   [options.page]      Página HTML del proyecto a abrir (p. ej. "buscar.html").
 * @param {string}   [options.url]       URL simulada (útil para probar ?q=...).
 * @param {string[]} [options.scripts]   Scripts del proyecto a cargar, en orden (p. ej. "js/auth.js").
 * @param {object}   [options.storage]   Datos iniciales de localStorage.
 * @param {object}   [options.globals]   Variables globales a definir ANTES de los scripts.
 * @param {boolean}  [options.domReady]  Dispara DOMContentLoaded después de cargar los scripts.
 */
async function createEnv({
  page,
  url,
  scripts = [],
  storage = {},
  globals = {},
  domReady = false,
} = {}) {
  const html = page ? readProjectFile(page) : BLANK_PAGE;
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on("jsdomError", (error) => errors.push(error));

  const dom = new JSDOM(html, {
    url: url || `http://localhost/${page || ""}`,
    runScripts: "dangerously", // los <script src> externos NO se descargan (no hay red)
    pretendToBeVisual: true,
    virtualConsole,
    beforeParse(window) {
      // APIs del navegador que jsdom no trae.
      window.matchMedia =
        window.matchMedia ||
        ((query) => ({
          matches: true,
          media: query,
          addEventListener() {},
          removeEventListener() {},
          addListener() {},
          removeListener() {},
        }));
      window.Element.prototype.scrollIntoView = function () {};
      window.print = () => {};
      for (const [key, value] of Object.entries(globals)) window[key] = value;
      for (const [key, value] of Object.entries(storage)) {
        window.localStorage.setItem(
          key,
          typeof value === "string" ? value : JSON.stringify(value),
        );
      }
    },
  });

  const { window } = dom;
  if (window.document.readyState !== "complete") {
    await new Promise((resolve) =>
      window.addEventListener("load", resolve, { once: true }),
    );
  }
  scripts.forEach((file) => runScript(window, file));
  if (domReady) {
    window.document.dispatchEvent(new window.Event("DOMContentLoaded"));
  }

  return {
    window,
    document: window.document,
    errors,
    // Lee una variable global del proyecto (p. ej. "SlimCart", "PRODUCTS").
    get: (name) => window.eval(name),
    run: (code) => window.eval(code),
    runScript: (file) => runScript(window, file),
    storage: (key) => window.localStorage.getItem(key),
    close: () => window.close(),
  };
}

module.exports = {
  PROJECT_DIR,
  projectPath,
  readProjectFile,
  createEnv,
  waitFor,
  sleep,
};
