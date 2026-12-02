from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
import joblib
import os
import time
from db import db
from utils.extractor import (
    extract_text,
    extract_nomor_surat,
    extract_judul_surat,
    extract_tanggal_surat,
    sanitize_filename
)
from train_model import preprocess_text

app = Flask(__name__)
CORS(app, resources={r"/*": {"origins": "*"}}, supports_credentials=True)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# ======================
# LOAD MODEL & VECTORIZER
# ======================
model_path = os.path.join(BASE_DIR, "model.pkl")
model, vectorizer = joblib.load(model_path)

UPLOAD_FOLDER = os.path.join(BASE_DIR, "temp")
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

def record_log(username: str, role: str, aktivitas: str, detail: str = ""):
    """Helper pencatatan aktivitas administrasi (Activity Logs)"""
    try:
        ip = request.remote_addr or "127.0.0.1"
        db.execute("""
            INSERT INTO activity_logs (username, role, aktivitas, detail, ip_address)
            VALUES (%s, %s, %s, %s, %s)
        """, (username, role, aktivitas, detail, ip))
    except Exception as e:
        print(f"[LOG ERROR] {e}")


# ==========================================================
# 1. AUTENTIKASI: LOGIN & LOGOUT (KF-A01 & KF-P01)
# ==========================================================
@app.route("/login", methods=["POST"])
def login():
    try:
        data = request.json or {}
        username = (data.get("username") or "").strip().lower()
        password = (data.get("password") or "").strip()

        if not username or not password:
            return jsonify({"error": "Username dan password wajib diisi."}), 400

        user_row = db.fetchone("""
            SELECT id, username, password, nama_lengkap, role, status
            FROM users
            WHERE LOWER(username) = %s
        """, (username,))

        if not user_row:
            record_log(username, "guest", "Gagal Login", f"Percobaan login dengan username '{username}' tidak terdaftar.")
            return jsonify({"error": "Username atau password salah."}), 401

        uid, uname, upass, nama, role, status = user_row

        if status != "aktif":
            record_log(uname, role, "Login Ditolak", f"Akun '{uname}' berstatus nonaktif.")
            return jsonify({"error": "Akun Anda dinonaktifkan oleh administrator. Silakan hubungi admin."}), 403

        if upass != password:
            record_log(uname, role, "Gagal Login", f"Password salah untuk akun '{uname}'.")
            return jsonify({"error": "Username atau password salah."}), 401

        # Login berhasil
        record_log(uname, role, "Login Berhasil", f"Pengguna {nama} ({role}) berhasil masuk ke sistem.")
        return jsonify({
            "success": True,
            "user": {
                "id": uid,
                "username": uname,
                "nama_lengkap": nama,
                "role": role,
                "status": status
            }
        })

    except Exception as e:
        print("ERROR LOGIN:", e)
        return jsonify({"error": str(e)}), 500


@app.route("/logout", methods=["POST"])
def logout():
    try:
        data = request.json or {}
        username = data.get("username", "pengguna")
        role = data.get("role", "pengguna")
        record_log(username, role, "Logout", f"Pengguna {username} keluar dari sistem.")
        return jsonify({"success": True, "message": "Logout berhasil."})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ==========================================================
# 2. DOKUMEN: GET, UPLOAD, VIEW, DOWNLOAD
# ==========================================================
@app.route("/surat", methods=["GET"])
def get_surat():
    try:
        rows = db.fetchall("""
            SELECT id, nama_file, kategori, arsip, status, jenis_surat, tanggal_upload
            FROM surat
            ORDER BY id DESC
        """)

        data = []
        for r in rows:
            data.append({
                "id": r[0],
                "nama_file": r[1],
                "kategori": r[2],
                "arsip": r[3],
                "status": r[4],
                "jenis_surat": r[5],
                "tanggal_upload": str(r[6]) if r[6] else None
            })

        return jsonify(data)

    except Exception as e:
        print("ERROR GET:", e)
        return jsonify({"error": str(e)}), 500


