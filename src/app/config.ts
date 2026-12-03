
/**
 * Konfigurasi API Base URL
 * Lokal: menggunakan backend Flask di port 5000.
 * Production: menggunakan URL backend dari environment variable.
 */

const getApiBase = (): string => {
  const apiUrl = import.meta.env.VITE_API_URL;

  if (apiUrl) {
    return apiUrl.replace(/\/+$/, "");
  }

  if (typeof window !== "undefined") {
    const host = window.location.hostname;

    return `http://${host}:5000`;
  }

  return "http://127.0.0.1:5000";
};

export const API_BASE = getApiBase();
