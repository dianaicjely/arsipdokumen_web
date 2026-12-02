r"""
Modul Ekstraksi Dokumen & Metadata:
- Ekstraksi teks dari file PDF (teks asli dan scan OCR), DOCX, dan Gambar Foto.
- Deteksi metadata Nomor Surat, Judul/Perihal, dan Tanggal Dokumen dari format surat dinas/TNI.

Alur kerja:
  1. extract_text()         → Baca teks mentah dari file (PDF/DOCX/Gambar)
  2. extract_nomor_surat()  → Ambil nilai di baris "Nomor: ..." dari teks OCR
  3. extract_judul_surat()  → Ambil nilai di baris "Hal: ..." dari teks OCR
  4. extract_tanggal_surat()→ Cari format tanggal di teks (kanan atas sejajar nomor)
"""

import os
import re
from pdfminer.high_level import extract_text as pdf_extract
import docx

try:
    from utils.ocr_engine import run_image_ocr, run_pdf_scanned_ocr
except Exception:
    try:
        from ocr_engine import run_image_ocr, run_pdf_scanned_ocr
    except Exception as e:
        print(f"[EXTRACTOR] Warning: ocr_engine gagal dimuat ({e})")
        def run_image_ocr(image_path: str) -> str:
            return ""
        def run_pdf_scanned_ocr(pdf_path: str) -> str:
            return ""


# ==============================================================================
# FUNGSI UTAMA: Ekstraksi Teks dari File
# ==============================================================================

def extract_text(path: str) -> str:
    """
    Ekstraksi teks lengkap dari berbagai format dokumen:
    1. DOCX  : Ekstraksi teks paragraf dan tabel via python-docx.
    2. PDF   : Ekstraksi teks digital via pdfminer; fallback OCR jika hasil tipis.
    3. Gambar: Ekstraksi teks via Windows Native OCR (ocr_helper.ps1).
    """
    if not os.path.exists(path):
        return ""

    ext = os.path.splitext(path)[1].lower()

    try:
        # --- 1. DOKUMEN WORD (.DOCX) ---
        if ext in [".docx", ".doc"]:
            doc = docx.Document(path)
            paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
            table_texts = []
            for table in doc.tables:
                for row in table.rows:
                    row_text = " | ".join(
                        cell.text.strip() for cell in row.cells if cell.text.strip()
                    )
                    if row_text:
                        table_texts.append(row_text)
            combined = "\n".join(paragraphs + table_texts)
            return combined.strip() if combined.strip() else "Dokumen Word kosong"

        # --- 2. DOKUMEN PDF (.PDF) ---
        elif ext == ".pdf":
            digital_text = ""
            try:
                digital_text = pdf_extract(path) or ""
            except Exception:
                digital_text = ""

            # Jika layer teks PDF mengandung cukup karakter, gunakan langsung
            if len(re.sub(r"\s+", "", digital_text)) >= 30:
                return digital_text.strip()

            # PDF merupakan hasil scan/foto → jalankan OCR halaman per halaman
            ocr_text = run_pdf_scanned_ocr(path)
            if ocr_text and len(ocr_text.strip()) >= 15:
                return ocr_text.strip()

            return digital_text.strip() if digital_text.strip() else "Dokumen PDF hasil pindaian"

        # --- 3. GAMBAR / FOTO (.JPG, .PNG, .JPEG, dll) ---
        elif ext in [".jpg", ".jpeg", ".png", ".webp", ".bmp"]:
            ocr_text = run_image_ocr(path)
            if ocr_text and len(ocr_text.strip()) >= 10:
                return ocr_text.strip()

            base_name = os.path.splitext(os.path.basename(path))[0]
            clean_name = re.sub(r"[\d_-]+", " ", base_name).strip()
            return f"Dokumen foto arsip: {clean_name}" if clean_name else "Dokumen foto arsip"

        # --- 4. TEKS BIASA ---
        else:
            with open(path, "r", encoding="utf-8", errors="ignore") as f:
                return f.read().strip()

    except Exception as e:
        return f"Gagal membaca isi dokumen: {str(e)}"


