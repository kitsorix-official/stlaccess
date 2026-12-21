import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://stlaccess.com',
  output: 'static',
  build: {
    format: 'directory',
    inlineStylesheets: 'never'
  }
});
