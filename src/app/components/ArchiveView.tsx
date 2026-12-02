import {
  Archive,
  FileSpreadsheet,
  Radio,
  RotateCcw,
  Search,
  Send,
  Zap,
} from "lucide-react";
import { useEffect, useState } from "react";
import { DocumentTable, type Document } from "./DocumentTable";
import { type AuthUser } from "../types/auth";
import { API_BASE } from "../config";

type ApiDocument = {
  id: number;
  nama_file: string;
  kategori?: string | null;
  arsip?: string | null;
  status?: string;
  jenis_surat: string;
  tanggal_upload?: string | null;
};

const OFFICIAL_CATEGORIES = [
  "Semua Kategori",
  "Surat Edaran",
  "Surat Telegram",
  "Sprint",
  "Surat Bratel",
];

interface ArchiveViewProps {
  currentUser?: AuthUser | null;
}

export function ArchiveView({ currentUser }: ArchiveViewProps = {}) {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [search, setSearch] = useState("");
  const [mailType, setMailType] = useState("Semua Jenis");
  const [category, setCategory] = useState("Semua Kategori");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API_BASE}/surat`);
      if (!response.ok) throw new Error("Data arsip tidak dapat dimuat dari server.");
      const result: ApiDocument[] = await response.json();
      const archived = result.map((item) => ({
        id: String(item.id),
        title: item.nama_file,
        category: item.kategori || "Belum dikategorikan",
        uploadDate: item.tanggal_upload
          ? new Date(item.tanggal_upload).toLocaleDateString("id-ID", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            })
          : "Tanggal tidak tersedia",
        uploader: item.jenis_surat === "masuk" ? "Surat Masuk" : "Surat Keluar",
        fileType: item.nama_file.split(".").pop()?.toUpperCase() || "FILE",
      }));
      setDocuments(archived);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan saat memuat arsip.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const filtered = documents.filter((item) => {
    const q = search.trim().toLowerCase();
    const matchesSearch = !q || item.title.toLowerCase().includes(q) || item.id.includes(q);
    const matchesType = mailType === "Semua Jenis" || item.uploader === mailType;
    const matchesCategory =
      category === "Semua Kategori" ||
      item.category.toLowerCase().includes(category.toLowerCase());
    return matchesSearch && matchesType && matchesCategory;
  });

  const countCategory = (name: string) => {
    return documents.filter((item) =>
      item.category.toLowerCase().includes(name.toLowerCase())
    ).length;
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="border-l-4 border-blue-600 pl-3 sm:pl-4">
          <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Pusat Arsip</p>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">Arsip Semua Dokumen</h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            Daftar seluruh dokumen tersimpan dalam 4 kategori arsip resmi.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs active:scale-95"
        >
          <RotateCcw size={16} /> Muat Ulang
        </button>
      </div>

      {/* Category Counts Breakdown */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard
          label="Total Seluruh Arsip"
          value={documents.length}
          icon={<Archive size={17} />}
          badgeColor="bg-slate-100 text-slate-700"
        />
        <StatCard
          label="Surat Edaran"
          value={countCategory("edaran")}
          icon={<FileSpreadsheet size={17} />}
          badgeColor="bg-emerald-50 text-emerald-700"
        />
        <StatCard
          label="Surat Telegram"
          value={countCategory("telegram")}
          icon={<Send size={17} />}
          badgeColor="bg-sky-50 text-sky-700"
        />
        <StatCard
          label="Sprint"
          value={countCategory("sprint")}
          icon={<Zap size={17} />}
          badgeColor="bg-amber-50 text-amber-700"
        />
        <StatCard
          label="Surat Bratel"
          value={countCategory("bratel")}
          icon={<Radio size={17} />}
          badgeColor="bg-purple-50 text-purple-700"
        />
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="grid grid-cols-1 gap-2.5 border-b border-slate-200 p-3 sm:p-4 md:grid-cols-[minmax(220px,1fr)_180px_210px_auto] md:items-center">
          <label className="relative block">
            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari nama atau nomor dokumen..."
              className="w-full rounded-lg border border-slate-200 py-2.5 pl-9 pr-3 text-xs sm:text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </label>
          <select
            value={mailType}
            onChange={(event) => setMailType(event.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs sm:text-sm outline-none focus:border-blue-500"
          >
            <option>Semua Jenis</option>
            <option>Surat Masuk</option>
            <option>Surat Keluar</option>
          </select>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs sm:text-sm outline-none focus:border-blue-500"
          >
            {OFFICIAL_CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <span className="text-xs text-slate-500 text-right md:text-left">
            {filtered.length} dokumen
          </span>
        </div>

        {error && (
          <div role="alert" className="m-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Memuat data arsip...</div>
        ) : (
          <DocumentTable
            documents={filtered}
            currentUser={currentUser}
            onRefresh={loadData}
            emptyMessage="Tidak ada arsip dokumen yang cocok dengan filter."
          />
        )}
      </section>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon,
  badgeColor,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  badgeColor: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-sm transition hover:shadow-md">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-slate-600 truncate">{label}</p>
        <div className={`rounded-lg p-1.5 ${badgeColor}`}>{icon}</div>
      </div>
      <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
        {String(value).padStart(2, "0")}
      </p>
    </div>
  );
}