# ==============================================================================
# HELPER: Normalisasi Teks OCR
# ==============================================================================

def _normalize_ocr(text: str) -> str:
    """
    Pra-pemrosesan teks OCR sebelum dianalisis regex:
    - Ganti karakter salah baca yang umum (| → I, — → -)
    - Normalisasi newline Windows (CRLF → LF)
    - Perbaiki spasi ganda
    """
    text = text.replace("|", "I")
    text = text.replace("\u2014", "-").replace("\u2013", "-")  # em-dash, en-dash
    text = re.sub(r"\r\n", "\n", text)
    text = re.sub(r"\r", "\n", text)
    return text


def _first_nonblank_after(lines: list, start_idx: int, max_look: int = 3) -> str:
    """Ambil baris tidak kosong pertama setelah indeks start_idx."""
    for i in range(start_idx + 1, min(start_idx + 1 + max_look, len(lines))):
        s = lines[i].strip()
        if s:
            return s
    return ""


# ==============================================================================
# EKSTRAKSI NOMOR SURAT
# ==============================================================================

def extract_nomor_surat(text: str) -> str | None:
    """
    Ambil nomor surat dari teks OCR.

    Struktur surat dinas TNI (letak di kiri bawah kop):
      Nomor  : B/123/XI/2026/Infolahta
      Nomor  : ST/284/X/2026
      No.    : Sprin/45/VI/2026
      NOMOR  : SE/01/2026
      Nomor  : Bratel/12/XI/2026

    Strategi (berurutan):
      1) Baris yang dimulai label "Nomor / No." → nilai di kanan titik dua
      2) Jika nilai di baris yang sama kosong → ambil baris selanjutnya
      3) Fallback: pola kode TNI lepas (B/xxx, ST/xxx, Sprin/xxx, dst.)
    """
    if not text:
        return None

    text = _normalize_ocr(text)
    lines = text.splitlines()

    # --- Pola label "Nomor" di awal baris (fleksibel spasi & karakter OCR) ---
    # Contoh: "Nomor  : B/123/XI/2026"  atau  "No. : ST/284/X/2026"
    LABEL = re.compile(
        r"^[\s\u00a0]*"              # spasi/indent di awal
        r"(?:Nomor|No\.?|NOMOR|NOM0R|N o m o r)"   # label (NOM0R = OCR salah baca)
        r"[\s\u00a0]*[:\.\-]?[\s\u00a0]*"           # pemisah (titik dua, titik, strip, spasi)
        r"(.*)$",                    # sisa baris → nilai nomor
        re.IGNORECASE
    )

    for i, line in enumerate(lines):
        m = LABEL.match(line)
        if m:
            val = m.group(1).strip()

            # Jika nilai kosong di baris yang sama, ambil baris berikutnya
            if not val:
                val = _first_nonblank_after(lines, i)

            val = _clean_nomor_val(val)
            if val and len(val) >= 3:
                return val

    # --- Fallback: Cari pola kode nomor surat TNI di mana saja ---
    # Contoh: B/123/XI/2026, ST/284/X/2026, Sprin/45/VI/2026, SE/01/2026, Bratel/12/2026
    KODE = re.compile(
        r"\b((?:B|ST|STR|Sprin|Sprint|SE|Bratel|R|SP)"
        r"\s*/\s*\d[\w\s/\-]*"
        r"(?:/\s*(?:I{1,3}|IV|V|VI{0,3}|IX|X|XI{0,2}|[A-Z]{2,})"  # bulan romawi/singkatan
        r"\s*/\s*\d{4})"                                              # tahun
        r"(?:/\s*[\w\-]+)?)",                                          # suffix unit (opsional)
        re.IGNORECASE
    )
    m = KODE.search(text)
    if m:
        return _clean_nomor_val(m.group(1))

    return None