@app.route("/upload-masuk", methods=["POST"])
def upload_masuk():
    try:
        uploader_role = (request.form.get("role") or request.form.get("uploader_role") or "pengguna").lower()
        uploader_name = request.form.get("username") or request.form.get("uploader_username") or "pengguna"

        # ATURAN MATRIKS: Admin TIDAK BOLEH mengunggah dokumen!
        if uploader_role == "admin":
            return jsonify({"error": "Sesuai kebijakan hak akses, Administrator tidak memiliki hak untuk mengunggah dokumen. Silakan login sebagai Pengguna Internal."}), 403

        if "file" not in request.files:
            return jsonify({"error": "Berkas dokumen tidak ditemukan."}), 400

        file = request.files["file"]
        ext = os.path.splitext(file.filename)[1] or ".pdf"

        temp_name = f"_temp_{int(time.time() * 1000)}_{file.filename}"
        temp_path = os.path.join(UPLOAD_FOLDER, temp_name)
        file.save(temp_path)

        # 1. Ekstraksi teks (didukung OCR untuk foto & PDF hasil scan)
        text = extract_text(temp_path)

        # 2. Ambil Nomor Surat dan Judul
        nomor_surat = request.form.get("nomor_surat", "").strip() or extract_nomor_surat(text) or ""
        judul = request.form.get("judul", "").strip() or extract_judul_surat(text) or ""

        # 3. Penamaan berkas otomatis (Nomor Surat prioritas, atau Judul Surat)
        if nomor_surat:
            final_filename = sanitize_filename(nomor_surat, ext)
        elif judul:
            final_filename = sanitize_filename(judul, ext)
        else:
            final_filename = sanitize_filename(os.path.splitext(file.filename)[0], ext)

        final_path = os.path.join(UPLOAD_FOLDER, final_filename)
        if os.path.exists(final_path):
            base_clean, ext_clean = os.path.splitext(final_filename)
            final_filename = f"{base_clean}_{int(time.time())}{ext_clean}"
            final_path = os.path.join(UPLOAD_FOLDER, final_filename)

        os.replace(temp_path, final_path)

        # 4. Klasifikasi Kategori menggunakan NLP, TF-IDF, Logistic Regression
        eval_text = preprocess_text(f"{final_filename} {text}")
        X = vectorizer.transform([eval_text])
        kategori = model.predict(X)[0]

        # 5. Simpan ke Database
        cur = db.execute("""
            INSERT INTO surat (nama_file, isi, kategori, arsip, status, jenis_surat)
            VALUES (%s, %s, %s, %s, %s, %s)
        """, (final_filename, text, kategori, kategori, "selesai", "masuk"))

        inserted_id = getattr(cur, "lastrowid", None)
        if not inserted_id:
            row_id = db.fetchone("SELECT id FROM surat WHERE nama_file = %s ORDER BY id DESC LIMIT 1", (final_filename,))
            if row_id:
                inserted_id = row_id[0]

        # Catat aktivitas
        record_log(
            uploader_name,
            uploader_role,
            "Unggah Surat Masuk",
            f"Dokumen '{final_filename}' diunggah dan diklasifikasikan sebagai '{kategori}'."
        )

        return jsonify({
            "id": inserted_id,
            "kategori": str(kategori),
            "nama_file": final_filename,
            "nomor_surat": nomor_surat,
            "judul": judul
        })

    except Exception as e:
        print("ERROR UPLOAD MASUK:", e)
        return jsonify({"error": str(e)}), 500


