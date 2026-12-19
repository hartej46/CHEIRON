import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
    plugins: [react()],
    build: {
        rolldownOptions: {
            output: {
                codeSplitting: {
                    groups: [
                        {
                            name: "react-vendor",
                            test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/,
                        },
                        {
                            name: "motion-vendor",
                            test: /node_modules[\\/](framer-motion|motion-dom|motion-utils)[\\/]/,
                        },
                        {
                            name: "icons-vendor",
                            test: /node_modules[\\/]lucide-react[\\/]/,
                        },
                    ],
                },
            },
        },
    },
    server: {
        port: 5173,
        proxy: {
            "/session": {
                target: "http://127.0.0.1:3000",
                changeOrigin: true,
            },
            "/health": {
                target: "http://127.0.0.1:3000",
                changeOrigin: true,
            },
            "/ice-servers": {
                target: "http://127.0.0.1:3000",
                changeOrigin: true,
            },
            "/socket.io": {
                target: "http://127.0.0.1:3000",
                ws: true,
                changeOrigin: true,
            },
        },
    },
});
