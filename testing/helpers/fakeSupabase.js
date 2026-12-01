"use strict";
/**
 * Supabase SIMULADO en memoria. Se inyecta como window.supabase antes de cargar
 * js/supabase.js, así nunca se toca el proyecto real ni la red.
 * Varios clientes pueden compartir la misma "base de datos" para simular
 * usuarios distintos pidiendo al mismo tiempo.
 */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function createFakeBackend({ failItemsEvery = 0, latency = [1, 8] } = {}) {
  const db = { orders: [], order_items: [], claims: [] };
  const stats = { itemInserts: 0, ordersCreated: 0, rollbacks: 0 };
  let orderSeq = 2847; // equivale a la secuencia order_code_seq de la base real
  let claimSeq = 0;
  let idSeq = 0;

  const delay = () =>
    sleep(latency[0] + Math.random() * (latency[1] - latency[0]));

  function makeClient(user) {
    const fail = (message) => ({ data: null, error: new Error(message) });

    return {
      auth: {
        async getUser() {
          await delay();
          return { data: { user }, error: null };
        },
      },
      async rpc(name, args) {
        await delay();
        if (name !== "submit_claim") return fail(`rpc desconocido: ${name}`);
        claimSeq += 1;
        const code = `SIM-${String(claimSeq).padStart(6, "0")}`;
        db.claims.push({ code, payload: args.payload });
        return { data: code, error: null };
      },
      from(table) {
        if (table === "orders") {
          return {
            insert: (row) => ({
              select: () => ({
                async single() {
                  await delay();
                  // Emula la política RLS "orders owner create".
                  if (!user || row.user_id !== user.id) {
                    return fail("new row violates row-level security policy");
                  }
                  orderSeq += 1;
                  const created = { ...row, id: `o-${++idSeq}`, code: `SLIM-${orderSeq}` };
                  db.orders.push(created);
                  stats.ordersCreated += 1;
                  return { data: { id: created.id, code: created.code }, error: null };
                },
              }),
            }),
            delete: () => ({
              async eq(column, value) {
                await delay();
                const before = db.orders.length;
                db.orders = db.orders.filter((o) => o[column] !== value);
                if (db.orders.length < before) stats.rollbacks += 1;
                return { error: null };
              },
            }),
          };
        }
        if (table === "order_items") {
          return {
            async insert(rows) {
              await delay();
              stats.itemInserts += 1;
              if (failItemsEvery && stats.itemInserts % failItemsEvery === 0) {
                return { error: new Error("fallo simulado al guardar los ítems") };
              }
              db.order_items.push(...rows);
              return { error: null };
            },
          };
        }
        throw new Error(`tabla no simulada: ${table}`);
      },
    };
  }

  return { db, stats, makeClient };
}

module.exports = { createFakeBackend };
