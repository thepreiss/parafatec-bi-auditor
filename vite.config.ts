import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import packageJson from './package.json'

// https://vite.dev/config/
export default defineConfig({
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(packageJson.version)
  },
  plugins: [react()],
  css: {
    preprocessorOptions: {
      scss: {
        // Silencing deprecations from third-party libraries (e.g., Bootstrap 5.3) 
        // that still use legacy Sass features internally. 
        // Project code has been migrated to modern @use syntax.
        silenceDeprecations: ['import', 'global-builtin', 'color-functions', 'if-function'],
      },
    },
  },
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            // High-priority large dependencies splitting
            if (id.includes('jszip')) return 'vendor-jszip';
            if (id.includes('exceljs')) return 'vendor-exceljs';
            
            // PDF and Reporting
            if (id.includes('jspdf')) return 'vendor-pdf';
            if (id.includes('file-saver')) return 'vendor-utils';

            // QR Code and scanning
            if (id.includes('html5-qrcode') || id.includes('qrcode.react')) return 'vendor-qr';

            // Gemini AI
            if (id.includes('@google/generative-ai')) return 'vendor-gemini';

            // Firebase splitting
            if (id.includes('firebase') && id.includes('auth')) return 'vendor-firebase-auth';
            if (id.includes('firebase') && (id.includes('firestore') || id.includes('database'))) return 'vendor-firebase-db';
            if (id.includes('firebase')) return 'vendor-firebase';
            
            // Visualization
            if (id.includes('echarts')) return 'vendor-echarts';
            if (id.includes('chart.js')) return 'vendor-charts';
            if (id.includes('leaflet')) return 'vendor-maps';
            
            if (
              id.includes('bootstrap') || 
              id.includes('fortawesome') || 
              id.includes('bootstrap-icons') ||
              id.includes('datatables') ||
              id.includes('cropperjs') ||
              id.includes('choices.js') ||
              id.includes('nouislider') ||
              id.includes('tempus-dominus') ||
              id.includes('skycons') ||
              id.includes('inputmask')
            ) {
              return 'vendor-ui';
            }
            
            // State management and Icons
            if (id.includes('tanstack') && id.includes('query')) return 'vendor-query';
            if (id.includes('lucide')) return 'vendor-icons';
            if (id.includes('clsx') || id.includes('tailwind-merge')) return 'vendor-utils-ui';

            // Catch-all for core react bundle
            if (
              id.includes('react-dom') || 
              id.includes('react-router-dom') || 
              id.includes('remix-run') ||
              id.includes('scheduler') ||
              id.includes('use-sync-external-store') ||
              id.includes('react-is') ||
              (id.includes('react') && !id.includes('query'))
            ) {
              return 'vendor-core';
            }

            return 'vendor-misc';
          }
        },
      },
    },
  },
})
