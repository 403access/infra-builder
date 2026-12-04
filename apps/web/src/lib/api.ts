import { ApiClient } from '@infra-builder/api-client';

export const api = new ApiClient({
  baseUrl: import.meta.env.VITE_API_URL ?? 'http://localhost:3001',
});
