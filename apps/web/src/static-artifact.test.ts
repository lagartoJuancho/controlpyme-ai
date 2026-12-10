import { describe, it, expect } from "vitest";

describe("static artifact smoke", () => {
  it("routeTree module imports without throwing", async () => {
    await expect(import("./routeTree.gen.js")).resolves.toBeDefined();
  });

  it("Shell component imports without throwing", async () => {
    await expect(import("./components/Shell.js")).resolves.toBeDefined();
  });

  it("ModulePlaceholder component imports without throwing", async () => {
    await expect(import("./components/ModulePlaceholder.js")).resolves.toBeDefined();
  });

  it("all route modules import without throwing", async () => {
    await expect(import("./routes/__root.js")).resolves.toBeDefined();
    await expect(import("./routes/index.js")).resolves.toBeDefined();
    await expect(import("./routes/revision.js")).resolves.toBeDefined();
    await expect(import("./routes/ventas.js")).resolves.toBeDefined();
    await expect(import("./routes/gastos.js")).resolves.toBeDefined();
    await expect(import("./routes/caja.js")).resolves.toBeDefined();
    await expect(import("./routes/forecast.js")).resolves.toBeDefined();
    await expect(import("./routes/comisiones.js")).resolves.toBeDefined();
    await expect(import("./routes/impuestos.js")).resolves.toBeDefined();
    await expect(import("./routes/socios.js")).resolves.toBeDefined();
    await expect(import("./routes/documentos.js")).resolves.toBeDefined();
    await expect(import("./routes/auditoria.js")).resolves.toBeDefined();
    await expect(import("./routes/configuracion.js")).resolves.toBeDefined();
    await expect(import("./routes/tesoreria.js")).resolves.toBeDefined();
    await expect(import("./routes/comprobantes.js")).resolves.toBeDefined();
    await expect(import("./routes/auth.login.js")).resolves.toBeDefined();
  });
});
