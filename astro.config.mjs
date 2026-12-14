import {defineConfig} from 'astro/config';
import react from '@astrojs/react';
import cloudflare from '@astrojs/cloudflare';

// Runs as a Cloudflare Worker. `platformProxy` lets `astro dev` read secrets from .dev.vars.
export default defineConfig({
  output: 'server',
  adapter: cloudflare({platformProxy: {enabled: true}, imageService: 'passthrough'}),
  integrations: [react()],
});
