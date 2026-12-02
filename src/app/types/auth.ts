export type UserRole = "admin" | "pengguna";

export interface AuthUser {
  id: number;
  username: string;
  nama_lengkap: string;
  role: UserRole;
  status: string;
}

export interface ActivityLogItem {
  id: number;
  username: string;
  role: string;
  aktivitas: string;
  detail: string;
  ip_address: string;
  created_at: string;
}
