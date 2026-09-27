// Smart API Base resolver:
// - On localhost: connects to http://localhost:8000
// - On Vercel (same-domain): connects to relative '/api' endpoints
// - When VITE_API_BASE is provided: uses the specified URL
export const API_BASE = import.meta.env.VITE_API_BASE ?? (
  typeof window !== 'undefined' && 
  window.location.hostname !== 'localhost' && 
  window.location.hostname !== '127.0.0.1'
    ? ''
    : 'http://localhost:8000'
);
