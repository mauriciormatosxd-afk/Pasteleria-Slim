"use strict";
const { createFakeBackend } = require("../helpers/fakeSupabase");
const { envWithFakeSupabase, buildOrder } = require("../helpers/pedidos");

const USER = { id: "u-1", email: "ana@correo.pe" };

describe("SlimDB.saveOrder con Supabase simulado", () => {
  test("SlimDB detecta que Supabase está configurado", async () => {
    const env = await envWithFakeSupabase(createFakeBackend(), USER);
    expect(env.get("SlimDB").configured).toBe(true);
    env.close();
  });

  test("recojo en tienda: guarda la tienda y deja la dirección en null", async () => {
    const backend = createFakeBackend();
    const env = await envWithFakeSupabase(backend, USER);
    const created = await env.get("SlimDB").saveOrder(buildOrder());
    expect(created.code).toMatch(/^SLIM-\d+$/);
    expect(backend.db.orders[0]).toMatchObject({
      user_id: "u-1", customer_email: "ana@correo.pe", delivery_type: "recojo",
      store_id: "centro", delivery_address: null, district: null, status: "recibido", total: 420,
    });
    env.close();
  });

  test("envío a domicilio: guarda dirección y distrito y deja la tienda en null", async () => {
    const backend = createFakeBackend();
    const env = await envWithFakeSupabase(backend, USER);
    await env.get("SlimDB").saveOrder(buildOrder({ delivery: "domicilio", shipping: 80, total: 500 }));
    expect(backend.db.orders[0]).toMatchObject({
      delivery_type: "domicilio", store_id: null, delivery_address: "Jr. Puno 123", district: "El Tambo",
    });
    env.close();
  });

  test("guarda cada ítem con su pedido, precio y cantidad", async () => {
    const backend = createFakeBackend();
    const env = await envWithFakeSupabase(backend, USER);
    const created = await env.get("SlimDB").saveOrder(
      buildOrder({ items: [
        { id: 1, name: "Torta", price: 420, qty: 1 },
        { id: 3, name: "Cupcakes", price: 210, qty: 2 },
      ] }),
    );
    expect(backend.db.order_items).toEqual([
      { order_id: created.id, product_id: 1, product_name: "Torta", unit_price: 420, quantity: 1 },
      { order_id: created.id, product_id: 3, product_name: "Cupcakes", unit_price: 210, quantity: 2 },
    ]);
    env.close();
  });

  test("sin sesión de Supabase pide iniciar sesión y no guarda nada", async () => {
    const backend = createFakeBackend();
    const env = await envWithFakeSupabase(backend, null);
    await expect(env.get("SlimDB").saveOrder(buildOrder())).rejects.toThrow(/Inicia sesión/);
    expect(backend.db.orders).toHaveLength(0);
    env.close();
  });

  test("si fallan los ítems, el pedido se borra (no quedan pedidos vacíos)", async () => {
    const backend = createFakeBackend({ failItemsEvery: 1 });
    const env = await envWithFakeSupabase(backend, USER);
    await expect(env.get("SlimDB").saveOrder(buildOrder())).rejects.toThrow(/fallo simulado/);
    expect(backend.db.orders).toHaveLength(0);
    expect(backend.stats.rollbacks).toBe(1);
    env.close();
  });

  test("saveClaim devuelve el número que genera la base de datos", async () => {
    const backend = createFakeBackend();
    const env = await envWithFakeSupabase(backend, USER);
    const code = await env.get("SlimDB").saveClaim({ tipo: "Reclamo", detalle: "x" });
    expect(code).toBe("SIM-000001");
    expect(backend.db.claims[0].payload).toEqual({ tipo: "Reclamo", detalle: "x" });
    env.close();
  });
});
