"""
Skrip uji coba fungsi ekstraksi metadata dari teks OCR surat dinas TNI.
Jalankan: python test_extractor.py
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from utils.extractor import extract_nomor_surat, extract_judul_surat, extract_tanggal_surat

# ======================================================
# Contoh teks OCR dari berbagai format surat TNI
# ======================================================

CONTOH_1 = """
MARKAS BESAR TENTARA NASIONAL INDONESIA
ANGKATAN DARAT
INFOLAHTA DAM IV/DIPONEGORO

Nomor   : B/284/X/2026/Infolahta
Lampiran: 1 (satu) lembar
Hal     : Kesiapan Satuan dalam menghadapi latihan

                                        Semarang, 10 Oktober 2026

Kepada
Yth. Komandan Batalyon 400/BR
di - tempat
"""

CONTOH_2 = """
KOMANDO DAERAH MILITER IV/DIPONEGORO
SURAT TELEGRAM
NOMOR : ST/284/X/2026

Perihal : Peningkatan Kewaspadaan

                        Jakarta, 5 November 2026
"""

CONTOH_3 = """
SURAT EDARAN
Nomor : SE/01/XI/2026

Hal: Peraturan Jam Kerja Dinas

                                Semarang, 1 November 2026
"""

CONTOH_4 = """
SURAT PERINTAH
No. Sprin/45/VI/2026

Perihal : Penugasan Personil

14 Juni 2026
"""

CONTOH_5 = """
SURAT BRATEL
Nomor: Bratel/12/XI/2026
Hal : Koordinasi Latihan Gabungan

Semarang, 20 November 2026
"""

# OCR dengan spasi antar huruf (kesalahan umum OCR)
CONTOH_6 = """
N o m o r   : B / 1 2 3 / X I / 2 0 2 6 / I N F O L A H T A
H a l       : K e s i a p a n   S a t u a n

Semarang, 10 November 2026
"""

# Nomor di baris berikutnya (nilai kosong setelah titik dua)
CONTOH_7 = """
Nomor:
B/456/XII/2026/Infolahta
Hal:
Undangan Rapat Koordinasi Tahunan

Jakarta, 15 Desember 2026
"""

TESTS = [
    ("Contoh 1 (B/ + Hal + Kota,Tgl)", CONTOH_1),
    ("Contoh 2 (ST/ + Perihal + Kota,Tgl)", CONTOH_2),
    ("Contoh 3 (SE/ + Hal + Kota,Tgl)", CONTOH_3),
    ("Contoh 4 (Sprin/ + No. + DD Bulan)", CONTOH_4),
    ("Contoh 5 (Bratel/ + Hal + Kota,Tgl)", CONTOH_5),
    ("Contoh 6 (Spasi OCR antar huruf)", CONTOH_6),
    ("Contoh 7 (Nilai nomor di baris berikutnya)", CONTOH_7),
]

print("=" * 65)
print("UJI COBA EKSTRAKSI METADATA SURAT DINAS")
print("=" * 65)

for label, text in TESTS:
    nomor = extract_nomor_surat(text)
    judul = extract_judul_surat(text)
    tanggal = extract_tanggal_surat(text)
    status_nomor = "[OK]" if nomor and nomor != "-" else "[XX]"
    status_judul = "[OK]" if judul and judul != "-" else "[XX]"
    status_tanggal = "[OK]" if tanggal and tanggal != "-" else "[XX]"
    print(f"\n[{label}]")
    print(f"  {status_nomor} Nomor  : {nomor or '(tidak terdeteksi)'}")
    print(f"  {status_judul} Hal    : {judul or '(tidak terdeteksi)'}")
    print(f"  {status_tanggal} Tanggal: {tanggal or '(tidak terdeteksi)'}")

print("\n" + "=" * 65)
print("Selesai. [OK]=berhasil, [XX]=tidak terdeteksi")
print("=" * 65)
