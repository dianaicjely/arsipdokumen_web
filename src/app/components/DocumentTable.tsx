import {
  AlertTriangle,
  BookOpen,
  Calendar,
  Check,
  Download,
  Edit2,
  Eye,
  FileText,
  Hash,
  ScanText,
  ShieldAlert,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";
import { type AuthUser } from "../types/auth";
import { API_BASE } from "../config";

const OFFICIAL_CATEGORIES = [
  "Surat Edaran",
  "Surat Telegram",
  "Sprint",
  "Surat Bratel",
];

export interface Document {
  id: string;
  title: string;
  category: string;
  uploadDate: string;
  uploader: string;
  fileType: string;
  status?: string;
}

interface DocumentTableProps {
  documents: Document[];
  emptyMessage?: string;
  hideMailType?: boolean;
  currentUser?: AuthUser | null;
  onRefresh?: () => void;
}

export function DocumentTable({
  documents,
  emptyMessage = "Tidak ada dokumen arsip yang cocok.",
  hideMailType = false,
  currentUser,
  onRefresh,
}: DocumentTableProps) {
  const [preview, setPreview] = useState<{
    title: string;
    content: string;
    metadata?: {
      nomor_surat?: string;
      judul?: string;
      tanggal_surat?: string;
      kategori?: string;
      jenis_surat?: string;
      tanggal_upload?: string;
      metode_ekstraksi?: string;
      tipe_berkas?: string;
    } | null;
  } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");

  // Edit Metadata Modal State (Admin Only - KF-A04)
  const [editDoc, setEditDoc] = useState<Document | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editConfirmed, setEditConfirmed] = useState(false);
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState("");

  // Delete Modal State (Admin Only - KF-A06)
  const [deleteDoc, setDeleteDoc] = useState<Document | null>(null);
  const [deleteConfirmed, setDeleteConfirmed] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const isAdmin = currentUser?.role === "admin";

  const categoryClass = (category: string) => {
    const c = (category || "").toLowerCase();
    if (c.includes("edaran")) {
      return "bg-emerald-50 text-emerald-700 border border-emerald-200";
    }
    if (c.includes("telegram")) {
      return "bg-sky-50 text-sky-700 border border-sky-200";
    }
    if (c.includes("sprint") || c.includes("perintah")) {
      return "bg-amber-50 text-amber-800 border border-amber-200";
    }
    if (c.includes("bratel")) {
      return "bg-purple-50 text-purple-700 border border-purple-200";
    }
    return "bg-blue-50 text-blue-700 border border-blue-200";
  };

  const handleView = async (doc: Document) => {
    setPreview({ title: doc.title, content: "", metadata: null });
    setPreviewLoading(true);
    setPreviewError("");
    try {
      const response = await fetch(`${API_BASE}/view/${doc.id}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Isi dokumen tidak dapat dibaca.");
      setPreview({
        title: data.nama_file || doc.title,
        content: data.content || "Tidak ada teks yang dapat ditampilkan.",
        metadata: data.metadata || null,
      });
    } catch (error) {
      setPreviewError(error instanceof Error ? error.message : "Gagal memuat pratinjau dokumen.");
    } finally {
      setPreviewLoading(false);
    }
  };

  // Open Edit Metadata Modal
  const openEditModal = (doc: Document) => {
    setEditDoc(doc);
    setEditTitle(doc.title);
    setEditCategory(doc.category || "Surat Edaran");
    setEditConfirmed(false);
    setEditError("");
  };

  // Submit Edit Metadata
  const handleSaveMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDoc || !currentUser) return;
    if (!editConfirmed) {
      setEditError("Harap centang kotak konfirmasi perubahan metadata terlebih dahulu.");
      return;
    }

    setEditLoading(true);
    setEditError("");

    try {
      const response = await fetch(`${API_BASE}/surat/${editDoc.id}/metadata`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nama_file: editTitle.trim(),
          kategori: editCategory,
          confirmed: true,
          actor_name: currentUser.username,
          actor_role: currentUser.role,
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Gagal mengubah metadata.");

      setEditDoc(null);
      if (onRefresh) onRefresh();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Gagal memperbarui metadata.");
    } finally {
      setEditLoading(false);
    }
  };

  // Open Delete Modal
  const openDeleteModal = (doc: Document) => {
    setDeleteDoc(doc);
    setDeleteConfirmed(false);
    setDeleteError("");
  };

  // Submit Delete Document
  const handleDeleteDocument = async () => {
    if (!deleteDoc || !currentUser) return;
    if (!deleteConfirmed) {
      setDeleteError("Harap centang konfirmasi penghapusan permanen.");
      return;
    }

    setDeleteLoading(true);
    setDeleteError("");

    try {
      const response = await fetch(`${API_BASE}/surat/${deleteDoc.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmed: true,
          actor_name: currentUser.username,
          actor_role: currentUser.role,
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Gagal menghapus dokumen.");

      setDeleteDoc(null);
      if (onRefresh) onRefresh();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Gagal menghapus arsip.");
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {/* 1. Mobile View: Responsive Document Cards (<md) */}
        <div className="divide-y divide-slate-100 md:hidden">
          {documents.map((doc) => (
            <div key={doc.id} className="p-4 space-y-3 transition hover:bg-slate-50/60">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 shadow-2xs">
                  <FileText size={20} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-sm text-slate-900 break-words leading-snug">
                    {doc.title}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                    <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-600">
                      ID: {doc.id}
                    </span>
                    <span>•</span>
                    <span>{doc.fileType}</span>
                    {!hideMailType && (
                      <>
                        <span>•</span>
                        <span>{doc.uploader}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-xs">
                <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ${categoryClass(doc.category)}`}>
                  {doc.category || "Belum dikategorikan"}
                </span>
                <span className="text-slate-400 text-[11px]">{doc.uploadDate || "-"}</span>
              </div>

              {/* Action Buttons for Mobile */}
              <div className="flex items-center justify-end gap-1.5 pt-1">
                <button
                  title="Lihat isi teks dokumen"
                  type="button"
                  onClick={() => void handleView(doc)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-blue-50 hover:text-blue-700 active:scale-95"
                >
                  <Eye size={14} /> Lihat
                </button>

                <a
                  title="Unduh dokumen asli"
                  href={`${API_BASE}/download/${doc.id}?username=${encodeURIComponent(
                    currentUser?.username || "pengguna"
                  )}&role=${encodeURIComponent(currentUser?.role || "pengguna")}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-blue-50 hover:text-blue-700 active:scale-95"
                >
                  <Download size={14} /> Unduh
                </a>

                {/* Admin Only Actions: Edit Metadata & Delete */}
                {isAdmin && (
                  <>
                    <button
                      title="Ubah metadata dokumen (Admin)"
                      type="button"
                      onClick={() => openEditModal(doc)}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 active:scale-95"
                    >
                      <Edit2 size={13} /> Edit
                    </button>

                    <button
                      title="Hapus arsip dokumen (Admin)"
                      type="button"
                      onClick={() => openDeleteModal(doc)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 active:scale-95"
                    >
                      <Trash2 size={13} />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* 2. Desktop View: Full Table (>=md) */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[720px] border-collapse text-left">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-[10px] uppercase tracking-[0.16em] text-slate-500">
              <tr>
                <th className="px-5 py-4 font-semibold">Nomor / Dokumen</th>
                <th className="px-5 py-4 font-semibold">Kategori</th>
                <th className="px-5 py-4 font-semibold">Tanggal</th>
                {!hideMailType && <th className="px-5 py-4 font-semibold">Jenis Surat</th>}
                <th className="px-5 py-4 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {documents.map((doc) => (
                <tr key={doc.id} className="transition hover:bg-blue-50/30">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                        <FileText size={18} />
                      </div>
                      <div className="min-w-0">
                        <p className="max-w-[340px] truncate text-sm font-medium text-slate-800" title={doc.title}>
                          {doc.title}
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          ID: {doc.id} · {doc.fileType}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <span className={`inline-flex whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${categoryClass(doc.category)}`}>
                      {doc.category || "Belum dikategorikan"}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-600">
                    {doc.uploadDate || "-"}
                  </td>
                  {!hideMailType && (
                    <td className="px-5 py-4 text-sm text-slate-600">{doc.uploader}</td>
                  )}
                  <td className="px-5 py-4">
                    <div className="flex justify-end gap-1.5">
                      <button
                        title="Lihat isi teks dokumen"
                        type="button"
                        onClick={() => void handleView(doc)}
                        className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 active:scale-95"
                      >
                        <Eye size={16} />
                      </button>
                      <a
                        title="Unduh dokumen asli"
                        href={`${API_BASE}/download/${doc.id}?username=${encodeURIComponent(
                          currentUser?.username || "pengguna"
                        )}&role=${encodeURIComponent(currentUser?.role || "pengguna")}`}
                        className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 active:scale-95"
                      >
                        <Download size={16} />
                      </a>

                      {/* Admin Only Actions: Edit Metadata & Delete */}
                      {isAdmin && (
                        <>
                          <button
                            title="Ubah metadata dokumen (Admin)"
                            type="button"
                            onClick={() => openEditModal(doc)}
                            className="rounded-lg border border-amber-200 p-2 text-amber-700 transition hover:bg-amber-50 active:scale-95"
                          >
                            <Edit2 size={16} />
                          </button>

                          <button
                            title="Hapus dokumen arsip (Admin)"
                            type="button"
                            onClick={() => openDeleteModal(doc)}
                            className="rounded-lg border border-red-200 p-2 text-red-600 transition hover:bg-red-50 active:scale-95"
                          >
                            <Trash2 size={16} />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {documents.length === 0 && (
          <div className="p-12 text-center">
            <FileText size={32} className="mx-auto mb-3 text-slate-300" />
            <p className="text-sm text-slate-500">{emptyMessage}</p>
          </div>
        )}

        <div className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500 sm:px-5 flex items-center justify-between">
          <span>
            Total arsip dokumen: <span className="font-semibold text-slate-700">{documents.length}</span>
          </span>
          {isAdmin ? (
            <span className="text-[11px] text-amber-700 font-semibold bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
              Mode Admin Aktif: Mengubah metadata & menghapus dokumen diizinkan dengan konfirmasi
            </span>
          ) : (
            <span className="text-[11px] text-blue-700 font-semibold bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
              Mode Pengguna: Hak akses melihat & mengunduh dokumen
            </span>
          )}
        </div>
      </div>

      {/* ================= MODAL EDIT METADATA DOKUMEN (KF-A04: Admin Ya, dengan konfirmasi) ================= */}
      {editDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2">
                <div className="rounded-lg bg-amber-50 p-2 text-amber-700">
                  <Edit2 size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900">Ubah Metadata Dokumen</h3>
                  <p className="text-xs text-slate-500">
                    ID Arsip: {editDoc.id} · Otoritas Administrator (KF-A04)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditDoc(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveMetadata} className="p-5 space-y-4">
              {editError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {editError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Dokumen / Berkas Penyimpanan
                </label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Klasifikasi Kategori
                </label>
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600"
                >
                  {OFFICIAL_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              {/* Requirement: Ya, dengan konfirmasi! */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle size={17} className="text-amber-600 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-900 leading-relaxed">
                    Perubahan metadata ini akan memperbarui data arsip dan dicatat di dalam Log Aktivitas Sistem.
                  </p>
                </div>

                <label className="flex items-center gap-2 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={editConfirmed}
                    onChange={(e) => setEditConfirmed(e.target.checked)}
                    className="h-4 w-4 rounded border-amber-300 text-blue-600 focus:ring-blue-500 accent-blue-600"
                  />
                  <span className="text-xs font-semibold text-amber-950">
                    Saya mengonfirmasi bahwa perubahan metadata ini sah dan akurat.
                  </span>
                </label>
              </div>

              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditDoc(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={editLoading || !editConfirmed}
                  className="rounded-xl bg-amber-700 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-40 transition"
                >
                  {editLoading ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL HAPUS DOKUMEN (KF-A06: Admin Ya, dengan konfirmasi) ================= */}
      {deleteDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white p-6 shadow-2xl space-y-4 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 text-red-600">
              <Trash2 size={26} />
            </div>

            <div>
              <h3 className="font-bold text-slate-900 text-base">Hapus Dokumen Arsip?</h3>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                Anda akan menghapus arsip <b>"{deleteDoc.title}"</b> (ID: {deleteDoc.id}). Tindakan ini bersifat permanen dan berkas fisik akan dihapus dari server.
              </p>
            </div>

            {deleteError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-700 text-left">
                {deleteError}
              </div>
            )}

            {/* Requirement: Ya, dengan konfirmasi! */}
            <div className="rounded-xl border border-red-200 bg-red-50/70 p-3 text-left space-y-1.5">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={deleteConfirmed}
                  onChange={(e) => setDeleteConfirmed(e.target.checked)}
                  className="h-4 w-4 rounded border-red-300 text-red-600 focus:ring-red-500 accent-red-600"
                />
                <span className="text-xs font-semibold text-red-950">
                  Saya setuju menghapus arsip dokumen ini secara permanen.
                </span>
              </label>
            </div>

            <div className="flex justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteDoc(null)}
                className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteDocument}
                disabled={deleteLoading || !deleteConfirmed}
                className="flex-1 rounded-xl bg-red-600 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-40 transition shadow-sm"
              >
                {deleteLoading ? "Menghapus..." : "Ya, Hapus Dokumen"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Preview Dialog */}
      {preview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau dokumen"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPreview(null);
          }}
        >
          <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-4">
              <div className="min-w-0 pr-2">
                <p className="text-[10px] uppercase tracking-[0.18em] text-slate-500">
                  Detail & Pratinjau Dokumen Arsip
                </p>
                <h3 className="mt-1 truncate font-semibold text-slate-900 text-sm sm:text-base">
                  {preview.title}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Tutup pratinjau"
                onClick={() => setPreview(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>
            <div className="overflow-y-auto p-4 sm:p-5 space-y-4">
              {previewLoading ? (
                <div className="flex flex-col items-center justify-center py-12 gap-3">
                  <div className="h-8 w-8 animate-spin rounded-full border-3 border-blue-600 border-t-transparent" />
                  <p className="text-sm text-slate-500">Membaca isi dan metadata dokumen...</p>
                </div>
              ) : previewError ? (
                <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  {previewError}
                </div>
              ) : (
                <>
                  {/* ===== METADATA PANEL ===== */}
                  {preview.metadata && (
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 overflow-hidden">
                      <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-4 py-2.5">
                        <BookOpen size={14} className="text-blue-700" />
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                          Metadata Dokumen
                        </span>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {preview.metadata.nomor_surat && (
                          <div className="flex items-start gap-3 px-4 py-2.5">
                            <Hash size={13} className="mt-0.5 shrink-0 text-slate-400" />
                            <div className="flex-1 min-w-0">
                              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">Nomor Surat</p>
                              <p className="text-sm font-mono font-semibold text-slate-900 break-all">{preview.metadata.nomor_surat}</p>
                            </div>
                          </div>
                        )}
                        {preview.metadata.judul && (
                          <div className="flex items-start gap-3 px-4 py-2.5">
                            <FileText size={13} className="mt-0.5 shrink-0 text-slate-400" />
                            <div className="flex-1 min-w-0">
                              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">Perihal / Judul</p>
                              <p className="text-sm text-slate-900 leading-snug">{preview.metadata.judul}</p>
                            </div>
                          </div>
                        )}
                        {preview.metadata.tanggal_surat && (
                          <div className="flex items-start gap-3 px-4 py-2.5">
                            <Calendar size={13} className="mt-0.5 shrink-0 text-slate-400" />
                            <div className="flex-1">
                              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">Tanggal Surat</p>
                              <p className="text-sm text-slate-900">{preview.metadata.tanggal_surat}</p>
                            </div>
                          </div>
                        )}
                        {preview.metadata.kategori && (
                          <div className="flex items-start gap-3 px-4 py-2.5">
                            <Tag size={13} className="mt-0.5 shrink-0 text-slate-400" />
                            <div className="flex-1">
                              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">Kategori</p>
                              <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold mt-0.5 ${categoryClass(preview.metadata.kategori)}`}>
                                {preview.metadata.kategori}
                              </span>
                            </div>
                          </div>
                        )}
                        {preview.metadata.metode_ekstraksi && (
                          <div className="flex items-start gap-3 px-4 py-2.5">
                            <ScanText size={13} className="mt-0.5 shrink-0 text-slate-400" />
                            <div className="flex-1">
                              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">Metode Ekstraksi</p>
                              <p className="text-xs text-slate-700">{preview.metadata.metode_ekstraksi}</p>
                            </div>
                          </div>
                        )}
                        {preview.metadata.tanggal_upload && (
                          <div className="flex items-start gap-3 px-4 py-2.5">
                            <Calendar size={13} className="mt-0.5 shrink-0 text-slate-400" />
                            <div className="flex-1">
                              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">Tanggal Unggah</p>
                              <p className="text-xs text-slate-700">{preview.metadata.tanggal_upload}</p>
                            </div>
                          </div>
                        )}
                        {preview.metadata.tipe_berkas && (
                          <div className="flex items-start gap-3 px-4 py-2.5">
                            <FileText size={13} className="mt-0.5 shrink-0 text-slate-400" />
                            <div className="flex-1">
                              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">Tipe Berkas</p>
                              <p className="text-xs text-slate-700 uppercase">{preview.metadata.tipe_berkas}</p>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* ===== TEKS OCR EKSTRAKSI ===== */}
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                      <ScanText size={12} />
                      Teks Hasil Ekstraksi OCR
                    </p>
                    <pre className="whitespace-pre-wrap break-words font-sans text-xs sm:text-sm leading-6 sm:leading-7 text-slate-700 bg-slate-50 p-4 rounded-xl border border-slate-100 max-h-72 overflow-y-auto">
                      {preview.content || "Tidak ada teks yang dapat diekstrak dari dokumen ini."}
                    </pre>
                  </div>
                </>
              )}
              <p className="border-t border-slate-100 pt-3 text-[11px] text-slate-400">
                Teks di atas diekstrak menggunakan mesin OCR dan pengurai digital. Anda dapat mengunduh berkas fisik asli melalui tombol unduh.
              </p>
            </div>
            <div className="flex justify-end border-t border-slate-200 p-3 sm:p-4">
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="rounded-lg bg-slate-950 px-4 py-2 text-xs sm:text-sm font-medium text-white hover:bg-slate-800"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
