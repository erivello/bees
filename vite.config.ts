import { defineConfig } from 'vite';

// The site is published under https://erivello.github.io/bees/ (ADR-0006).
// Asset URLs in the code must use import.meta.env.BASE_URL so they follow this base.
export default defineConfig({
  base: '/bees/',
});
