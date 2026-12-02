import { useEffect, useState } from "react";
import {
  Activity,
  Archive,
  Clock3,
  FileInput,
  FileOutput,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Shield,
  ShieldCheck,
  User,
  Users,
} from "lucide-react";
import { Dashboard } from "./components/Dashboard";
import { IncomingMail } from "./components/IncomingMail";
import { OutgoingMail } from "./components/OutgoingMail";
import { ArchiveView } from "./components/ArchiveView";
import { UserManagement } from "./components/UserManagement";
import { ActivityLogs } from "./components/ActivityLogs";
import { Login } from "./components/Login";
import { type AuthUser } from "./types/auth";
import { API_BASE } from "./config";

type TabKey = "dashboard" | "incoming" | "outgoing" | "archive" | "logs" | "users";

const pageTitles: Record<TabKey, string> = {
  dashboard: "Dashboard Arsip",
  incoming: "Surat Masuk",
  outgoing: "Surat Keluar",
  archive: "Pusat Arsip Dokumen",
  logs: "Catatan Aktivitas Sistem",
  users: "Manajemen Akun Pengguna",
};

export default function App() {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => {
    try {
      const saved = localStorage.getItem("arsip_auth_user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [activeTab, setActiveTab] = useState<TabKey>("dashboard");
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (activeTab === "users" && currentUser?.role !== "admin") {
      setActiveTab("dashboard");
    }
  }, [activeTab, currentUser?.role]);

  // If user is not authenticated, render Login view (KF-A01, KF-P01)
  if (!currentUser) {
    return (
      <Login
        onLoginSuccess={(user) => {
          setCurrentUser(user);
          localStorage.setItem("arsip_auth_user", JSON.stringify(user));
        }}
      />
    );
  }

  const isAdmin = currentUser.role === "admin";

  const navigation: { value: TabKey; label: string; icon: typeof LayoutDashboard }[] = [
    { value: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { value: "incoming", label: "Surat Masuk", icon: FileInput },
    { value: "outgoing", label: "Surat Keluar", icon: FileOutput },
    { value: "archive", label: "Arsip Semua", icon: Archive },
    { value: "logs", label: "Log Aktivitas", icon: Activity },
    ...(isAdmin ? [{ value: "users" as TabKey, label: "Kelola Pengguna", icon: Users }] : []),
  ];

  const handleLogout = async () => {
    const confirmed = window.confirm("Apakah Anda yakin ingin keluar (logout) dari sistem?");
    if (!confirmed) return;

    try {
      await fetch(`${API_BASE}/logout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: currentUser.username,
          role: currentUser.role,
        }),
      });
    } catch (err) {
      console.warn("Logout error:", err);
    }

    localStorage.removeItem("arsip_auth_user");
    setCurrentUser(null);
    setActiveTab("dashboard");
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 md:flex">
      {/* ================= DESKTOP SIDEBAR (>= md) ================= */}
      <aside className="hidden md:fixed md:inset-y-0 md:left-0 md:flex md:w-[268px] md:flex-col bg-[#0b1018] text-slate-200 z-30">
        {/* App Branding */}
        <div className="flex min-h-[82px] items-center gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
            <FolderOpen size={22} />
          </div>
          <div>
            <p className="text-sm font-bold tracking-wide text-white">Klasifikasi Dokumen</p>
            <p className="mt-0.5 text-[10px] uppercase tracking-[0.22em] text-slate-400">Pengarsipan Digital</p>
          </div>
        </div>

        {/* User Card Badge */}
        <div className="mx-3 mt-3.5 rounded-xl border border-white/10 bg-white/5 p-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                isAdmin ? "bg-amber-500/20 text-amber-400" : "bg-emerald-500/20 text-emerald-400"
              }`}
            >
              {isAdmin ? <ShieldCheck size={18} /> : <User size={18} />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white">
                {currentUser.nama_lengkap || currentUser.username}
              </p>
              <div className="mt-0.5 flex items-center gap-1.5">
                <span
                  className={`inline-block h-1.5 w-1.5 rounded-full ${
                    isAdmin ? "bg-amber-400" : "bg-emerald-400"
                  }`}
                />
                <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  {isAdmin ? "Administrator" : "Pengguna Internal"}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 overflow-y-auto p-3 pt-3">
          {navigation.map(({ value, label, icon: Icon }) => {
            const active = activeTab === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => setActiveTab(value)}
                className={`flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-left text-sm transition-all ${
                  active
                    ? "bg-blue-600 text-white font-semibold shadow-sm"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div className="border-t border-white/10 p-4 space-y-3">
          <button
            onClick={handleLogout}
            type="button"
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-300 transition hover:bg-red-500/20 active:scale-95"
          >
            <LogOut size={15} />
            <span>Keluar Akun ({currentUser.username})</span>
          </button>

          <div className="flex items-center gap-2.5 px-1">
            <Shield size={20} className="text-blue-400 shrink-0" />
            <div className="min-w-0">
              <p className="truncate text-[10px] font-bold text-slate-300">INFOLAHTADAM IV/DIPONEGORO</p>
              <p className="text-[9px] text-slate-500">Sistem Pengarsipan & Klasifikasi</p>
            </div>
          </div>
        </div>
      </aside>

      {/* ================= MOBILE TOP HEADER (< md) ================= */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-md md:hidden">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
            <FolderOpen size={17} />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-xs font-bold text-slate-900 leading-tight">
              {pageTitles[activeTab]}
            </h1>
            <p className="truncate text-[10px] text-slate-500">
              {currentUser.nama_lengkap || currentUser.username} ({isAdmin ? "Admin" : "Pengguna"})
            </p>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="flex shrink-0 items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 active:bg-red-100"
          type="button"
          title="Keluar dari sistem"
        >
          <LogOut size={14} /> <span>Keluar</span>
        </button>
      </header>

      {/* ================= MAIN CONTENT ================= */}
      <main className="min-w-0 flex-1 pb-24 md:ml-[268px] md:pb-8">
        {/* Desktop Top Header (>= md) */}
        <header className="sticky top-0 z-20 hidden min-h-[66px] items-center justify-between border-b border-slate-200 bg-white/95 px-8 py-3 backdrop-blur-md md:flex">
          <div>
            <p className="text-[9px] uppercase tracking-[0.24em] text-slate-500">
              Sistem Klasifikasi Dokumen — Pengarsipan
            </p>
            <h1 className="mt-0.5 text-lg font-semibold tracking-tight">{pageTitles[activeTab]}</h1>
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-600 sm:text-sm">
            <div className="flex items-center gap-2 text-slate-500">
              <Clock3 size={15} />
              <span>{now.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })}</span>
              <span className="font-mono">{now.toLocaleTimeString("id-ID", { hour12: false })}</span>
            </div>

            <div className="h-4 w-px bg-slate-200" />

            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                  isAdmin
                    ? "bg-amber-50 text-amber-800 border border-amber-200"
                    : "bg-emerald-50 text-emerald-800 border border-emerald-200"
                }`}
              >
                {isAdmin ? <ShieldCheck size={13} /> : <User size={13} />}
                {isAdmin ? "Admin" : "Pengguna Internal"}: {currentUser.username}
              </span>

              <button
                onClick={handleLogout}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-red-50 hover:text-red-700 hover:border-red-200"
                type="button"
                title="Keluar"
              >
                <LogOut size={14} /> <span>Keluar</span>
              </button>
            </div>
          </div>
        </header>

        {/* View Containers */}
        <div className="mx-auto w-full max-w-[1600px] p-3 sm:p-6 lg:p-8">
          {activeTab === "dashboard" && <Dashboard />}
          {activeTab === "incoming" && <IncomingMail currentUser={currentUser} />}
          {activeTab === "outgoing" && <OutgoingMail currentUser={currentUser} />}
          {activeTab === "archive" && <ArchiveView currentUser={currentUser} />}
          {activeTab === "logs" && <ActivityLogs currentUser={currentUser} />}
          {activeTab === "users" && isAdmin && <UserManagement currentUser={currentUser} />}
        </div>
      </main>

      {/* ================= MOBILE BOTTOM NAVIGATION BAR (< md) ================= */}
      <nav className="fixed bottom-0 inset-x-0 z-40 flex items-center justify-around border-t border-slate-200 bg-white/95 px-1 py-1.5 backdrop-blur-lg shadow-[0_-2px_10px_rgba(0,0,0,0.05)] overflow-x-auto md:hidden">
        {navigation.map(({ value, label, icon: Icon }) => {
          const active = activeTab === value;
          return (
            <button
              key={value}
              type="button"
              onClick={() => setActiveTab(value)}
              className={`flex flex-1 min-w-[56px] flex-col items-center justify-center gap-1 py-1 transition-all ${
                active ? "text-blue-700 font-bold scale-105" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-xl transition ${
                  active ? "bg-blue-50 text-blue-700" : "text-slate-500"
                }`}
              >
                <Icon size={18} strokeWidth={active ? 2.3 : 1.8} />
              </div>
              <span className="text-[9px] tracking-tight whitespace-nowrap">{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}