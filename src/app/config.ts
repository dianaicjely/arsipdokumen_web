/**
 * Konfigurasi API Base URL Dinamis
 * Otomatis menyesuaikan apakah diakses via localhost, 127.0.0.1,
 * atau IP Wi-Fi/LAN ketika dibuka dari HP (smartphone).
 */
export const getApiBase = (): string => {
  if (typeof window !== "undefined" && window.location && window.location.hostname) {
    const host = window.location.hostname;
    return `http://${host}:5000`;
  }
  return "http://127.0.0.1:5000";
};

export const API_BASE = getApiBase();
