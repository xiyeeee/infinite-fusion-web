import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': { target: 'http://127.0.0.1:8080' },
      '/ws': { target: 'http://127.0.0.1:8080', ws: true },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('/three/')) return 'three';
          if (id.includes('/@react-three/fiber/')) return 'r3f';
          if (id.includes('/@react-three/drei/')) return 'drei';
          if (id.includes('/gsap/')) return 'gsap';
          if (id.includes('/zustand/')) return 'state';
          if (id.includes('/lucide-react/')) return 'icons';
          if (id.includes('/react-dom/') || id.includes('/react/')) return 'react';
          return undefined;
        },
      },
    },
  },
});
