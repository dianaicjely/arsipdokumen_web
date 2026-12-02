import { useEffect, useState } from "react";
import {
  Activity,
  Calendar,
  CheckCircle2,
  Clock,
  Filter,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  User,
} from "lucide-react";
import { type ActivityLogItem, type AuthUser } from "../types/auth";
import { API_BASE } from "../config";

interface ActivityLogsProps {
  currentUser: AuthUser;
}

export function ActivityLogs({ currentUser }: ActivityLogsProps) {
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("Semua");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadLogs = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API_BASE}/logs`);
      if (!response.ok) throw new Error("Gagal memuat catatan aktivitas sistem.");
      const data = await response.json();
      setLogs(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan memuat log aktivitas.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLogs();
  }, []);

  const filteredLogs = logs.filter((log) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      log.username.toLowerCase().includes(q) ||
      log.aktivitas.toLowerCase().includes(q) ||
      (log.detail || "").toLowerCase().includes(q);

    const matchesRole =
      roleFilter === "Semua" ||
      (roleFilter === "Admin" && log.role.toLowerCase() === "admin") ||
      (roleFilter === "Pengguna" && log.role.toLowerCase() === "pengguna");

    return matchesSearch && matchesRole;
  });

  const getActivityBadgeColor = (aktivitas: string) => {
    const a = aktivitas.toLowerCase();
    if (a.includes("hapus") || a.includes("gagal") || a.includes("tolak")) {
      return "bg-red-50 text-red-700 border-red-200";
    }
    if (a.includes("ubah") || a.includes("update") || a.includes("edit")) {
      return "bg-amber-50 text-amber-800 border-amber-200";
    }
    if (a.includes("unggah") || a.includes("upload") || a.includes("tambah")) {
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    }
    if (a.includes("login") || a.includes("masuk")) {
      return "bg-blue-50 text-blue-700 border-blue-200";
    }
    return "bg-slate-100 text-slate-700 border-slate-200";
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="border-l-4 border-blue-600 pl-4">
          <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">
            Audit Trail & Transparansi (KF-A08)
          </p>
          <h2 className="text-xl font-bold text-slate-900">
            Catatan Aktivitas Administrasi
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Riwayat pencatatan aktivitas login, pengunggahan, perubahan metadata, dan penghapusan dokumen.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadLogs()}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 active:scale-95 transition"
        >
          <RefreshCw size={15} /> Muat Ulang Log
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
          {error}
        </div>
      )}

      {/* Main Table Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/* Search & Filter Bar */}
        <div className="grid grid-cols-1 gap-3 border-b border-slate-200 p-4 sm:grid-cols-[1fr_200px_auto] sm:items-center bg-slate-50/50">
          <div className="relative">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari berdasarkan nama pengguna, aksi, atau detail..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-xs sm:text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div className="flex items-center gap-2">
            <Filter size={16} className="text-slate-400 shrink-0" />
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm outline-none focus:border-blue-500"
            >
              <option value="Semua">Semua Hak Akses</option>
              <option value="Admin">Administrator Saja</option>
              <option value="Pengguna">Pengguna Internal Saja</option>
            </select>
          </div>

          <span className="text-xs text-slate-500 text-right sm:text-left">
            Menampilkan {filteredLogs.length} catatan
          </span>
        </div>

        {/* Logs Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] border-collapse text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
              <tr>
                <th className="px-5 py-3.5">Waktu & Tanggal</th>
                <th className="px-5 py-3.5">Pelaksana (User)</th>
                <th className="px-5 py-3.5">Aktivitas</th>
                <th className="px-5 py-3.5">Keterangan / Rincian</th>
                <th className="px-5 py-3.5 text-right">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-sm text-slate-500">
                    Memuat riwayat aktivitas sistem...
                  </td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-sm text-slate-500">
                    Tidak ada catatan aktivitas yang sesuai dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const isAdmin = log.role.toLowerCase() === "admin";
                  return (
                    <tr key={log.id} className="transition hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 whitespace-nowrap text-xs text-slate-600">
                        <div className="flex items-center gap-1.5 font-mono">
                          <Clock size={13} className="text-slate-400" />
                          <span>{log.created_at || "-"}</span>
                        </div>
                      </td>

                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                              isAdmin
                                ? "bg-red-50 text-red-700 border border-red-200"
                                : "bg-blue-50 text-blue-700 border border-blue-200"
                            }`}
                          >
                            {isAdmin ? <Shield size={11} /> : <User size={11} />}
                            {log.username}
                          </span>
                        </div>
                      </td>

                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${getActivityBadgeColor(
                            log.aktivitas
                          )}`}
                        >
                          <Activity size={12} />
                          {log.aktivitas}
                        </span>
                      </td>

                      <td className="px-5 py-3.5 text-xs text-slate-700 max-w-[340px] break-words leading-relaxed">
                        {log.detail || "-"}
                      </td>

                      <td className="px-5 py-3.5 text-right whitespace-nowrap font-mono text-[11px] text-slate-400">
                        {log.ip_address || "127.0.0.1"}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400">
          Catatan aktivitas tercatat secara otomatis dan tidak dapat diubah oleh pengguna.
        </div>
      </div>
    </div>
  );
}