def _clean_nomor_val(val: str) -> str:
    """
    Bersihkan nilai nomor surat:
    - Potong di newline pertama
    - Potong sebelum kata metadata lain (Lampiran, Perihal, Hal, Tanggal, dsb.)
    - Rapikan spasi di sekitar '/'
    - Buang trailing tanda baca
    """
    if not val:
        return ""
    # Potong di baris pertama
    val = val.split("\n")[0].strip()
    # Potong sebelum kata-kata metadata yang ikut tertangkap di baris yang sama
    val = re.split(
        r"(?<!\w)"
        r"(?:Lampiran|Perihal|Hal|Tanggal|Tgl|Kepada|Yth|Dari|Sifat|Klasifikasi|Tentang)"
        r"(?!\w)",
        val, flags=re.IGNORECASE
    )[0].strip()
    # Rapikan spasi di sekitar '/'
    val = re.sub(r"\s*/\s*", "/", val)
    # Buang trailing tanda baca
    val = val.rstrip(".,;:- ")
    return val.strip()


# ==============================================================================
# EKSTRAKSI PERIHAL / JUDUL SURAT
# ==============================================================================

def extract_judul_surat(text: str) -> str | None:
    """
    Ambil perihal/judul surat dari teks OCR.

    Struktur surat dinas TNI (letak di bawah nomor surat):
      Hal     : Kesiapan Satuan dalam menghadapi latihan
      Perihal : Undangan Rapat Koordinasi
      H a l   : Rencana Latihan Tahun 2026    ← OCR spasi di antara huruf

    Strategi (berurutan):
      1) Baris berlabel "Hal / Perihal" → nilai di kanan titik dua (sumber paling akurat)
      2) Jika nilai kosong → ambil baris selanjutnya
      3) Kata "TENTANG" diikuti judul (ada di beberapa format surat edaran)
      4) Fallback baris bermakna pertama yang bukan kop surat
    """
    if not text:
        return None

    text = _normalize_ocr(text)
    lines = text.splitlines()

    # --- Pola label "Hal" / "Perihal" di awal baris ---
    # Menangani: "Hal :", "Perihal :", "H a l :", "P e r i h a l :"
    LABEL = re.compile(
        r"^[\s\u00a0]*"
        r"(?:Perihal|Hal|P\s*e\s*r\s*i\s*h\s*a\s*l|H\s*a\s*l)"
        r"[\s\u00a0]*[:\.\-]?[\s\u00a0]*"
        r"(.*)$",
        re.IGNORECASE
    )

    for i, line in enumerate(lines):
        m = LABEL.match(line)
        if m:
            val = m.group(1).strip()

            # Nilai kosong → ambil baris selanjutnya
            if not val or len(val) < 3:
                val = _first_nonblank_after(lines, i)

            val = _clean_judul_val(val)
            if val and len(val) >= 4:
                return val[:120]

    # --- Fallback: kata "TENTANG" (sering di Surat Edaran / SE) ---
    m = re.search(
        r"(?:TENTANG|Tentang)\s*[:\.]?\s*([^\n\r]{4,120})",
        text, re.IGNORECASE
    )
    if m:
        val = _clean_judul_val(m.group(1))
        if val and len(val) >= 4:
            return val[:120]

    # --- Fallback terakhir: baris bermakna pertama yang bukan kop surat ---
    SKIP = re.compile(
        r"^(?:TENTARA|MARKAS|KOMANDO|KESATUAN|BATALYON|KOMPI|DETASEMEN|KORPS|"
        r"KEMENTERIAN|DINAS|BADAN|SEKRETARIAT|DIREKTORAT|PUSAT|"
        r"NOMOR|NO\.|LAMPIRAN|TANGGAL|KEPADA|YTH|DARI|SIFAT|KLASIFIKASI|"
        r"PANGDAM|KASAD|KASAL|KASAU|PANGLIMA|KOMANDAN|JENDERAL|LETJEN|MAYJEN|"
        r"BRIGADIR|KOLONEL|LETNAN|KAPTEN|SERSAN|"
        r"RAHASIA|TERBATAS|BIASA|SEGERA|KILAT|"
        r"JL\.|JALAN|TELP|FAX|EMAIL|WWW|HTTP)",
        re.IGNORECASE
    )
    for line in lines:
        s = line.strip()
        if len(s) > 8 and not SKIP.match(s) and not re.match(r"^[\d\s\-/.,]+$", s):
            return s[:120]

    return None


