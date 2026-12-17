/// <reference types="vitest/config" />
import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
const dirname = typeof __dirname !== 'undefined' ? __dirname : path.dirname(fileURLToPath(import.meta.url));

// More info at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon
export default defineConfig({
  plugins: [tailwindcss(), sveltekit()],
  optimizeDeps: {
    // The MapLibre v6 module worker can fail to bundle during dependency
    // pre-bundling, so it is served as-is (see mapStyle.js / seamapGL.js).
    // The Leaflet bridge is excluded too: pre-bundling it makes it import a
    // generated `leaflet` chunk, and two Vite servers sharing node_modules/.vite
    // can pair that chunk with a leaflet build missing the export it asks for.
    // Served as source, it resolves `leaflet` exactly like the rest of the app.
    exclude: ['maplibre-gl', '@maplibre/maplibre-gl-leaflet']
  },
  ssr: {
    noExternal: ['@xyflow/svelte']
  },
  test: {
    expect: {
      requireAssertions: true
    },
    projects: [{
      extends: './vite.config.js',
      test: {
        name: 'client',
        browser: {
          enabled: true,
          provider: playwright(),
          api: 63320,
          instances: [{
            browser: 'chromium',
            headless: true
          }]
        },
        include: ['src/**/*.svelte.{test,spec}.{js,ts}'],
        exclude: ['src/lib/server/**']
      }
    }, {
      extends: './vite.config.js',
      test: {
        name: 'server',
        environment: 'node',
        include: ['src/**/*.{test,spec}.{js,ts}'],
        exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
      }
    }, {
      extends: true,
      plugins: [
      // The plugin will run tests for the stories defined in your Storybook config
      // See options at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon#storybooktest
      storybookTest({
        configDir: path.join(dirname, '.storybook')
      })],
      test: {
        name: 'storybook',
        browser: {
          enabled: true,
          headless: true,
          provider: playwright({}),
          api: 63320,
          instances: [{
            browser: 'chromium'
          }]
        }
      }
    }]
  }
});