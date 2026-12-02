import os
import subprocess
import re
import tempfile

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PS1_SCRIPT = os.path.join(BASE_DIR, "ocr_helper.ps1")

def run_image_ocr(image_path: str) -> str:
    """
    Menjalankan Optical Character Recognition (OCR) pada berkas gambar (JPG, PNG, JPEG, dll).
    Menggunakan Windows Native OCR Engine (Windows.Media.Ocr) yang bawaan OS Windows 10/11
    dengan dukungan fallback ke PyTesseract jika terpasang.
    """
    if not os.path.exists(image_path):
        return ""

    # 1. Coba PyTesseract jika terpasang
    try:
        import pytesseract
        from PIL import Image
        img = Image.open(image_path)
        text = pytesseract.image_to_string(img, lang="ind+eng")
        if text and len(text.strip()) > 5:
            return text.strip()
    except Exception:
        pass

    # 2. Gunakan Windows Native OCR Engine (Windows.Media.Ocr)
    if os.path.exists(PS1_SCRIPT):
        try:
            cmd = [
                "powershell",
                "-NoProfile",
                "-NonInteractive",
                "-ExecutionPolicy",
                "Bypass",
                "-File",
                PS1_SCRIPT,
                "-ImagePath",
                os.path.abspath(image_path),
            ]
            res = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=25,
            )
            if res.returncode == 0 and res.stdout.strip():
                return res.stdout.strip()
        except Exception as e:
            print(f"[OCR] Windows native OCR warning: {e}")

    return ""

def run_pdf_scanned_ocr(pdf_path: str) -> str:
    """
    Mengekstrak gambar halaman dari PDF hasil pindaian (scanned PDF tanpa text layer)
    dan menjalankan OCR pada setiap lembar gambar tersebut.
    """
    if not os.path.exists(pdf_path):
        return ""

    try:
        import PyPDF2
    except ImportError:
        try:
            import pypdf as PyPDF2
        except ImportError:
            print("[OCR] Modul PyPDF2 / pypdf belum terpasang. Ekstraksi OCR PDF dilewati.")
            return ""

    extracted_texts = []
    try:
        reader = PyPDF2.PdfReader(pdf_path)
        for page_idx, page in enumerate(reader.pages):
            page_extracted = False

            # 1. Coba ekstraksi langsung via page.images (PyPDF2 v3+ / pypdf)
            if hasattr(page, "images") and len(page.images) > 0:
                for img_obj in page.images:
                    try:
                        img_bytes = img_obj.data
                        with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as tmp:
                            tmp.write(img_bytes)
                            tmp_path = tmp.name
                        try:
                            page_text = run_image_ocr(tmp_path)
                            if page_text:
                                extracted_texts.append(f"--- Halaman {page_idx + 1} (OCR) ---\n{page_text}")
                                page_extracted = True
                        finally:
                            if os.path.exists(tmp_path):
                                try:
                                    os.remove(tmp_path)
                                except Exception:
                                    pass
                    except Exception as err:
                        print(f"[OCR] Gagal membaca page.images: {err}")

            # 2. Fallback via XObject jika page.images kosong
            if not page_extracted and "/Resources" in page and "/XObject" in page["/Resources"]:
                x_objects = page["/Resources"]["/XObject"].get_object()
                for obj_name in x_objects:
                    obj = x_objects[obj_name]
                    subtype = obj.get("/Subtype", "")

                    if subtype == "/Image":
                        img_bytes = obj.get_data()
                        with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as tmp:
                            tmp.write(img_bytes)
                            tmp_path = tmp.name

                        try:
                            page_text = run_image_ocr(tmp_path)
                            if page_text:
                                extracted_texts.append(f"--- Halaman {page_idx + 1} (OCR) ---\n{page_text}")
                        finally:
                            if os.path.exists(tmp_path):
                                try:
                                    os.remove(tmp_path)
                                except Exception:
                                    pass
    except Exception as e:
        print(f"[OCR] Gagal membaca gambar dari PDF: {e}")

    return "\n\n".join(extracted_texts).strip()
