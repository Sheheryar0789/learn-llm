// Centralized API Base configuration
// Trims any trailing slashes to prevent double slashes (e.g. //api/chat)
const rawBase = import.meta.env.VITE_API_BASE;

export const API_BASE = rawBase
  ? rawBase.trim().replace(/\/+$/, '')
  : (typeof window !== 'undefined' && 
     window.location.hostname !== 'localhost' && 
     window.location.hostname !== '127.0.0.1'
       ? ''
       : 'http://localhost:8000');

if (typeof window !== 'undefined' && !rawBase && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
  console.warn(
    '[LearnLLM] VITE_API_BASE is not configured in environment variables. ' +
    'API calls may fail if backend is hosted on an external service like Google Cloud Run.'
  );
}