def _clean_judul_val(val: str) -> str:
    """
    Bersihkan nilai perihal/judul dari artefak OCR:
    - Potong di newline pertama
    - Buang prefix 'tentang/hal/perihal' yang ikut tertangkap
    - Buang trailing tanda baca
    """
    if not val:
        return ""
    val = val.split("\n")[0].strip()
    val = re.sub(r"^(?:tentang|hal|perihal)\s*[:\.]?\s*", "", val, flags=re.IGNORECASE).strip()
    val = val.rstrip(".,;:- ")
    return val.strip()


# ==============================================================================
# EKSTRAKSI TANGGAL SURAT
# ==============================================================================

def extract_tanggal_surat(text: str) -> str | None:
    """
    Ambil tanggal surat dari teks OCR.

    Di surat dinas TNI, tanggal biasanya ada di KANAN ATAS sejajar nomor surat:
      Semarang, 10 November 2026
      Jakarta, 5 Mei 2026
      14 Oktober 2026

    Strategi (berurutan):
      1) Label eksplisit "Tanggal: DD Bulan YYYY"
      2) Format "Kota, DD Bulan YYYY"  ← paling umum di surat dinas
      3) Format "DD Bulan YYYY" di mana saja dalam teks
      4) Format angka "DD-MM-YYYY" atau "DD/MM/YYYY"
    """
    if not text:
        return None

    text = _normalize_ocr(text)

    BULAN = (
        r"(?:Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|"
        r"September|Oktober|November|Desember|"
        r"Jan|Feb|Mar|Apr|Jun|Jul|Agt|Agu|Sep|Okt|Nov|Des)"
    )

    # 1) Label eksplisit: "Tanggal : 14 Oktober 2026"
    m = re.search(
        rf"(?:Tanggal|Tgl)\s*[:\.]?\s*(\d{{1,2}}\s+{BULAN}\s+\d{{4}})",
        text, re.IGNORECASE
    )
    if m:
        return m.group(1).strip()

    # 2) Format "Kota, DD Bulan YYYY" – paling umum di surat dinas TNI
    # Kota bisa 1 kata, tanda koma wajib ada
    m = re.search(
        rf"[A-Za-z]{{2,}},\s*(\d{{1,2}}\s+{BULAN}\s+\d{{4}})",
        text, re.IGNORECASE
    )
    if m:
        return m.group(1).strip()

    # 3) Format "DD Bulan YYYY" bebas di mana saja
    m = re.search(
        rf"\b(\d{{1,2}}\s+{BULAN}\s+\d{{4}})\b",
        text, re.IGNORECASE
    )
    if m:
        return m.group(1).strip()

    # 4) Format angka "DD-MM-YYYY" atau "DD/MM/YYYY"
    m = re.search(r"\b(\d{1,2}[-/]\d{1,2}[-/]\d{4})\b", text)
    if m:
        return m.group(1).strip()

    return None


# ==============================================================================
# UTILITAS: Sanitasi Nama File
# ==============================================================================

def sanitize_filename(name: str, ext: str = ".pdf") -> str:
    r"""
    Membersihkan nama berkas agar aman disimpan di sistem berkas.
    Karakter  / \ : * ? " < > |  diganti dengan tanda '-'.
    """
    clean = re.sub(r'[/\\:*?"<>|]', "-", name)
    clean = re.sub(r"\s+", " ", clean).strip(" -.")
    if not clean:
        clean = "Dokumen-Arsip"
    if not ext.startswith("."):
        ext = "." + ext
    if not clean.lower().endswith(ext.lower()):
        clean += ext
    return clean
