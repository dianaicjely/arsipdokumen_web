import os
import re
import pandas as pd
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, accuracy_score
import joblib

# Nonaktifkan multithreading BLAS jika diperlukan untuk stabilitas sandbox
os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["MKL_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
dataset_path = os.path.join(BASE_DIR, "dataset.csv")
model_path = os.path.join(BASE_DIR, "model.pkl")

# Stopwords Bahasa Indonesia untuk dokumen formal
INDONESIAN_STOPWORDS = [
    "dan", "yang", "di", "ke", "dari", "pada", "untuk", "dengan", "adalah", "ini",
    "itu", "atau", "sebagai", "oleh", "dalam", "atas", "kepada", "karena", "tersebut",
    "kami", "kita", "para", "juga", "sudah", "akan", "telah", "bisa", "dapat", "bagi",
    "antara", "serta", "secara", "tentang", "maupun", "lalu", "namun", "agar", "supaya"
]

def preprocess_text(text: str) -> str:
    """
    Pra-pemrosesan Teks (NLP):
    1. Case Folding: Mengubah seluruh teks menjadi huruf kecil (lowercase).
    2. Cleaning: Menghilangkan tanda baca, karakter non-alfanumerik, dan spasi berlebih.
    3. Normalisasi istilah umum (misal: 'sprin' menjadi 'sprint', 'se' menjadi 'surat edaran').
    """
    if not isinstance(text, str):
        return ""
    
    text = text.lower()
    
    # Normalisasi singkatan umum militer / dinas
    text = re.sub(r"\bse\b", "surat edaran", text)
    text = re.sub(r"\bst\b", "surat telegram", text)
    text = re.sub(r"\bstr\b", "surat telegram", text)
    text = re.sub(r"\bsprin\b", "sprint", text)
    
    # Hapus karakter khusus selain huruf dan angka
    text = re.sub(r"[^a-z0-9\s]", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text

if __name__ == "__main__":
    print("=" * 65)
    print("MEMULAI PELATIHAN MODEL KLASIFIKASI DOKUMEN ARSIP")
    print("Algoritma: NLP + TF-IDF (Unigram & Bigram) + Logistic Regression")
    print("=" * 65)

    # 1. Load Dataset
    df = pd.read_csv(dataset_path)
    print(f"Dataset berhasil dimuat: {len(df)} contoh dokumen.")
    print("Distribusi Kategori:")
    print(df["Label"].value_counts())

    # 2. NLP Preprocessing
    X_raw = df["Text"].tolist()
    y = df["Label"].tolist()
    X_clean = [preprocess_text(t) for t in X_raw]

    # 3. TF-IDF Vectorization
    vectorizer = TfidfVectorizer(
        ngram_range=(1, 2),
        sublinear_tf=True,
        stop_words=INDONESIAN_STOPWORDS,
        min_df=1
    )
    X_vec = vectorizer.fit_transform(X_clean)
    print(f"\nJumlah fitur n-gram yang terbentuk dalam TF-IDF: {len(vectorizer.get_feature_names_out())} fitur.")

    # 4. Logistic Regression Classifier
    model = LogisticRegression(
        C=2.0,
        max_iter=1000,
        solver="lbfgs",
        class_weight="balanced"
    )
    model.fit(X_vec, y)

    # 5. Evaluasi Akurasi
    y_pred = model.predict(X_vec)
    acc = accuracy_score(y, y_pred)
    print(f"\nAkurasi Pelatihan Model: {acc * 100:.2f}%")
    print("\nLaporan Klasifikasi:")
    print(classification_report(y, y_pred))

    # 6. Menampilkan Kata Kunci (Keywords) Paling Berpengaruh Tiap Kategori
    feature_names = np.array(vectorizer.get_feature_names_out())
    print("Fitur Kunci Terkuat Tiap Kategori (Bobot Koefisien Model):")
    for i, label in enumerate(model.classes_):
        top_indices = np.argsort(model.coef_[i])[-5:]
        top_words = feature_names[top_indices]
        print(f" - {label:<16}: {', '.join(top_words)}")

    # 7. Simpan Model dan Vectorizer
    joblib.dump((model, vectorizer), model_path)
    print(f"\nModel & TF-IDF Vectorizer berhasil disimpan di: {model_path}")
    print("=" * 65)
