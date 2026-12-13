import {defineConfig} from 'astro/config';import react from '@astrojs/react';import node from '@astrojs/node';
export default defineConfig({output:'server',adapter:cloudflare(),integrations:[react()]});
