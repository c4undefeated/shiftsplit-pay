import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base so the static build works on any host or sub-path (GitHub Pages, Netlify, file share).
export default defineConfig({
  base: './',
  plugins: [react()],
});
