"use strict";
/**
 * SIMULACIÓN de N usuarios a la vez (200 por defecto; ver USUARIOS), 100 % en local.
 * Valida la LÓGICA de la app (aislamiento entre usuarios, códigos únicos, rollback);
 * NO mide la capacidad real de Supabase, que requeriría un servidor real.
 */
const { createEnv } = require("../helpers/env");
const { createFakeBackend } = require("../helpers/fakeSupabase");
const { envWithFakeSupabase, buildOrder } = require("../helpers/pedidos");

// Cantidad de usuarios: por defecto 200. Se cambia con la variable de entorno USUARIOS,
// p. ej. (PowerShell) $env:USUARIOS=500; npm test
const USERS = Math.max(1, Number.parseInt(process.env.USUARIOS, 10) || 200);
const FAILS = Math.floor(USERS / 10); // con failItemsEvery: 10 falla 1 de cada 10 pedidos
const range = (n) => Array.from({ length: n }, (_, i) => i);

describe(`${USERS} navegadores independientes (modo demostración)`, () => {
  test("cada usuario se registra y arma su carrito sin mezclarse con los demás", async () => {
    const outcomes = await Promise.all(
      range(USERS).map(async (i) => {
        const env = await createEnv({ scripts: ["js/auth.js", "js/cart.js"] });
        const Auth = env.get("SlimAuth");
        const Cart = env.get("SlimCart");

        const email = `cliente${i}@correo.pe`;
        const register = await Auth.register({
          email, password: `Clave-${i}!`, nombres: `Cliente${i}`, apellidos: "Prueba",
          tipoDoc: "DNI", numeroDoc: String(10000000 + i), telefono: "999000111",
          domicilio: "Av. Real 1", distrito: "Huancayo",
        });
        const qty = (i % 5) + 1;
        for (let k = 0; k < qty; k++) Cart.add({ id: i, name: `Producto ${i}`, price: 100 + i, img: "x.webp" });

        const result = {
          ok: register.ok,
          email: Auth.current().email,
          users: JSON.parse(env.storage("slim-users")).length,
          count: Cart.count(),
          expectedCount: qty,
          subtotal: Cart.totals(Cart.load()).subtotal,
          expectedSubtotal: (100 + i) * qty,
          sessionLeaksSecret: /passwordHash|Clave-/.test(env.storage("slim-session")),
          expectedEmail: email,
        };
        env.close();
        return result;
      }),
    );

    expect(outcomes).toHaveLength(USERS);
    expect(outcomes.every((o) => o.ok)).toBe(true);
    expect(outcomes.every((o) => o.email === o.expectedEmail)).toBe(true);
    expect(outcomes.every((o) => o.users === 1)).toBe(true); // nadie ve cuentas ajenas
    expect(outcomes.every((o) => o.count === o.expectedCount)).toBe(true);
    expect(outcomes.every((o) => o.subtotal === o.expectedSubtotal)).toBe(true);
    expect(outcomes.some((o) => o.sessionLeaksSecret)).toBe(false);
    expect(new Set(outcomes.map((o) => o.email)).size).toBe(USERS);
  });
});

describe(`${USERS} pedidos simultáneos contra un Supabase simulado`, () => {
  test("todos los pedidos tienen código único y sus ítems", async () => {
    const backend = createFakeBackend();
    const envs = await Promise.all(
      range(USERS).map((i) => envWithFakeSupabase(backend, { id: `u-${i}`, email: `c${i}@correo.pe` })),
    );

    const settled = await Promise.allSettled(
      envs.map((env, i) =>
        env.get("SlimDB").saveOrder(
          buildOrder({ items: [{ id: i, name: `P${i}`, price: 50, qty: 2 }], subtotal: 100, total: 100 }),
        ),
      ),
    );
    envs.forEach((e) => e.close());

    expect(settled.filter((s) => s.status === "fulfilled")).toHaveLength(USERS);
    expect(backend.db.orders).toHaveLength(USERS);
    expect(new Set(backend.db.orders.map((o) => o.code)).size).toBe(USERS); // sin códigos repetidos
    expect(new Set(backend.db.orders.map((o) => o.user_id)).size).toBe(USERS); // cada pedido es de su dueño
    expect(backend.db.order_items).toHaveLength(USERS);
  });

  test("con 10 % de fallos al guardar ítems no quedan pedidos huérfanos", async () => {
    const backend = createFakeBackend({ failItemsEvery: 10 });
    const envs = await Promise.all(
      range(USERS).map((i) => envWithFakeSupabase(backend, { id: `u-${i}`, email: `c${i}@correo.pe` })),
    );

    const settled = await Promise.allSettled(
      envs.map((env) => env.get("SlimDB").saveOrder(buildOrder())),
    );
    envs.forEach((e) => e.close());

    const failed = settled.filter((s) => s.status === "rejected");
    expect(failed).toHaveLength(FAILS);
    expect(settled.filter((s) => s.status === "fulfilled")).toHaveLength(USERS - FAILS);

    const orderIds = new Set(backend.db.orders.map((o) => o.id));
    const withItems = new Set(backend.db.order_items.map((i) => i.order_id));
    expect(backend.db.orders).toHaveLength(USERS - FAILS);
    expect([...orderIds].every((id) => withItems.has(id))).toBe(true); // ningún pedido sin ítems
    expect([...withItems].every((id) => orderIds.has(id))).toBe(true); // ningún ítem sin pedido
    expect(backend.stats.rollbacks).toBe(FAILS);
  });
});
