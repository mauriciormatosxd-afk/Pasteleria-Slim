"use strict";
const { createEnv } = require("../helpers/env");

let env;
let Auth;
let Cart;

const profile = (overrides = {}) => ({
  email: "ana@correo.pe",
  password: "Clave123!",
  nombres: "Ana",
  apellidos: "Quispe",
  tipoDoc: "DNI",
  numeroDoc: "12345678",
  telefono: "999888777",
  domicilio: "Jr. Puno 123",
  distrito: "El Tambo",
  ...overrides,
});

beforeEach(async () => {
  env = await createEnv({ scripts: ["js/auth.js", "js/cart.js"] });
  Auth = env.get("SlimAuth");
  Cart = env.get("SlimCart");
});
afterEach(() => env.close());

describe("SlimAuth en modo demostración (sin Supabase)", () => {
  test("registrar crea la cuenta y abre sesión con el nombre completo", async () => {
    expect(await Auth.register(profile())).toEqual({ ok: true });
    expect(Auth.current()).toMatchObject({ email: "ana@correo.pe", name: "Ana Quispe", distrito: "El Tambo" });
  });

  test("normaliza el correo (espacios y mayúsculas)", async () => {
    await Auth.register(profile({ email: "  ANA@Correo.PE " }));
    expect(Auth.current().email).toBe("ana@correo.pe");
  });

  test("la sesión y los datos públicos NUNCA incluyen la contraseña ni su hash", async () => {
    await Auth.register(profile());
    const session = env.storage("slim-session");
    expect(session).not.toMatch(/passwordHash/i);
    expect(session).not.toContain("Clave123!");
  });

  test("la contraseña se guarda como hash, no en texto plano", async () => {
    await Auth.register(profile());
    const users = env.storage("slim-users");
    expect(users).toMatch(/passwordHash/);
    expect(users).not.toContain("Clave123!");
  });

  test("rechaza un correo ya registrado (sin importar mayúsculas)", async () => {
    await Auth.register(profile());
    const again = await Auth.register(profile({ email: "ANA@correo.pe" }));
    expect(again).toEqual({ ok: false, error: "Ya existe una cuenta con ese correo." });
    expect(JSON.parse(env.storage("slim-users"))).toHaveLength(1);
  });

  test("login correcto abre sesión", async () => {
    await Auth.register(profile());
    await Auth.logout();
    expect(Auth.current()).toBeNull();
    expect(await Auth.login("Ana@correo.pe ", "Clave123!")).toEqual({ ok: true });
    expect(Auth.current().email).toBe("ana@correo.pe");
  });

  test("login con contraseña incorrecta falla y no abre sesión", async () => {
    await Auth.register(profile());
    await Auth.logout();
    const result = await Auth.login("ana@correo.pe", "otra-clave");
    expect(result.ok).toBe(false);
    expect(Auth.current()).toBeNull();
  });

  test("login con un correo inexistente falla", async () => {
    const result = await Auth.login("nadie@correo.pe", "x");
    expect(result).toEqual({ ok: false, error: "Correo o contraseña incorrectos." });
  });

  test("updateProfile cambia los datos pero nunca el correo", async () => {
    await Auth.register(profile());
    const updated = Auth.updateProfile({ telefono: "911222333", email: "otro@correo.pe" });
    expect(updated.telefono).toBe("911222333");
    expect(updated.email).toBe("ana@correo.pe");
  });

  test("updateProfile sin sesión devuelve null", () => {
    expect(Auth.updateProfile({ telefono: "1" })).toBeNull();
  });

  test("logout borra la sesión pero conserva la cuenta", async () => {
    await Auth.register(profile());
    await Auth.logout();
    expect(env.storage("slim-session")).toBeNull();
    expect(JSON.parse(env.storage("slim-users"))).toHaveLength(1);
  });

  test("al registrarse, el carrito del invitado pasa a la cuenta", async () => {
    Cart.add({ id: 1, name: "Torta", price: 420, img: "x.webp" });
    await Auth.register(profile());
    expect(Cart.count()).toBe(1);
    expect(env.storage("slim-cart-invitado")).toBeNull();
  });

  test("al iniciar sesión, el carrito del invitado pasa a la cuenta", async () => {
    await Auth.register(profile());
    await Auth.logout();
    Cart.add({ id: 2, name: "Pastel", price: 380, img: "y.webp" });
    await Auth.login("ana@correo.pe", "Clave123!");
    expect(Cart.load().items.map((i) => i.id)).toContain(2);
  });
});

describe("escapeHtml", () => {
  test.each([
    ["<script>alert(1)</script>", "&lt;script&gt;alert(1)&lt;/script&gt;"],
    ['<img src=x onerror="x()">', "&lt;img src=x onerror=&quot;x()&quot;&gt;"],
    ["Tom & Jerry", "Tom &amp; Jerry"],
    ["it's", "it&#39;s"],
    [null, ""],
    [undefined, ""],
    [42, "42"],
  ])("escapa %j", (input, expected) => {
    expect(env.get("escapeHtml")(input)).toBe(expected);
  });
});

describe("Limitaciones conocidas del modo demostración", () => {
  // register() lee la lista de usuarios ANTES de esperar el hash y la escribe DESPUÉS,
  // así que registros simultáneos en el MISMO navegador (p. ej. dos pestañas) se pisan.
  // Si algún día se corrige, este test pasará a "fallar" y Jest avisará: quita `.failing`.
  test.failing("[FALLO CONOCIDO] 20 registros simultáneos en el mismo navegador se guardan todos", async () => {
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        Auth.register(profile({ email: `u${i}@correo.pe` })),
      ),
    );
    expect(JSON.parse(env.storage("slim-users"))).toHaveLength(20);
  });
});
