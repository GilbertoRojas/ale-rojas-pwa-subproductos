import { defineConfig } from "vite";

export default defineConfig({
  base: "./",          // rutas relativas: el mismo build sirve para la web y para Capacitor
  build: { outDir: "dist", target: "es2020", chunkSizeWarningLimit: 1500 },
});