@app.route("/upload-keluar", methods=["POST"])
def upload_keluar():
    try:
        uploader_role = (request.form.get("role") or request.form.get("uploader_role") or "pengguna").lower()
        uploader_name = request.form.get("username") or request.form.get("uploader_username") or "pengguna"

        # ATURAN MATRIKS: Admin TIDAK BOLEH mengunggah dokumen!
        if uploader_role == "admin":
            return jsonify({"error": "Sesuai kebijakan hak akses, Administrator tidak memiliki hak untuk mengunggah dokumen. Silakan login sebagai Pengguna Internal."}), 403

        if "file" not in request.files:
            return jsonify({"error": "Berkas dokumen tidak ditemukan."}), 400

        file = request.files["file"]
        ext = os.path.splitext(file.filename)[1] or ".pdf"

        temp_name = f"_temp_{int(time.time() * 1000)}_{file.filename}"
        temp_path = os.path.join(UPLOAD_FOLDER, temp_name)
        file.save(temp_path)

        text = extract_text(temp_path)

        nomor_surat = request.form.get("nomor_surat", "").strip() or extract_nomor_surat(text) or ""
        judul = request.form.get("judul", "").strip() or extract_judul_surat(text) or ""

        if nomor_surat:
            final_filename = sanitize_filename(nomor_surat, ext)
        elif judul:
            final_filename = sanitize_filename(judul, ext)
        else:
            final_filename = sanitize_filename(os.path.splitext(file.filename)[0], ext)

        final_path = os.path.join(UPLOAD_FOLDER, final_filename)
        if os.path.exists(final_path):
            base_clean, ext_clean = os.path.splitext(final_filename)
            final_filename = f"{base_clean}_{int(time.time())}{ext_clean}"
            final_path = os.path.join(UPLOAD_FOLDER, final_filename)

        os.replace(temp_path, final_path)

        eval_text = preprocess_text(f"{final_filename} {text}")
        X = vectorizer.transform([eval_text])
        kategori = model.predict(X)[0]

        cur = db.execute("""
            INSERT INTO surat (nama_file, isi, kategori, arsip, status, jenis_surat)
            VALUES (%s, %s, %s, %s, %s, %s)
        """, (final_filename, text, kategori, kategori, "selesai", "keluar"))

        inserted_id = getattr(cur, "lastrowid", None)
        if not inserted_id:
            row_id = db.fetchone("SELECT id FROM surat WHERE nama_file = %s ORDER BY id DESC LIMIT 1", (final_filename,))
            if row_id:
                inserted_id = row_id[0]

        record_log(
            uploader_name,
            uploader_role,
            "Unggah Surat Keluar",
            f"Dokumen '{final_filename}' diunggah dan diklasifikasikan sebagai '{kategori}'."
        )

        return jsonify({
            "id": inserted_id,
            "kategori": str(kategori),
            "nama_file": final_filename,
            "nomor_surat": nomor_surat,
            "judul": judul
        })

    except Exception as e:
        print("ERROR UPLOAD KELUAR:", e)
        return jsonify({"error": str(e)}), 500


