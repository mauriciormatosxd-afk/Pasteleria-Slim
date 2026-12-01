"use strict";
// Utilidades compartidas por los tests de pedidos (no es un test: no termina en .test.js).
const { createEnv } = require("./env");

// Abre una "pestaña" con js/supabase.js apuntando a un Supabase SIMULADO.
function envWithFakeSupabase(backend, user) {
  const client = backend.makeClient(user);
  return createEnv({
    globals: {
      SUPABASE_CONFIG: { url: "http://supabase.simulado", anonKey: "clave-falsa" },
      supabase: { createClient: () => client },
    },
    scripts: ["js/supabase.js"],
  });
}

function buildOrder(overrides = {}) {
  return {
    delivery: "recojo",
    localId: "centro",
    payment: "yape",
    subtotal: 420,
    shipping: 0,
    discount: 0,
    total: 420,
    data: {
      fullname: "Ana Quispe",
      phone: "999888777",
      date: "2026-12-10",
      slot: "10:00 - 12:00",
      address: "Jr. Puno 123",
      district: "El Tambo",
      reference: "",
    },
    items: [{ id: 1, name: "Torta de Chocolate Belga", price: 420, qty: 1 }],
    ...overrides,
  };
}

module.exports = { envWithFakeSupabase, buildOrder };
