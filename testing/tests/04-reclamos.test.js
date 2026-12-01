"use strict";
const { createEnv, waitFor } = require("../helpers/env");

// ---------- Plazo de 15 días hábiles (función pura de js/claims.js) ----------
describe("addBusinessDays (plazo del libro de reclamaciones)", () => {
  let env;
  let addBusinessDays;
  beforeAll(async () => {
    env = await createEnv({ scripts: ["js/config.js", "js/auth.js", "js/claims.js"] });
    addBusinessDays = env.get("addBusinessDays");
  });
  afterAll(() => env.close());

  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  test("el plazo es de 15 días hábiles", () => {
    expect(env.get("CLAIM_DEADLINE_DAYS")).toBe(15);
  });

  test("15 días hábiles desde el martes 1/12/2026 vencen el martes 22/12/2026", () => {
    expect(ymd(addBusinessDays(new Date(2026, 11, 1), 15))).toBe("2026-12-22");
  });

  test("salta sábado y domingo", () => {
    expect(ymd(addBusinessDays(new Date(2026, 11, 4), 1))).toBe("2026-12-07"); // viernes -> lunes
  });

  test("0 días devuelve la misma fecha", () => {
    expect(ymd(addBusinessDays(new Date(2026, 11, 1), 0))).toBe("2026-12-01");
  });

  test("no modifica la fecha original", () => {
    const start = new Date(2026, 11, 1);
    addBusinessDays(start, 10);
    expect(ymd(start)).toBe("2026-12-01");
  });

  test("[LIMITACIÓN CONOCIDA] no descuenta feriados (8/12 es feriado en Perú)", () => {
    // Lunes 7/12 + 1 día hábil cae el 8/12, que en Perú es feriado (Inmaculada Concepción).
    expect(ymd(addBusinessDays(new Date(2026, 11, 7), 1))).toBe("2026-12-08");
  });
});

// ---------- Formulario completo en reclamaciones.html ----------
describe("Libro de Reclamaciones (formulario)", () => {
  let env;
  let form;

  const set = (name, value) => {
    const field = form.elements[name];
    if (field) field.value = value;
  };
  const fill = (overrides = {}) => {
    const values = {
      nombres: "Ana", apellidos: "Quispe", tipoDoc: "DNI", numeroDoc: "12345678",
      domicilio: "Jr. Puno 123", distrito: "El Tambo", telefono: "999888777",
      email: "ana@correo.pe", tipoBien: "Producto", pedido: "SLIM-2848", monto: "120",
      descripcion: "Torta de chocolate", detalle: "Llegó aplastada", pedidoConsumidor: "Cambio",
      ...overrides,
    };
    Object.entries(values).forEach(([k, v]) => set(k, v));
    const radios = [...form.querySelectorAll('input[name="tipo"]')];
    (radios.find((r) => r.value === "Reclamo") || radios[0]).checked = true;
  };
  const submit = async () => {
    const before = JSON.parse(env.storage("slim-claims") || "[]").length;
    form.dispatchEvent(new env.window.Event("submit", { cancelable: true }));
    await waitFor(() => JSON.parse(env.storage("slim-claims") || "[]").length > before);
  };

  beforeEach(async () => {
    env = await createEnv({
      page: "reclamaciones.html",
      scripts: ["js/config.js", "js/auth.js", "js/cart.js", "js/claims.js"],
      domReady: true,
    });
    form = env.document.querySelector("[data-claim-form]");
  });
  afterEach(() => env.close());

  test("la página carga sin errores de JavaScript", () => {
    expect(env.errors).toEqual([]);
  });

  test("la lista de locales sale de config.js", () => {
    const locales = env.get("LOCALES");
    expect(form.elements.local.options).toHaveLength(locales.length);
  });

  test("al enviar genera el número CEN-000001-AAAA y guarda el reclamo", async () => {
    fill();
    await submit();
    const claims = JSON.parse(env.storage("slim-claims"));
    expect(claims).toHaveLength(1);
    expect(claims[0].code).toBe(`CEN-000001-${new Date().getFullYear()}`);
    expect(claims[0]).not.toHaveProperty("acepto");
    expect(env.document.querySelector("[data-claim-result]").textContent).toContain(claims[0].code);
  });

  test("la hoja indica el plazo de 15 días hábiles", async () => {
    fill();
    await submit();
    expect(env.document.querySelector("[data-claim-result]").textContent).toMatch(/15 días hábiles/);
  });

  test("el correlativo sube por local y es independiente entre locales", async () => {
    fill({ local: "centro" });
    await submit();
    fill({ local: "centro" });
    await submit();
    fill({ local: "el-tambo" });
    await submit();
    const codes = JSON.parse(env.storage("slim-claims")).map((c) => c.code.split("-").slice(0, 2).join("-"));
    expect(codes).toEqual(["CEN-000001", "CEN-000002", "TAM-000001"]);
  });

  test("el formulario se oculta y aparece la hoja al enviar", async () => {
    fill();
    await submit();
    expect(form.classList.contains("hidden")).toBe(true);
    expect(env.document.querySelector("[data-claim-result]").classList.contains("hidden")).toBe(false);
  });

  test("SEGURIDAD: el texto del usuario se escapa en la hoja (sin inyección HTML)", async () => {
    fill({ descripcion: '<img src=x onerror="window.hack=1">', detalle: "<script>window.hack=2</script>" });
    await submit();
    const result = env.document.querySelector("[data-claim-result]");
    expect(result.querySelector("img[onerror]")).toBeNull();
    expect(result.querySelector("script")).toBeNull();
    expect(result.textContent).toContain('<img src=x onerror="window.hack=1">'); // se ve como texto
  });

  test("marcar 'menor de edad' muestra y exige los datos del representante", () => {
    const guardian = env.document.querySelector("[data-guardian]");
    const minor = form.elements.menor;
    expect(guardian.classList.contains("hidden")).toBe(true);

    minor.checked = true;
    minor.dispatchEvent(new env.window.Event("change", { bubbles: true }));
    expect(guardian.classList.contains("hidden")).toBe(false);
    expect([...guardian.querySelectorAll("input")].every((i) => i.required)).toBe(true);

    minor.checked = false;
    minor.dispatchEvent(new env.window.Event("change", { bubbles: true }));
    expect(guardian.classList.contains("hidden")).toBe(true);
  });

  test("si hay sesión, el formulario se rellena con los datos del cliente", async () => {
    env.close();
    env = await createEnv({
      page: "reclamaciones.html",
      storage: { "slim-session": { email: "luis@correo.pe", nombres: "Luis", apellidos: "Rojas", telefono: "955444333" } },
      scripts: ["js/config.js", "js/auth.js", "js/cart.js", "js/claims.js"],
      domReady: true,
    });
    form = env.document.querySelector("[data-claim-form]");
    expect(form.elements.nombres.value).toBe("Luis");
    expect(form.elements.email.value).toBe("luis@correo.pe");
  });
});
