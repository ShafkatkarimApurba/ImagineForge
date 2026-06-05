import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    define: {
      'process.env': {
        FAL_API_KEY: process.env.FAL_API_KEY || process.env.FAL_KEY || '',
        FAL_KEY: process.env.FAL_KEY || process.env.FAL_API_KEY || '',
        REPLICATE_API_TOKEN: process.env.REPLICATE_API_TOKEN || '',
        XAI_API_KEY: process.env.XAI_API_KEY || process.env.XAI_KEY || '',
        CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_API_TOKEN || process.env.CLOUDFLARE_KEY || '',
      }
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
