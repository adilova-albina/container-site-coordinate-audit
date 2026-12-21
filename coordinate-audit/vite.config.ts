import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';

// `npm run dev:https` — HTTPS с самоподписанным сертификатом.
// Нужен, чтобы открыть прототип с телефона по адресу в локальной сети:
// браузеры дают геолокацию только по HTTPS (или на localhost).
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), ...(mode === 'https' ? [basicSsl()] : [])],
}));
