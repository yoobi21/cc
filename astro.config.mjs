import {defineConfig} from 'astro/config';  
import react from '@astrojs/react';
import node from '@astrojs/node';

export default defineConfig({site: 'https://yoobi21.github.io', base: '/cc', output:'server',adapter:node({mode:'standalone'}),integrations:[react()]});