@app.route("/ocr-inspect", methods=["POST"])
def ocr_inspect():
    """
    Ekstraksi teks OCR cepat untuk gambar (PNG/JPG) atau PDF.
    Membaca otomatis Nomor Surat, Judul/Perihal, Tanggal Dokumen, dan memprediksi Kategori via Machine Learning.
    Memungkinkan penamaan dan pengisian metadata secara otomatis tanpa perlu input manual.
    """
    temp_path = None
    try:
        if "file" not in request.files:
            return jsonify({"error": "Berkas tidak ditemukan."}), 400

        file = request.files["file"]
        ext = os.path.splitext(file.filename)[1] or ".jpg"
        temp_name = f"_inspect_{int(time.time() * 1000)}_{file.filename}"
        temp_path = os.path.join(UPLOAD_FOLDER, temp_name)
        file.save(temp_path)

        # 1. Jalankan Ekstraksi Teks OCR
        ocr_text = extract_text(temp_path) or ""

        # 2. Ekstrak Metadata Dokumen dari Teks OCR
        nomor_surat = extract_nomor_surat(ocr_text) or ""
        judul = extract_judul_surat(ocr_text) or ""
        tanggal = extract_tanggal_surat(ocr_text) or ""

        # 3. Klasifikasi Otomatis Berbasis Teks OCR via NLP + Logistic Regression
        eval_text = preprocess_text(f"{nomor_surat} {judul} {ocr_text}")
        X = vectorizer.transform([eval_text])
        kategori = model.predict(X)[0]

        conf = 0.0
        if hasattr(model, "predict_proba"):
            probs = model.predict_proba(X)[0]
            conf = round(float(max(probs)) * 100, 1)

        # Saran nama berkas otomatis sesuai aturan (Nomor Surat prioritas)
        if nomor_surat:
            suggested_filename = sanitize_filename(nomor_surat, ext)
        elif judul:
            suggested_filename = sanitize_filename(judul, ext)
        else:
            suggested_filename = file.filename

        return jsonify({
            "success": True,
            "ocr_text": ocr_text,
            "nomor_surat": nomor_surat,
            "judul": judul,
            "tanggal": tanggal,
            "kategori": str(kategori),
            "confidence": conf,
            "suggested_filename": suggested_filename
        })

    except Exception as e:
        print("ERROR OCR INSPECT:", e)
        return jsonify({"error": str(e)}), 500
    finally:
        if temp_path and os.path.exists(temp_path):
            try:
                os.remove(temp_path)
            except Exception:
                pass


@app.route("/view/<int:id>", methods=["GET"])
def view_file(id):
    """
    Menampilkan metadata lengkap dan teks hasil ekstraksi OCR dari berkas dokumen arsip.
    """
    try:
        row = db.fetchone("""
            SELECT nama_file, isi, kategori, jenis_surat, tanggal_upload
            FROM surat
            WHERE id=%s
        """, (id,))
        if not row:
            return jsonify({"error": "Dokumen tidak ditemukan."}), 404

        file_name, db_content, kategori, jenis_surat, tanggal_upload = row
        content = db_content if db_content and len(db_content.strip()) > 5 else None

        if not content:
            path = os.path.join(UPLOAD_FOLDER, file_name)
            if os.path.exists(path):
                content = extract_text(path)

        content_str = content if content else "Tidak ada teks yang dapat diekstrak dari dokumen ini."

        # Ekstrak metadata detail dari teks OCR dokumen
        nomor_surat = extract_nomor_surat(content_str) or "-"
        judul = extract_judul_surat(content_str) or os.path.splitext(file_name)[0]
        tanggal_surat = extract_tanggal_surat(content_str) or "-"

        ext = os.path.splitext(file_name)[1].lower()
        if ext in [".png", ".jpg", ".jpeg", ".webp", ".bmp"]:
            metode = "Optical Character Recognition (Windows Native OCR)"
        elif ext == ".pdf":
            metode = "Ekstraksi PDF Digital / OCR Scanned Pages"
        else:
            metode = "Ekstraksi Dokumen Microsoft Office (DOCX)"

        return jsonify({
            "id": id,
            "nama_file": file_name,
            "kategori": kategori,
            "content": content_str,
            "metadata": {
                "nomor_surat": nomor_surat,
                "judul": judul,
                "tanggal_surat": tanggal_surat,
                "kategori": kategori,
                "jenis_surat": "Surat Masuk" if jenis_surat == "masuk" else "Surat Keluar",
                "tanggal_upload": str(tanggal_upload) if tanggal_upload else "-",
                "metode_ekstraksi": metode,
                "tipe_berkas": ext.upper().replace(".", "") or "FILE"
            }
        })

    except Exception as e:
        print("ERROR VIEW:", e)
        return jsonify({"error": str(e)}), 500


