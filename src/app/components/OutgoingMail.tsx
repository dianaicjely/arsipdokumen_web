import { useEffect, useState } from "react";
import {
  FileOutput,
  FileSpreadsheet,
  Radio,
  Search,
  Send,
  ShieldAlert,
  Zap,
} from "lucide-react";
import { DocumentTable, type Document } from "./DocumentTable";
import { DocumentUpload } from "./DocumentUpload";
import { type AuthUser } from "../types/auth";
import { API_BASE } from "../config";

const CATEGORIES = [
  "Semua Kategori",
  "Surat Edaran",
  "Surat Telegram",
  "Sprint",
  "Surat Bratel",
];

interface OutgoingMailProps {
  currentUser?: AuthUser | null;
}

export function OutgoingMail({ currentUser }: OutgoingMailProps = {}) {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("Semua Kategori");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const isAdmin = currentUser?.role === "admin";

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API_BASE}/surat`);
      if (!response.ok) throw new Error("Data surat keluar tidak dapat dimuat.");
      const result = await response.json();
      setDocuments(
        result
          .filter((item: any) => item.jenis_surat === "keluar")
          .map((item: any) => ({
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
            uploader: "Surat Keluar",
            fileType: item.nama_file.split(".").pop()?.toUpperCase() || "FILE",
          }))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan saat memuat surat keluar.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const filtered = documents.filter((doc) => {
    const query = search.trim().toLowerCase();
    const matchesQuery =
      !query || doc.title.toLowerCase().includes(query) || doc.id.includes(query);
    const matchesCategory =
      category === "Semua Kategori" ||
      doc.category.toLowerCase().includes(category.toLowerCase());
    return matchesQuery && matchesCategory;
  });

  const handleUpload = async (file: File, meta?: { nomorSurat?: string; judul?: string }) => {
    const form = new FormData();
    form.append("file", file);
    if (meta?.nomorSurat) form.append("nomor_surat", meta.nomorSurat);
    if (meta?.judul) form.append("judul", meta.judul);
    if (currentUser?.username) form.append("username", currentUser.username);
    if (currentUser?.role) form.append("role", currentUser.role);

    const response = await fetch(`${API_BASE}/upload-keluar`, { method: "POST", body: form });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Upload surat keluar gagal.");
    await loadData();
    alert(`Dokumen berhasil diarsipkan sebagai: ${result.nama_file || file.name}\nKategori: ${result.kategori || "Belum dikategorikan"}`);
    return result;
  };

  const countCategory = (name: string) => {
    return documents.filter((doc) =>
      doc.category.toLowerCase().includes(name.toLowerCase())
    ).length;
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="border-l-4 border-blue-600 pl-3 sm:pl-4">
          <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Arsip Dokumen</p>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">Surat Keluar</h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
            Kelola dan arsipkan dokumen surat keluar berdasarkan 4 kategori resmi.
          </p>
        </div>
        <div className="w-full sm:w-auto">
          {isAdmin ? (
            <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600 shadow-xs">
              <ShieldAlert size={16} className="text-amber-600 shrink-0" />
              <span>
                <strong>Akses Admin:</strong> Pengunggahan arsip dilakukan oleh Pengguna Internal.
              </span>
            </div>
          ) : (
            <DocumentUpload onUpload={handleUpload} buttonLabel="Pindai / Unggah Surat Keluar" />
          )}
        </div>
      </div>

      {/* Category Counts Breakdown */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        <CategoryStatCard
          label="Total Surat Keluar"
          value={documents.length}
          icon={<FileOutput size={17} />}
          badgeColor="bg-slate-100 text-slate-700"
        />
        <CategoryStatCard
          label="Surat Edaran"
          value={countCategory("edaran")}
          icon={<FileSpreadsheet size={17} />}
          badgeColor="bg-emerald-50 text-emerald-700"
        />
        <CategoryStatCard
          label="Surat Telegram"
          value={countCategory("telegram")}
          icon={<Send size={17} />}
          badgeColor="bg-sky-50 text-sky-700"
        />
        <CategoryStatCard
          label="Sprint"
          value={countCategory("sprint")}
          icon={<Zap size={17} />}
          badgeColor="bg-amber-50 text-amber-700"
        />
        <CategoryStatCard
          label="Surat Bratel"
          value={countCategory("bratel")}
          icon={<Radio size={17} />}
          badgeColor="bg-purple-50 text-purple-700"
        />
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="grid grid-cols-1 gap-2.5 border-b border-slate-200 p-3 sm:p-4 md:grid-cols-[minmax(220px,1fr)_240px_auto] md:items-center">
          <label className="relative block">
            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari nomor, perihal, nama berkas..."
              className="w-full rounded-lg border border-slate-200 py-2.5 pl-9 pr-3 text-xs sm:text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </label>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs sm:text-sm outline-none focus:border-blue-500"
          >
            {CATEGORIES.map((item) => (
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
          <div className="p-10 text-center text-sm text-slate-500">Memuat surat keluar...</div>
        ) : (
          <DocumentTable
            documents={filtered}
            hideMailType={true}
            currentUser={currentUser}
            onRefresh={loadData}
            emptyMessage="Tidak ada surat keluar yang sesuai dengan pencarian atau filter kategori."
          />
        )}
      </section>
    </div>
  );
}

function CategoryStatCard({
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
