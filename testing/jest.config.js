// El tiempo máximo por prueba crece con la cantidad de usuarios (variable USUARIOS).
const usuarios = Math.max(1, Number.parseInt(process.env.USUARIOS, 10) || 200);

module.exports = {
  rootDir: __dirname,
  testEnvironment: "node",
  testMatch: ["<rootDir>/tests/**/*.test.js"],
  testTimeout: Math.max(60000, usuarios * 300),
  reporters: ["<rootDir>/reporters/resumen.js"],
};