@app.route("/download/<int:id>", methods=["GET"])
def download_file(id):
    try:
        row = db.fetchone("SELECT nama_file FROM surat WHERE id=%s", (id,))
        if not row:
            return jsonify({"error": "Dokumen tidak ditemukan."}), 404

        file_name = row[0]
        path = os.path.join(UPLOAD_FOLDER, file_name)

        if not os.path.exists(path):
            return jsonify({"error": "Berkas fisik dokumen tidak ada di server."}), 404

        # Log aktivitas pengunduhan
        req_user = request.args.get("username", "pengguna")
        req_role = request.args.get("role", "pengguna")
        record_log(req_user, req_role, "Unduh Dokumen", f"Mengunduh berkas arsip '{file_name}'.")

        return send_file(path, as_attachment=True)

    except Exception as e:
        print("ERROR DOWNLOAD:", e)
        return jsonify({"error": str(e)}), 500


# ==========================================================
# 3. KELOLA METADATA DOKUMEN: ADMIN DENGAN KONFIRMASI (KF-A04)
# ==========================================================
@app.route("/surat/<int:id>/metadata", methods=["PUT"])
def update_document_metadata(id):
    try:
        data = request.json or {}
        actor_role = data.get("actor_role", "")
        actor_name = data.get("actor_name", "admin")
        confirmed = data.get("confirmed", False)

        # Validasi hak akses Admin
        if actor_role != "admin":
            return jsonify({"error": "Akses ditolak. Hanya Administrator yang dapat mengubah metadata dokumen."}), 403

        # Validasi konfirmasi wajib
        if not confirmed:
            return jsonify({"error": "Konfirmasi perubahan metadata dokumen wajib dicentang."}), 400

        current_row = db.fetchone("SELECT nama_file, kategori FROM surat WHERE id=%s", (id,))
        if not current_row:
            return jsonify({"error": "Dokumen tidak ditemukan."}), 404

        old_filename, old_kategori = current_row

        new_filename = (data.get("nama_file") or "").strip()
        new_kategori = (data.get("kategori") or "").strip()

        if not new_filename or not new_kategori:
            return jsonify({"error": "Nama dokumen dan kategori wajib diisi."}), 400

        # Jika nama berkas berubah, ubah juga file fisik di server jika ada
        if new_filename != old_filename:
            old_path = os.path.join(UPLOAD_FOLDER, old_filename)
            new_path = os.path.join(UPLOAD_FOLDER, new_filename)
            if os.path.exists(old_path) and not os.path.exists(new_path):
                try:
                    os.rename(old_path, new_path)
                except Exception as e:
                    print(f"[RENAME WARNING] {e}")

        # Update metadata di database
        db.execute("""
            UPDATE surat
            SET nama_file = %s, kategori = %s, arsip = %s
            WHERE id = %s
        """, (new_filename, new_kategori, new_kategori, id))

        record_log(
            actor_name,
            actor_role,
            "Ubah Metadata Dokumen",
            f"Dokumen ID {id}: Nama '{old_filename}' -> '{new_filename}', Kategori '{old_kategori}' -> '{new_kategori}'."
        )

        return jsonify({
            "success": True,
            "message": "Metadata dokumen berhasil diperbarui.",
            "nama_file": new_filename,
            "kategori": new_kategori
        })

    except Exception as e:
        print("ERROR UPDATE METADATA:", e)
        return jsonify({"error": str(e)}), 500


