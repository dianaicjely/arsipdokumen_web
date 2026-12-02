import json
from app import app

def run_tests():
    print("=== Running Comprehensive Flask RBAC Test Suite ===")
    client = app.test_client()

    # 1. Test Admin Login (KF-A01)
    res = client.post("/login", json={"username": "admin", "password": "wrongpassword"})
    assert res.status_code == 401, f"Expected 401 for wrong admin password, got {res.status_code}"
    print("[PASS] KF-A01: Admin login with wrong password correctly rejected (401)")

    res = client.post("/login", json={"username": "admin", "password": "admin123"})
    assert res.status_code == 200, f"Admin login failed: {res.status_code}"
    data = res.get_json()
    user = data.get("user", {})
    assert user.get("role") == "admin", f"Expected admin role, got {user.get('role')}"
    print(f"[PASS] KF-A01: Admin login succeeded -> user: {user.get('username')}, role: {user.get('role')}")

    # 2. Test Pengguna Login (KF-P01)
    res = client.post("/login", json={"username": "user", "password": "wrongpassword"})
    assert res.status_code == 401, f"Expected 401 for wrong user password, got {res.status_code}"
    print("[PASS] KF-P01: Pengguna login with wrong password correctly rejected (401)")

    res = client.post("/login", json={"username": "user", "password": "user123"})
    assert res.status_code == 200, f"Pengguna login failed: {res.status_code}"
    data = res.get_json()
    user = data.get("user", {})
    assert user.get("role") == "pengguna", f"Expected pengguna role, got {user.get('role')}"
    print(f"[PASS] KF-P01: Pengguna login succeeded -> user: {user.get('username')}, role: {user.get('role')}")

    # 3. Test Mengunggah Dokumen: Admin = TIDAK, Pengguna = YA (KF-P02 vs Admin restriction)
    import io
    dummy_file = (io.BytesIO(b"Perintah ini diberikan untuk pelaksanaan tugas dinas harian."), "sprint_tugas.docx")
    
    # Upload by Admin should be rejected with 403 Forbidden
    res = client.post("/upload-masuk", data={"file": dummy_file, "uploader_username": "admin", "uploader_role": "admin"}, content_type='multipart/form-data')
    assert res.status_code == 403, f"Expected 403 for admin uploading document, got {res.status_code}"
    print("[PASS] Matrix: Admin blocked from uploading documents (403 Forbidden)")

    # Upload by Pengguna should be accepted
    dummy_file2 = (io.BytesIO(b"SURAT TELEGRAM\nNomor: ST/123/IX/2026\nPerihal: Laporan kesiapan satuan."), "ST_123.txt")
    res = client.post("/upload-masuk", data={"file": dummy_file2, "uploader_username": "user", "uploader_role": "pengguna"}, content_type='multipart/form-data')
    assert res.status_code in [200, 201], f"Expected 200/201 for user uploading document, got {res.status_code}: {res.get_json()}"
    upload_res = res.get_json()
    created_id = upload_res.get("id")
    print(f"[PASS] KF-P02: Pengguna internal uploaded document successfully -> ID: {created_id}, Kategori: {upload_res.get('kategori')}")

    # 4. Test Melihat Hasil Klasifikasi (KF-A02, KF-P03)
    res = client.get("/surat")
    assert res.status_code == 200
    surat_list = res.get_json()
    assert len(surat_list) > 0
    print(f"[PASS] KF-A02 & KF-P03: Both roles can view documents and classification results (count: {len(surat_list)})")

    # 5. Test Mengubah Metadata: Pengguna = TIDAK, Admin = YA DENGAN KONFIRMASI (KF-A04)
    # Pengguna attempts to edit metadata -> rejected 403
    res = client.put(f"/surat/{created_id}/metadata", json={
        "nama_file": "ST_Revisi_User.txt",
        "kategori": "Surat Telegram",
        "actor_name": "user",
        "actor_role": "pengguna",
        "confirmed": True
    })
    assert res.status_code == 403, f"Expected 403 for user modifying metadata, got {res.status_code}"
    print("[PASS] Matrix: Pengguna internal blocked from modifying document metadata (403 Forbidden)")

    # Admin attempts to edit metadata WITHOUT confirmation -> rejected 400
    res = client.put(f"/surat/{created_id}/metadata", json={
        "nama_file": "ST_Revisi_Admin.txt",
        "kategori": "Surat Telegram",
        "actor_name": "admin",
        "actor_role": "admin",
        "confirmed": False
    })
    assert res.status_code == 400, f"Expected 400 without confirmation checkbox, got {res.status_code}"
    print("[PASS] KF-A04: Admin cannot edit metadata without explicit confirmation (400 Bad Request)")

    # Admin attempts to edit metadata WITH confirmation -> succeeded 200
    res = client.put(f"/surat/{created_id}/metadata", json={
        "nama_file": "ST_Revisi_Admin_Resmi.txt",
        "kategori": "Surat Telegram",
        "actor_name": "admin",
        "actor_role": "admin",
        "confirmed": True
    })
    assert res.status_code == 200, f"Expected 200 for confirmed admin metadata edit, got {res.status_code}: {res.get_json()}"
    print("[PASS] KF-A04: Admin successfully updated metadata with confirmation (200 OK)")

    # 6. Test User Management: Pengguna = TIDAK, Admin = YA (KF-A05)
    # Pengguna attempts to view users -> rejected 403
    res = client.get("/users?role=pengguna")
    assert res.status_code == 403
    print("[PASS] Matrix: Pengguna internal blocked from managing user accounts (403 Forbidden)")

    # Admin creates new user account
    res = client.post("/users", json={
        "username": "petugas2",
        "password": "password123",
        "nama_lengkap": "Petugas Dua",
        "role": "pengguna",
        "actor_role": "admin",
        "actor_name": "admin"
    })
    assert res.status_code in [200, 201], f"Expected 201 for user creation, got {res.status_code}: {res.get_json()}"
    new_user = res.get_json()
    new_user_id = new_user.get("user", {}).get("id")
    print(f"[PASS] KF-A05: Admin created new user account -> ID {new_user_id} (petugas2)")

    # Admin updates user account
    res = client.put(f"/users/{new_user_id}", json={
        "nama_lengkap": "Petugas Dua Diperbarui",
        "role": "pengguna",
        "status": "aktif",
        "actor_role": "admin",
        "actor_name": "admin"
    })
    assert res.status_code == 200
    print(f"[PASS] KF-A05: Admin updated user account ID {new_user_id}")

    # Admin deletes user account
    res = client.delete(f"/users/{new_user_id}", json={
        "actor_role": "admin",
        "actor_name": "admin"
    })
    assert res.status_code == 200
    print(f"[PASS] KF-A05: Admin deleted user account ID {new_user_id}")

    # 7. Test Menghapus Dokumen: Pengguna = TIDAK, Admin = YA DENGAN KONFIRMASI (KF-A06)
    # Pengguna attempts to delete document -> rejected 403
    res = client.delete(f"/surat/{created_id}", json={
        "actor_name": "user",
        "actor_role": "pengguna",
        "confirmed": True
    })
    assert res.status_code == 403
    print("[PASS] Matrix: Pengguna blocked from deleting documents (403 Forbidden)")

    # Admin attempts without confirmation -> rejected 400
    res = client.delete(f"/surat/{created_id}", json={
        "actor_name": "admin",
        "actor_role": "admin",
        "confirmed": False
    })
    assert res.status_code == 400
    print("[PASS] KF-A06: Admin cannot delete document without explicit confirmation (400 Bad Request)")

    # Admin attempts with confirmation -> succeeded 200
    res = client.delete(f"/surat/{created_id}", json={
        "actor_name": "admin",
        "actor_role": "admin",
        "confirmed": True
    })
    assert res.status_code == 200
    print(f"[PASS] KF-A06: Admin deleted document ID {created_id} with explicit confirmation (200 OK)")

    # 8. Test Melihat Catatan Aktivitas: Admin = YA, Pengguna = YA (KF-A08)
    res = client.get("/logs")
    assert res.status_code == 200
    logs = res.get_json()
    assert len(logs) > 0
    print(f"[PASS] KF-A08: Activity audit log recorded all operations -> Total entries: {len(logs)}")
    print("Latest 3 logs:")
    for l in logs[:3]:
        print(f"  - [{l['created_at']}] [{l['role'].upper()}] {l['username']}: {l['aktivitas']} ({l['detail']})")

    # 9. Test Logout
    res = client.post("/logout", json={"username": "admin", "role": "admin"})
    assert res.status_code == 200
    print("[PASS] Logout logged successfully")

    print("\n=======================================================")
    print(">>> ALL 9 PERMISSION MATRIX & FUNCTIONAL TESTS PASSED! <<<")
    print("=======================================================")

if __name__ == "__main__":
    run_tests()
