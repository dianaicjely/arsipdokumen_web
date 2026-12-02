import { useState } from "react";
import {
  Eye,
  EyeOff,
  FolderOpen,
  KeyRound,
  Lock,
  LogRight,
  Shield,
  ShieldAlert,
  ShieldCheck,
  User,
  Users,
} from "lucide-react";
import { type AuthUser } from "../types/auth";
import { API_BASE } from "../config";

interface LoginProps {
  onLoginSuccess: (user: AuthUser) => void;
}

export function Login({ onLoginSuccess }: LoginProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError("Silakan masukkan username dan password.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch(`${API_BASE}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          password: password.trim(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Gagal masuk. Periksa kembali akun Anda.");
      }

      if (data.success && data.user) {
        onLoginSuccess(data.user);
      } else {
        throw new Error("Respon server tidak valid.");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan koneksi.";
      if (
        msg.toLowerCase().includes("failed to fetch") ||
        msg.toLowerCase().includes("networkerror") ||
        msg.toLowerCase().includes("load failed")
      ) {
        setError(
          `Gagal terhubung ke server backend (${API_BASE}). Pastikan backend Flask sudah dijalankan di terminal: python backend/app.py`
        );
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  // Quick preset account buttons
  const setQuickAccount = (uname: string, pass: string) => {
    setUsername(uname);
    setPassword(pass);
    setError("");
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center p-4 relative overflow-hidden select-none">
      {/* Background Decorative Rings */}
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-blue-600/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-indigo-600/15 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-100 z-10 transition-all">
        {/* Header Section */}
        <div className="bg-[#0b1018] p-6 text-slate-100 text-center relative border-b border-white/10">
          <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-lg mb-3">
            <FolderOpen size={30} />
          </div>
          <h2 className="text-lg font-bold tracking-tight text-white">
            Sistem Klasifikasi Dokumen Arsip
          </h2>
          <p className="text-xs text-blue-300 font-semibold mt-0.5 tracking-wide uppercase">
            INFOLAHTADAM IV/DIPONEGORO
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            Masuk dengan akun terdaftar untuk mengakses dokumen arsip dinas
          </p>
        </div>

        {/* Main Form */}
        <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 animate-in fade-in"
            >
              <ShieldAlert size={16} className="shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Username Input */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
              Username
            </label>
            <div className="relative">
              <User
                size={17}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username Anda"
                autoComplete="username"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-3 pl-10 pr-3.5 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-100"
                required
              />
            </div>
          </div>

          {/* Password Input */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
              Password
            </label>
            <div className="relative">
              <Lock
                size={17}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password Anda"
                autoComplete="current-password"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-3 pl-10 pr-10 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-100"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-700 py-3.5 text-sm font-bold text-white shadow-md transition hover:bg-blue-800 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <span className="h-4 w-4 border-2 border-white/80 border-t-transparent rounded-full animate-spin" />
                Memverifikasi...
              </span>
            ) : (
              <>
                <KeyRound size={17} /> Masuk ke Sistem
              </>
            )}
          </button>

          {/* Quick Demo Selector for Evaluation */}
          <div className="pt-3 border-t border-slate-100">
            <p className="text-[11px] font-semibold text-slate-500 text-center mb-2">
              Pilih Akses Cepat untuk Menguji Hak Akses:
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setQuickAccount("admin", "admin123")}
                className={`flex flex-col items-center justify-center p-2.5 rounded-xl border transition text-center ${
                  username === "admin"
                    ? "border-red-500 bg-red-50/60 text-red-900 font-bold"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <div className="flex items-center gap-1 text-xs">
                  <ShieldCheck size={14} className="text-red-600" />
                  <span>Akun Admin</span>
                </div>
                <span className="text-[10px] text-slate-400 mt-0.5">admin / admin123</span>
              </button>

              <button
                type="button"
                onClick={() => setQuickAccount("user", "user123")}
                className={`flex flex-col items-center justify-center p-2.5 rounded-xl border transition text-center ${
                  username === "user"
                    ? "border-blue-500 bg-blue-50/60 text-blue-900 font-bold"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <div className="flex items-center gap-1 text-xs">
                  <User size={14} className="text-blue-600" />
                  <span>Pengguna Internal</span>
                </div>
                <span className="text-[10px] text-slate-400 mt-0.5">user / user123</span>
              </button>
            </div>
          </div>
        </form>

        {/* Footer Policy Notes */}
        <div className="bg-slate-50 px-6 py-3.5 border-t border-slate-100 text-center">
          <p className="text-[11px] text-slate-500">
            Hak akses disesuaikan dengan peran: <b>Admin</b> (kelola akun & arsip) atau{" "}
            <b>Pengguna Internal</b> (unggah & pencarian dokumen).
          </p>
        </div>
      </div>
    </div>
  );
}