# ==========================================================
# 4. HAPUS DOKUMEN ARSIP: ADMIN DENGAN KONFIRMASI (KF-A06)
# ==========================================================
@app.route("/surat/<int:id>", methods=["DELETE"])
def delete_document(id):
    try:
        data = request.json or {}
        actor_role = data.get("actor_role", "")
        actor_name = data.get("actor_name", "admin")
        confirmed = data.get("confirmed", False)

        # Validasi hak akses Admin
        if actor_role != "admin":
            return jsonify({"error": "Akses ditolak. Hanya Administrator yang berhak menghapus arsip dokumen."}), 403

        # Validasi konfirmasi wajib
        if not confirmed:
            return jsonify({"error": "Konfirmasi persetujuan penghapusan dokumen wajib dicentang."}), 400

        current_row = db.fetchone("SELECT nama_file FROM surat WHERE id=%s", (id,))
        if not current_row:
            return jsonify({"error": "Dokumen tidak ditemukan."}), 404

        file_name = current_row[0]

        # Hapus berkas fisik di folder temp jika ada
        file_path = os.path.join(UPLOAD_FOLDER, file_name)
        if os.path.exists(file_path):
            try:
                os.remove(file_path)
            except Exception as e:
                print(f"[DELETE FILE WARNING] {e}")

        # Hapus dari database
        db.execute("DELETE FROM surat WHERE id=%s", (id,))

        record_log(
            actor_name,
            actor_role,
            "Hapus Dokumen Arsip",
            f"Menghapus dokumen arsip ID {id} ('{file_name}') secara permanen."
        )

        return jsonify({"success": True, "message": f"Dokumen '{file_name}' berhasil dihapus."})

    except Exception as e:
        print("ERROR DELETE SURAT:", e)
        return jsonify({"error": str(e)}), 500


# ==========================================================
# 5. KELOLA AKUN PENGGUNA: ADMIN ONLY (KF-A05)
# ==========================================================
@app.route("/users", methods=["GET"])
def get_users():
    try:
        actor_role = request.args.get("role", "").lower()
        if actor_role and actor_role != "admin":
            return jsonify({"error": "Akses ditolak. Hanya Administrator yang dapat melihat daftar pengguna."}), 403

        rows = db.fetchall("""
            SELECT id, username, nama_lengkap, role, status, created_at
            FROM users
            ORDER BY id ASC
        """)
        users_list = []
        for r in rows:
            users_list.append({
                "id": r[0],
                "username": r[1],
                "nama_lengkap": r[2],
                "role": r[3],
                "status": r[4],
                "created_at": str(r[5]) if r[5] else None
            })
        return jsonify(users_list)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/users", methods=["POST"])
