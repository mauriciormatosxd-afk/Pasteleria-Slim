"use strict";
const { createEnv } = require("../helpers/env");

const openSearch = (query) =>
  createEnv({
    page: "buscar.html",
    url: `http://localhost/buscar.html${query === undefined ? "" : `?q=${encodeURIComponent(query)}`}`,
    scripts: ["js/config.js", "js/auth.js", "js/cart.js", "js/main.js"],
    domReady: true,
  });

const results = (env) => env.document.querySelector("[data-search-results]");

describe("Búsqueda de productos (buscar.html)", () => {
  test("sin término muestra las búsquedas populares", async () => {
    const env = await openSearch();
    expect(results(env).textContent).toContain("Búsquedas populares");
    expect(results(env).querySelectorAll("[data-suggestion]").length).toBeGreaterThan(0);
    env.close();
  });

  test("encuentra productos por nombre (sin distinguir mayúsculas)", async () => {
    const env = await openSearch("CHOCOLATE");
    expect(results(env).querySelectorAll(".product-card").length).toBeGreaterThan(0);
    expect(results(env).textContent).toMatch(/resultados para/);
    env.close();
  });

  test("encuentra productos por categoría", async () => {
    const env = await openSearch("cupcakes");
    const names = [...results(env).querySelectorAll(".product-card")].map((c) => c.textContent);
    expect(names.some((t) => /cupcakes/i.test(t))).toBe(true);
    env.close();
  });

  test("sin coincidencias muestra el mensaje de 'Sin resultados'", async () => {
    const env = await openSearch("zzzzzz");
    expect(results(env).querySelector(".empty").textContent).toMatch(/Sin resultados/);
    expect(results(env).querySelectorAll(".product-card")).toHaveLength(0);
    env.close();
  });

  test("la página carga sin errores de JavaScript", async () => {
    const env = await openSearch("torta");
    expect(env.errors).toEqual([]);
    env.close();
  });
});

describe("Seguridad: XSS por el parámetro ?q=", () => {
  const PAYLOAD = '<img src=x onerror="window.__xss=1">';

  // VULNERABILIDAD REAL detectada en js/main.js (initSearch): el término buscado entra a
  // innerHTML sin escapar. Este test describe el comportamiento CORRECTO, por eso hoy
  // está marcado `.failing` (Jest lo da por bueno mientras el fallo exista).
  // Cuando se corrija con escapeHtml(q), Jest avisará: cambia `test.failing` por `test`.
  test.failing("[FALLO CONOCIDO] el término buscado no se inyecta como HTML", async () => {
    const env = await openSearch(PAYLOAD);
    expect(results(env).querySelector("img[onerror]")).toBeNull();
    env.close();
  });

  test("con un término normal no aparece ningún elemento inesperado", async () => {
    const env = await openSearch("torta");
    expect(results(env).querySelector("img[onerror], script")).toBeNull();
    env.close();
  });
});
