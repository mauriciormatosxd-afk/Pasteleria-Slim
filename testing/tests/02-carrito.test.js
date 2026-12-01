"use strict";
const { createEnv } = require("../helpers/env");

let env;
let Cart;
const product = (id, price = 100) => ({ id, name: `Producto ${id}`, price, img: `p${id}.webp` });
const cartOf = (price, qty = 1, coupon = false) => ({ items: [{ price, qty }], coupon });
const asUser = (email) =>
  env.window.localStorage.setItem("slim-session", JSON.stringify({ email, name: email }));

beforeEach(async () => {
  env = await createEnv({
    storage: { "slim-cart-count": "7" }, // clave antigua que cart.js debe limpiar
    scripts: ["js/auth.js", "js/cart.js"],
  });
  Cart = env.get("SlimCart");
});
afterEach(() => env.close());

describe("SlimCart.totals (envío, cupón y total)", () => {
  test.each([
    ["carrito vacío no paga envío", cartOf(0, 0), false, { subtotal: 0, shipping: 0, off: 0, total: 0 }],
    ["bajo S/ 300 paga S/ 80 de envío", cartOf(210), false, { subtotal: 210, shipping: 80, off: 0, total: 290 }],
    ["S/ 299 todavía paga envío", cartOf(299), false, { subtotal: 299, shipping: 80, off: 0, total: 379 }],
    ["desde S/ 300 el envío es gratis", cartOf(300), false, { subtotal: 300, shipping: 0, off: 0, total: 300 }],
    ["recojo en tienda no paga envío", cartOf(150), true, { subtotal: 150, shipping: 0, off: 0, total: 150 }],
  ])("%s", (_name, cart, pickup, expected) => {
    expect(Cart.totals(cart, pickup)).toEqual(expected);
  });

  test("el cupón descuenta el 10 % del subtotal", () => {
    expect(Cart.totals(cartOf(420, 1, true))).toEqual({ subtotal: 420, shipping: 0, off: 42, total: 378 });
  });

  test("el descuento se redondea (25.5 -> 26)", () => {
    expect(Cart.totals(cartOf(255, 1, true))).toMatchObject({ shipping: 80, off: 26, total: 309 });
  });

  test("el envío se decide con el subtotal, antes del cupón", () => {
    // Con cupón el total baja de S/ 300, pero el envío sigue gratis.
    expect(Cart.totals(cartOf(300, 1, true))).toMatchObject({ shipping: 0, off: 30, total: 270 });
  });

  test("multiplica precio por cantidad", () => {
    expect(Cart.totals(cartOf(100, 3)).subtotal).toBe(300);
  });
});

describe("SlimCart: agregar, contar y vaciar", () => {
  test("un producto nuevo entra con cantidad 1 y tamaño Estándar", () => {
    Cart.add(product(1, 420));
    expect(Cart.load().items).toEqual([
      { id: 1, name: "Producto 1", size: "Estándar", price: 420, qty: 1, img: "p1.webp" },
    ]);
  });

  test("agregar el mismo producto suma la cantidad", () => {
    Cart.add(product(1));
    Cart.add(product(1));
    Cart.add(product(2));
    expect(Cart.load().items).toHaveLength(2);
    expect(Cart.count()).toBe(3);
  });

  test("clear deja el carrito vacío y sin cupón", () => {
    Cart.add(product(1));
    Cart.save({ ...Cart.load(), coupon: true });
    Cart.clear();
    expect(Cart.load()).toEqual({ items: [], coupon: false });
  });

  test("si el JSON guardado está dañado, devuelve un carrito vacío", () => {
    env.window.localStorage.setItem("slim-cart-invitado", "{esto no es json");
    expect(Cart.load()).toEqual({ items: [], coupon: false });
    expect(Cart.count()).toBe(0);
  });

  test("al cargar limpia la clave antigua slim-cart-count", () => {
    expect(env.storage("slim-cart-count")).toBeNull();
  });
});

describe("SlimCart: un carrito por cliente", () => {
  test("cada cuenta tiene su propio carrito", () => {
    asUser("ana@correo.pe");
    Cart.add(product(1));
    asUser("luis@correo.pe");
    expect(Cart.count()).toBe(0);
    Cart.add(product(2));
    Cart.add(product(2));
    asUser("ana@correo.pe");
    expect(Cart.count()).toBe(1);
  });

  test("adoptGuest pasa lo del invitado a la cuenta y suma repetidos", () => {
    Cart.add(product(1)); // invitado
    Cart.add(product(3));
    asUser("ana@correo.pe");
    Cart.add(product(1)); // la cuenta ya tenía el 1
    Cart.adoptGuest("ana@correo.pe");

    const items = Cart.load().items;
    expect(items.find((i) => i.id === 1).qty).toBe(2);
    expect(items.find((i) => i.id === 3).qty).toBe(1);
    expect(env.storage("slim-cart-invitado")).toBeNull(); // el carrito de invitado desaparece
  });

  test("adoptGuest sin productos de invitado no toca la cuenta", () => {
    asUser("ana@correo.pe");
    Cart.add(product(5));
    Cart.adoptGuest("ana@correo.pe");
    expect(Cart.count()).toBe(1);
  });
});