def create_user():
    try:
        data = request.json or {}
        actor_role = data.get("actor_role", "")
        actor_name = data.get("actor_name", "admin")

        if actor_role != "admin":
            return jsonify({"error": "Akses ditolak. Hanya Administrator yang dapat menambah akun."}), 403

        username = (data.get("username") or "").strip().lower()
        password = (data.get("password") or "").strip()
        nama_lengkap = (data.get("nama_lengkap") or "").strip()
        role = (data.get("role") or "pengguna").strip().lower()
        status = (data.get("status") or "aktif").strip().lower()

        if not username or not password or not nama_lengkap:
            return jsonify({"error": "Username, password, dan nama lengkap wajib diisi."}), 400

        if role not in ["admin", "pengguna"]:
            return jsonify({"error": "Role harus berupa 'admin' atau 'pengguna'."}), 400

        # Cek apakah username sudah ada
        exist = db.fetchone("SELECT id FROM users WHERE LOWER(username) = %s", (username,))
        if exist:
            return jsonify({"error": f"Username '{username}' sudah terdaftar. Silakan pilih username lain."}), 400

        cur = db.execute("""
            INSERT INTO users (username, password, nama_lengkap, role, status)
            VALUES (%s, %s, %s, %s, %s)
        """, (username, password, nama_lengkap, role, status))

        new_uid = getattr(cur, "lastrowid", None)
        if not new_uid:
            r = db.fetchone("SELECT id FROM users WHERE LOWER(username) = %s", (username,))
            if r:
                new_uid = r[0]

        record_log(
            actor_name,
            actor_role,
            "Tambah Akun Pengguna",
            f"Membuat akun baru: '{username}' ({nama_lengkap}) dengan role '{role}'."
        )

        return jsonify({
            "success": True,
            "message": f"Pengguna '{username}' berhasil ditambahkan.",
            "id": new_uid,
            "user": {
                "id": new_uid,
                "username": username,
                "nama_lengkap": nama_lengkap,
                "role": role,
                "status": status
            }
        }), 201

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/users/<int:id>", methods=["PUT"])
def update_user(id):
    try:
        data = request.json or {}
        actor_role = data.get("actor_role", "")
        actor_name = data.get("actor_name", "admin")

        if actor_role != "admin":
            return jsonify({"error": "Akses ditolak. Hanya Administrator yang dapat mengubah data akun."}), 403

        user_row = db.fetchone("SELECT id, username, role FROM users WHERE id=%s", (id,))
        if not user_row:
            return jsonify({"error": "Pengguna tidak ditemukan."}), 404

        target_username = user_row[1]
        nama_lengkap = (data.get("nama_lengkap") or "").strip()
        role = (data.get("role") or "pengguna").strip().lower()
        status = (data.get("status") or "aktif").strip().lower()
        password = (data.get("password") or "").strip()

        if not nama_lengkap:
            return jsonify({"error": "Nama lengkap tidak boleh kosong."}), 400

        if password:
            db.execute("""
                UPDATE users
                SET nama_lengkap = %s, role = %s, status = %s, password = %s
                WHERE id = %s
            """, (nama_lengkap, role, status, password, id))
        else:
            db.execute("""
                UPDATE users
                SET nama_lengkap = %s, role = %s, status = %s
                WHERE id = %s
            """, (nama_lengkap, role, status, id))

        record_log(
            actor_name,
            actor_role,
            "Ubah Data Pengguna",
            f"Memperbarui data akun '{target_username}' (Role: {role}, Status: {status})."
        )

        return jsonify({"success": True, "message": f"Akun '{target_username}' berhasil diperbarui."})

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/users/<int:id>", methods=["DELETE"])
def delete_user(id):
    try:
        data = request.json or {}
        actor_role = data.get("actor_role", "")
        actor_name = data.get("actor_name", "admin")

        if actor_role != "admin":
            return jsonify({"error": "Akses ditolak. Hanya Administrator yang dapat menghapus akun."}), 403

        user_row = db.fetchone("SELECT id, username FROM users WHERE id=%s", (id,))
        if not user_row:
            return jsonify({"error": "Pengguna tidak ditemukan."}), 404

        target_username = user_row[1]

        # Cegah menghapus akun sendiri
        if target_username.lower() == actor_name.lower():
            return jsonify({"error": "Anda tidak dapat menghapus akun Anda sendiri yang sedang aktif."}), 400

        db.execute("DELETE FROM users WHERE id=%s", (id,))

        record_log(
            actor_name,
            actor_role,
            "Hapus Akun Pengguna",
            f"Menghapus akun pengguna ID {id} ('{target_username}')."
        )

        return jsonify({"success": True, "message": f"Pengguna '{target_username}' berhasil dihapus."})

    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ==========================================================
# 6. CATATAN AKTIVITAS ADMINISTRASI: LOGS (KF-A08)
# ==========================================================
@app.route("/logs", methods=["GET"])
def get_logs():
    try:
        rows = db.fetchall("""
            SELECT id, username, role, aktivitas, detail, ip_address, created_at
            FROM activity_logs
            ORDER BY id DESC
            LIMIT 200
        """)
        logs = []
        for r in rows:
            logs.append({
                "id": r[0],
                "username": r[1],
                "role": r[2],
                "aktivitas": r[3],
                "detail": r[4],
                "ip_address": r[5],
                "created_at": str(r[6]) if r[6] else None
            })
        return jsonify(logs)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/logs", methods=["POST"])
def create_log():
    try:
        data = request.json or {}
        username = data.get("username", "pengguna")
        role = data.get("role", "pengguna")
        aktivitas = data.get("aktivitas", "Aktivitas Sistem")
        detail = data.get("detail", "")
        record_log(username, role, aktivitas, detail)
        return jsonify({"success": True})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5000)
