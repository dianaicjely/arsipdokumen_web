import { useEffect, useMemo, useState } from "react";
import {
  Archive,
  Clock3,
  FileSpreadsheet,
  FileText,
  FileInput,
  FileOutput,
  Files,
  Radio,
  Send,
  Zap,
} from "lucide-react";
import { API_BASE } from "../config";

type DashboardDocument = {
  id: number;
  nama_file: string;
  kategori?: string | null;
  status?: string;
  jenis_surat: string;
  tanggal_upload?: string | null;
};

const OFFICIAL_CATEGORIES = [
  { name: "Surat Edaran", icon: FileSpreadsheet, color: "text-emerald-700 bg-emerald-50 border-emerald-200" },
  { name: "Surat Telegram", icon: Send, color: "text-sky-700 bg-sky-50 border-sky-200" },
  { name: "Sprint", icon: Zap, color: "text-amber-800 bg-amber-50 border-amber-200" },
  { name: "Surat Bratel", icon: Radio, color: "text-purple-700 bg-purple-50 border-purple-200" },
];

export function Dashboard() {
  const [data, setData] = useState<DashboardDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/surat`)
      .then((response) => {
        if (!response.ok) throw new Error("Data dashboard tidak dapat dimuat.");
        return response.json();
      })
      .then((result: DashboardDocument[]) => {
        if (!cancelled) setData(result);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Backend tidak dapat dihubungi.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const totalMasuk = data.filter((item) => item.jenis_surat === "masuk").length;
  const totalKeluar = data.filter((item) => item.jenis_surat === "keluar").length;

  const getCategoryCount = (categoryName: string) => {
    return data.filter((item) =>
      (item.kategori || "").toLowerCase().includes(categoryName.toLowerCase())
    ).length;
  };

  const categoryBadgeClass = (category: string) => {
    const c = (category || "").toLowerCase();
    if (c.includes("edaran")) return "bg-emerald-50 text-emerald-700 border border-emerald-200";
    if (c.includes("telegram")) return "bg-sky-50 text-sky-700 border border-sky-200";
    if (c.includes("sprint") || c.includes("perintah")) return "bg-amber-50 text-amber-800 border border-amber-200";
    if (c.includes("bratel")) return "bg-purple-50 text-purple-700 border border-purple-200";
    return "bg-blue-50 text-blue-700 border border-blue-200";
  };

  const recent = data.slice(0, 6);

  return (
    <div className="space-y-6">
      <div className="border-l-4 border-blue-600 pl-4">
        <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Ringkasan Sistem</p>
        <h2 className="text-xl font-bold text-slate-900">Dashboard Arsip Dokumen</h2>
        <p className="mt-1 text-sm text-slate-500">
          Ikhtisar pengelolaan dan klasifikasi arsip 4 kategori dokumen dinas.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error} Pastikan backend Flask sudah berjalan.
        </div>
      )}

      {/* Top 4 Stat Cards: Categories Breakdown */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {OFFICIAL_CATEGORIES.map(({ name, icon: Icon, color }) => {
          const count = getCategoryCount(name);
          return (
            <div
              key={name}
              className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="flex items-start justify-between">
                <div className={`rounded-xl border p-2.5 ${color}`}>
                  <Icon size={20} />
                </div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Kategori
                </span>
              </div>
              <p className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900">
                {loading ? "—" : String(count).padStart(2, "0")}
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-800">{name}</p>
              <p className="mt-0.5 text-xs text-slate-500">Dokumen terarsip</p>
            </div>
          );
        })}
      </div>

      {/* Global Totals Summary */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
            <Files size={22} />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">Total Seluruh Arsip</p>
            <p className="text-xl font-bold text-slate-900">{loading ? "—" : data.length} dokumen</p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
            <FileInput size={22} />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">Total Surat Masuk</p>
            <p className="text-xl font-bold text-slate-900">{loading ? "—" : totalMasuk} dokumen</p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
            <FileOutput size={22} />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">Total Surat Keluar</p>
            <p className="text-xl font-bold text-slate-900">{loading ? "—" : totalKeluar} dokumen</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.1fr_0.9fr]">
        {/* Category Proportions */}
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
            <FileSpreadsheet size={18} className="text-slate-600" />
            <div>
              <p className="text-[10px] uppercase tracking-[0.18em] text-slate-500">Statistik</p>
              <h3 className="text-sm font-bold text-slate-900">Distribusi 4 Kategori Arsip</h3>
            </div>
          </div>
          <div className="space-y-4 p-5">
            {loading ? (
              <p className="text-sm text-slate-500">Memuat statistik...</p>
            ) : (
              OFFICIAL_CATEGORIES.map(({ name, color }) => {
                const count = getCategoryCount(name);
                const percentage = data.length > 0 ? Math.round((count / data.length) * 100) : 0;
                return (
                  <div key={name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs sm:text-sm">
                      <span className="font-semibold text-slate-700">{name}</span>
                      <span className="font-mono text-slate-600">
                        {count} dokumen ({percentage}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-blue-700 transition-all duration-500"
                        style={{ width: `${Math.max(percentage, count > 0 ? 6 : 0)}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Recent Archived Documents (No status badges, only category) */}
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
            <Clock3 size={18} className="text-slate-600" />
            <div>
              <p className="text-[10px] uppercase tracking-[0.18em] text-slate-500">Aktivitas</p>
              <h3 className="text-sm font-bold text-slate-900">Dokumen Arsip Terbaru</h3>
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {loading ? (
              <p className="p-5 text-sm text-slate-500">Memuat dokumen...</p>
            ) : recent.length ? (
              recent.map((item) => (
                <div key={item.id} className="flex items-center gap-3 px-4 py-3 sm:px-5 sm:py-3.5">
                  <div className="rounded-lg bg-blue-50 p-2 text-blue-700 shrink-0">
                    <FileText size={17} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-800">{item.nama_file}</p>
                    <p className="mt-0.5 truncate text-xs text-slate-400">
                      {item.jenis_surat === "masuk" ? "Surat Masuk" : "Surat Keluar"}
                    </p>
                  </div>
                  <span
                    className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ${categoryBadgeClass(
                      item.kategori || ""
                    )}`}
                  >
                    {item.kategori || "Belum dikategorikan"}
                  </span>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-sm text-slate-500">
                <Archive size={25} className="mx-auto mb-2 text-slate-300" />
                Belum ada dokumen yang diarsipkan.
              </div>
            )}
          </div>
          <div className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400">
            Semua arsip tersimpan rapi dan dapat diakses pada menu Arsip Semua.
          </div>
        </section>
      </div>
    </div>
  );
}
