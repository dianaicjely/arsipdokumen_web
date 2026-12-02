import json
import urllib.request
import urllib.error

BASE_URL = "http://127.0.0.1:5000"

def request(path, method="GET", data=None):
    url = f"{BASE_URL}{path}"
    headers = {"Content-Type": "application/json"} if data else {}
    req = urllib.request.Request(
        url,
        data=json.dumps(data).encode("utf-8") if data else None,
        headers=headers,
        method=method
    )
    try:
        with urllib.request.urlopen(req) as resp:
            body = resp.read().decode("utf-8")
            return resp.status, json.loads(body) if body else {}
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8")
        try:
            return e.code, json.loads(body)
        except:
            return e.code, {"raw": body}
    except Exception as e:
        return 0, {"error": str(e)}

def test():
    print("=== Testing RBAC & Backend Functionality ===")
    
    # 1. Login Admin
    status, res = request("/login", "POST", {"username": "admin", "password": "wrongpassword"})
    assert status == 401, f"Expected 401 for wrong admin password, got {status}: {res}"
    print("[PASS] Login Admin with wrong password blocked (401)")

    status, res = request("/login", "POST", {"username": "admin", "password": "admin123"})
    assert status == 200 and res.get("role") == "admin", f"Admin login failed: {status} {res}"
    print(f"[PASS] Login Admin successful (role: {res.get('role')}, nama: {res.get('nama_lengkap')})")

    # 2. Login User
    status, res = request("/login", "POST", {"username": "user", "password": "user123"})
    assert status == 200 and res.get("role") == "pengguna", f"User login failed: {status} {res}"
    print(f"[PASS] Login Pengguna successful (role: {res.get('role')}, nama: {res.get('nama_lengkap')})")

    # 3. Check /users (Admin vs User)
    status, res = request("/users?role=pengguna", "GET")
    assert status == 403, f"Expected 403 for user accessing /users, got {status}: {res}"
    print("[PASS] Pengguna blocked from viewing user accounts (403)")

    status, res = request("/users?role=admin", "GET")
    assert status == 200 and isinstance(res, list), f"Admin viewing users failed: {status} {res}"
    print(f"[PASS] Admin can view user accounts (200, count: {len(res)})")

    # 4. Check /logs (Both Admin and Pengguna)
    status, res = request("/logs", "GET")
    assert status == 200 and isinstance(res, list), f"Logs view failed: {status} {res}"
    print(f"[PASS] Activity logs accessible (count: {len(res)})")

    # 5. Metadata modification requires confirmation and Admin role
    status, res = request("/surat/1/metadata", "PUT", {
        "nama_file": "Test_Edit.docx",
        "kategori": "Sprint",
        "actor_role": "pengguna",
        "confirmed": True
    })
    assert status == 403, f"Expected 403 for user modifying metadata, got {status}: {res}"
    print("[PASS] Pengguna blocked from editing document metadata (403)")

    status, res = request("/surat/1/metadata", "PUT", {
        "nama_file": "Test_Edit.docx",
        "kategori": "Sprint",
        "actor_role": "admin",
        "confirmed": False
    })
    assert status == 400, f"Expected 400 without confirmation, got {status}: {res}"
    print("[PASS] Admin editing metadata without confirmation blocked (400)")

    # 6. Delete document requires confirmation and Admin role
    status, res = request("/surat/999", "DELETE", {
        "actor_role": "pengguna",
        "confirmed": True
    })
    assert status == 403, f"Expected 403 for user deleting document, got {status}: {res}"
    print("[PASS] Pengguna blocked from deleting document (403)")

    status, res = request("/surat/999", "DELETE", {
        "actor_role": "admin",
        "confirmed": False
    })
    assert status == 400, f"Expected 400 without confirmation, got {status}: {res}"
    print("[PASS] Admin deleting document without confirmation blocked (400)")

    print("\nALL RBAC BACKEND CHECKS PASSED SUCCESSFULLY!")

if __name__ == "__main__":
    test()
