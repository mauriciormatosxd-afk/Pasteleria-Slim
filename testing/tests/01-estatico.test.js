"use strict";
const fs = require("fs");
const path = require("path");
const { PROJECT_DIR, projectPath, readProjectFile, createEnv } = require("../helpers/env");

const htmlPages = fs
  .readdirSync(PROJECT_DIR)
  .filter((file) => file.endsWith(".html"));

describe("Integridad del sitio: páginas y recursos", () => {
  test("el proyecto tiene páginas HTML", () => {
    expect(htmlPages.length).toBeGreaterThan(0);
  });

  test.each(htmlPages)("%s: todos los src/href locales existen", (page) => {
    const html = readProjectFile(page);
    const refs = [...html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/g)].map((m) => m[1]);
    const local = refs
      .filter((ref) => !/^(https?:|mailto:|tel:|javascript:|data:|#|\/\/)/i.test(ref))
      .map((ref) => ref.split("#")[0].split("?")[0])
      .filter(Boolean);

    const missing = local.filter((ref) => !fs.existsSync(projectPath(ref)));
    expect(missing).toEqual([]);
  });

  test.each(htmlPages)("%s: declara idioma, viewport y título", (page) => {
    const html = readProjectFile(page);
    expect(html).toMatch(/<html[^>]*\blang=/i);
    expect(html).toMatch(/<meta[^>]*name=["']viewport["']/i);
    expect(html).toMatch(/<title>[^<]+<\/title>/i);
  });
});

describe("Catálogo de productos (PRODUCTS) y locales (LOCALES)", () => {
  let env;
  beforeAll(async () => {
    env = await createEnv({
      scripts: ["js/config.js", "js/auth.js", "js/cart.js", "js/main.js"],
    });
  });
  afterAll(() => env.close());

  test("hay productos y los ids no se repiten", () => {
    const products = env.get("PRODUCTS");
    const ids = products.map((p) => p.id);
    expect(products.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("cada producto tiene nombre, categoría y precio válido", () => {
    for (const p of env.get("PRODUCTS")) {
      expect(p.name.trim()).not.toBe("");
      expect(p.cat.trim()).not.toBe("");
      expect(Number.isFinite(p.price) && p.price > 0).toBe(true);
      expect(p.rating).toBeGreaterThanOrEqual(0);
      expect(p.rating).toBeLessThanOrEqual(5);
    }
  });

  test("la imagen de cada producto existe en assets/images", () => {
    const missing = env
      .get("PRODUCTS")
      .filter((p) => !fs.existsSync(projectPath("assets", "images", p.img)))
      .map((p) => `${p.name} -> ${p.img}`);
    expect(missing).toEqual([]);
  });

  test("los locales tienen id y código únicos, dirección y horario", () => {
    const locales = env.get("LOCALES");
    expect(locales.length).toBeGreaterThan(0);
    expect(new Set(locales.map((l) => l.id)).size).toBe(locales.length);
    expect(new Set(locales.map((l) => l.code)).size).toBe(locales.length);
    for (const l of locales) {
      expect(l.code).toMatch(/^[A-Z]{3}$/);
      expect(l.address.trim()).not.toBe("");
      expect(l.hours.trim()).not.toBe("");
    }
  });

  test("main.js no define dos productos con el mismo nombre", () => {
    const names = env.get("PRODUCTS").map((p) => p.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });
});
