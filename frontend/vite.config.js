import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In development, Vite serves the UI on :5173 and forwards API calls to Flask on :5000.
export default defineConfig({
  plugins: [react()],
  build: {
    // The one-file build keeps every chunk (including the embedded clips) inside the same script.
    rollupOptions: { output: { inlineDynamicImports: !!process.env.VITE_STANDALONE } },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:5000",
      "/audio": "http://127.0.0.1:5000",
    },
  },
});
