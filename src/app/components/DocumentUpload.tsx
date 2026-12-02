import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  ChevronLeft,
  Crop,
  Download,
  FileImage,
  FilePlus2,
  FileText,
  Layers,
  Maximize2,
  Plus,
  RefreshCw,
  RotateCw,
  ScanLine,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Wand2,
  X,
  ZoomIn,
} from "lucide-react";
import {
  detectDocumentCorners,
  warpPerspective,
  applyDocumentFilter,
  rotateCanvas90,
  type DocumentCorners,
  type Point,
  type ScannerPreset,
  type ScannerFilterOptions,
} from "../utils/scannerEngine";
import { createPdfFromCanvases } from "../utils/pdfGenerator";
import { API_BASE } from "../config";

// Tipe hasil OCR Inspect dari endpoint /ocr-inspect
interface OcrInspectResult {
  nomor_surat: string;
  judul: string;
  tanggal: string;
  kategori: string;
  confidence: number;
  ocr_text: string;
  suggested_filename: string;
}

interface DocumentUploadProps {
  onUpload: (file: File, meta?: { nomorSurat?: string; judul?: string }) => Promise<any>;
  acceptedTypes?: string;
  buttonLabel?: string;
}

export interface ScannedPageItem {
  id: string;
  canvas: HTMLCanvasElement;
  previewUrl: string;
  pageNumber: number;
}

type ScanStep = "select" | "crop" | "filter" | "pages";

export function DocumentUpload({
  onUpload,
  acceptedTypes = ".pdf,.jpg,.jpeg,.png",
  buttonLabel = "Unggah Dokumen",
}: DocumentUploadProps) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<ScanStep>("select");

  // Multi-page scanned document state
  const [scannedPages, setScannedPages] = useState<ScannedPageItem[]>([]);
  const [selectedPdfFile, setSelectedPdfFile] = useState<File | null>(null);

  // Metadata for naming
  const [nomorSurat, setNomorSurat] = useState("");
  const [judulSurat, setJudulSurat] = useState("");

  // OCR Inspect state – auto-read from scanned image
  const [ocrResult, setOcrResult] = useState<OcrInspectResult | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);

  // Current single page working state
  const [rawImage, setRawImage] = useState<HTMLImageElement | null>(null);
  const [corners, setCorners] = useState<DocumentCorners | null>(null);
  const [activeCorner, setActiveCorner] = useState<keyof DocumentCorners | null>(null);
  const [straightenedCanvas, setStraightenedCanvas] = useState<HTMLCanvasElement | null>(null);
  const [filteredCanvas, setFilteredCanvas] = useState<HTMLCanvasElement | null>(null);
  const [currentFilterPreview, setCurrentFilterPreview] = useState<string>("");

  // Scanner filter states for active page
  const [filterPreset, setFilterPreset] = useState<ScannerPreset>("magic");
  const [brightness, setBrightness] = useState<number>(5);
  const [contrast, setContrast] = useState<number>(115);
  const [sharpness, setSharpness] = useState<number>(35);

  // Camera stream
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [cameraFacing, setCameraFacing] = useState<"environment" | "user">("environment");
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Inputs & Element Refs
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const imageWrapperRef = useRef<HTMLDivElement>(null);

  // Loading state
  const [isProcessing, setIsProcessing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  // Magnifier loupe state during corner drag
  const [loupePoint, setLoupePoint] = useState<Point | null>(null);

  // Cleanup camera stream
  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const resetAll = () => {
    stopCamera();
    setStep("select");
    setScannedPages([]);
    setSelectedPdfFile(null);
    setNomorSurat("");
    setJudulSurat("");
    setOcrResult(null);
    setOcrLoading(false);
    setRawImage(null);
    setCorners(null);
    setActiveCorner(null);
    setStraightenedCanvas(null);
    setFilteredCanvas(null);
    setCurrentFilterPreview("");
    setFilterPreset("magic");
    setBrightness(5);
    setContrast(115);
    setSharpness(35);
    setCameraError("");
    setLoupePoint(null);
  };

  const handleClose = () => {
    resetAll();
    setOpen(false);
  };

  // Start in-browser camera
  const startCamera = async (facing: "environment" | "user" = cameraFacing) => {
    setCameraError("");
    stopCamera();

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Kamera tidak didukung pada browser ini atau koneksi tidak aman (butuh HTTPS/localhost).");
      return;
    }

    try {
      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraActive(true);
      setCameraFacing(facing);
    } catch (err) {
      console.error(err);
      setCameraError(
        "Tidak dapat mengakses kamera. Pastikan izin kamera sudah diberikan atau gunakan tombol 'Kamera HP (Native)'."
      );
    }
  };

  const toggleCameraFacing = () => {
    const nextFacing = cameraFacing === "environment" ? "user" : "environment";
    void startCamera(nextFacing);
  };

  // Capture photo from live video
  const captureFromVideo = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `pindai-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        stopCamera();
        processImageFile(file);
      },
      "image/jpeg",
      0.95
    );
  };

  // Load image file into Scanner
  const processImageFile = (file: File) => {
    if (file.type === "application/pdf") {
      setSelectedPdfFile(file);
      // Auto-extract preliminary title from filename if empty
      if (!judulSurat && !nomorSurat) {
        const cleanBase = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
        setJudulSurat(cleanBase);
      }
      setStep("pages");
      return;
    }

    setIsProcessing(true);

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        setRawImage(img);
        // Automatically detect document boundary corners
        const detected = detectDocumentCorners(img);
        setCorners(detected);
        setIsProcessing(false);
        setStep("crop");
      };
      img.onerror = () => {
        setIsProcessing(false);
        alert("Gagal membaca berkas gambar.");
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processImageFile(file);
    e.target.value = "";
  };

  // Rotate raw image 90 degrees clockwise in crop mode
  const handleRotateImage = () => {
    if (!rawImage) return;
    setIsProcessing(true);
    setTimeout(() => {
      const rotated = rotateCanvas90(rawImage);
      const newImg = new Image();
      newImg.onload = () => {
        setRawImage(newImg);
        setCorners(detectDocumentCorners(newImg));
        setIsProcessing(false);
      };
      newImg.src = rotated.toDataURL("image/jpeg", 0.95);
    }, 50);
  };

  // Reset corners to full frame
  const handleSetFullCorners = () => {
    if (!rawImage) return;
    setCorners({
      tl: { x: 0, y: 0 },
      tr: { x: rawImage.naturalWidth, y: 0 },
      br: { x: rawImage.naturalWidth, y: rawImage.naturalHeight },
      bl: { x: 0, y: rawImage.naturalHeight },
    });
  };

  // Re-run automatic edge detection
  const handleAutoDetectCorners = () => {
    if (!rawImage) return;
    setCorners(detectDocumentCorners(rawImage));
  };

  // Apply crop & straighten -> Go to Filter Step
  const handleApplyCropAndStraighten = () => {
    if (!rawImage || !corners) return;
    setIsProcessing(true);

    setTimeout(() => {
      try {
        const straightened = warpPerspective(rawImage, corners);
        setStraightenedCanvas(straightened);

        // Apply initial filter
        const filterOpts: ScannerFilterOptions = {
          preset: filterPreset,
          brightness,
          contrast,
          sharpness,
        };
        const filtered = applyDocumentFilter(straightened, filterOpts);
        setFilteredCanvas(filtered);
        setCurrentFilterPreview(filtered.toDataURL("image/jpeg", 0.94));

        setIsProcessing(false);
        setStep("filter");
      } catch (err) {
        console.error("Warp perspective failed:", err);
        setIsProcessing(false);
        alert("Gagal meluruskan dokumen. Periksa posisi titik sudut.");
      }
    }, 60);
  };

  // Update filter effects when sliders or presets change
  const updateFilters = (
    nextPreset = filterPreset,
    nextB = brightness,
    nextC = contrast,
    nextS = sharpness
  ) => {
    if (!straightenedCanvas) return;
    const opts: ScannerFilterOptions = {
      preset: nextPreset,
      brightness: nextB,
      contrast: nextC,
      sharpness: nextS,
    };
    const res = applyDocumentFilter(straightenedCanvas, opts);
    setFilteredCanvas(res);
    setCurrentFilterPreview(res.toDataURL("image/jpeg", 0.94));
  };

  const handlePresetSelect = (preset: ScannerPreset) => {
    setFilterPreset(preset);
    let b = brightness;
    let c = contrast;
    let s = sharpness;

    if (preset === "magic") {
      b = 5;
      c = 115;
      s = 35;
    } else if (preset === "bw") {
      b = 10;
      c = 140;
      s = 50;
    } else if (preset === "color") {
      b = 0;
      c = 110;
      s = 20;
    } else {
      b = 0;
      c = 100;
      s = 0;
    }

    setBrightness(b);
    setContrast(c);
    setSharpness(s);
    updateFilters(preset, b, c, s);
  };

  // Save current processed page and add to pages list
  const handleSaveCurrentPage = () => {
    if (!filteredCanvas) return;

    const newPage: ScannedPageItem = {
      id: `page-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      canvas: filteredCanvas,
      previewUrl: currentFilterPreview,
      pageNumber: scannedPages.length + 1,
    };

    setScannedPages((prev) => [...prev, newPage]);

    // === OCR AUTO-INSPECT: Hanya jalankan pada halaman pertama (page 1) ===
    // Ambil teks OCR dari gambar hasil filter → auto-isi Nomor Surat & Judul
    if (scannedPages.length === 0) {
      setOcrLoading(true);
      filteredCanvas.toBlob(
        async (blob) => {
          if (!blob) {
            setOcrLoading(false);
            return;
          }
          try {
            const form = new FormData();
            form.append("file", new File([blob], "scan-preview.jpg", { type: "image/jpeg" }));
            const res = await fetch(`${API_BASE}/ocr-inspect`, {
              method: "POST",
              body: form,
            });
            if (res.ok) {
              const data: OcrInspectResult = await res.json();
              setOcrResult(data);
              // Auto-isi field metadata hanya jika user belum mengisi manual
              if (!nomorSurat && data.nomor_surat) setNomorSurat(data.nomor_surat);
              if (!judulSurat && data.judul) setJudulSurat(data.judul);
            }
          } catch {
            // OCR gagal, user tetap bisa isi manual – tidak ada error blocker
          } finally {
            setOcrLoading(false);
          }
        },
        "image/jpeg",
        0.92
      );
    }

    // Reset single page working state
    setRawImage(null);
    setCorners(null);
    setStraightenedCanvas(null);
    setFilteredCanvas(null);
    setCurrentFilterPreview("");

    // Move to pages list step
    setStep("pages");
  };

  // Remove a scanned page
  const handleRemovePage = (id: string) => {
    setScannedPages((prev) => {
      const remaining = prev.filter((p) => p.id !== id);
      return remaining.map((p, idx) => ({ ...p, pageNumber: idx + 1 }));
    });
  };

  // Construct target filename based on Nomor Surat or Judul
  const getConstructedFileName = () => {
    const cleanNo = nomorSurat.trim().replace(/[/\\:*?"<>|]/g, "-").replace(/\s+/g, " ");
    const cleanJudul = judulSurat.trim().replace(/[/\\:*?"<>|]/g, "-").replace(/\s+/g, " ");

    if (cleanNo) {
      return `${cleanNo}.pdf`;
    }
    if (cleanJudul) {
      return `${cleanJudul}.pdf`;
    }
    if (selectedPdfFile) {
      return selectedPdfFile.name;
    }
    return `Dokumen-Arsip-${Date.now()}.pdf`;
  };

  // Final step: Compile all pages into 1 single document & Upload to backend
  const handleFinalUpload = async () => {
    if (scannedPages.length === 0 && !selectedPdfFile) {
      alert("Belum ada halaman dokumen yang dipindai.");
      return;
    }

    setIsUploading(true);
    try {
      let finalFile: File;
      const targetFileName = getConstructedFileName();

      if (selectedPdfFile && scannedPages.length === 0) {
        // Direct PDF file uploaded
        finalFile = new File([selectedPdfFile], targetFileName, { type: "application/pdf" });
      } else {
        // Multiple or single scanned pages: generate 1 multi-page PDF
        const pdfBlob = await createPdfFromCanvases(scannedPages);
        finalFile = new File([pdfBlob], targetFileName, { type: "application/pdf" });
      }

      await onUpload(finalFile, {
        nomorSurat: nomorSurat.trim(),
        judul: judulSurat.trim(),
      });

      handleClose();
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : "Gagal mengunggah dokumen.");
    } finally {
      setIsUploading(false);
    }
  };

  // Helper: Convert client pointer event into EXACT image natural coordinates
  const getNaturalPointFromClient = (clientX: number, clientY: number): Point | null => {
    if (!imageRef.current || !rawImage) return null;
    const rect = imageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const relX = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const relY = Math.max(0, Math.min(rect.height, clientY - rect.top));

    const naturalX = Math.round((relX / rect.width) * rawImage.naturalWidth);
    const naturalY = Math.round((relY / rect.height) * rawImage.naturalHeight);

    return {
      x: Math.max(0, Math.min(rawImage.naturalWidth, naturalX)),
      y: Math.max(0, Math.min(rawImage.naturalHeight, naturalY)),
    };
  };

  // Pointer drag event handlers on the SVG pins
  const handlePointerDownCorner = (e: React.PointerEvent, key: keyof DocumentCorners) => {
    e.preventDefault();
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    setActiveCorner(key);

    const pt = getNaturalPointFromClient(e.clientX, e.clientY);
    if (pt) {
      setCorners((prev) => (prev ? { ...prev, [key]: pt } : null));
      setLoupePoint(pt);
    }
  };

  const handlePointerMoveWrapper = (e: React.PointerEvent) => {
    if (!activeCorner) return;
    e.preventDefault();
    const pt = getNaturalPointFromClient(e.clientX, e.clientY);
    if (pt) {
      setCorners((prev) => (prev ? { ...prev, [activeCorner]: pt } : null));
      setLoupePoint(pt);
    }
  };

  const handlePointerUpWrapper = (e: React.PointerEvent) => {
    if (activeCorner) {
      try {
        (e.target as Element).releasePointerCapture(e.pointerId);
      } catch {}
      setActiveCorner(null);
      setLoupePoint(null);
    }
  };

  return (
    <>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 active:scale-95 focus:outline-none focus:ring-2 focus:ring-blue-400"
      >
        <Upload size={17} />
        <span>{buttonLabel}</span>
      </button>

      {/* Fullscreen Responsive Modal */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-0 sm:p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl sm:h-auto sm:max-h-[92vh] sm:rounded-2xl overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 sm:px-6">
              <div className="flex items-center gap-2">
                {step !== "select" && (
                  <button
                    type="button"
                    onClick={() => {
                      if (step === "crop") setStep(scannedPages.length > 0 ? "pages" : "select");
                      else if (step === "filter") setStep("crop");
                      else if (step === "pages") {
                        if (scannedPages.length === 0) setStep("select");
                      }
                    }}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 active:bg-slate-200"
                    title="Kembali"
                  >
                    <ChevronLeft size={20} />
                  </button>
                )}
                <div>
                  <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                    {step === "select" && "Unggah & Pindai Dokumen"}
                    {step === "crop" && `Luruskan Halaman ${scannedPages.length + 1}`}
                    {step === "filter" && `Pencahayaan Halaman ${scannedPages.length + 1}`}
                    {step === "pages" && "Penyusunan Berkas & Penamaan Dokumen"}
                  </h3>
                  <p className="text-[11px] text-slate-500 sm:text-xs">
                    {step === "select" && "Pilih kamera HP atau berkas dokumen"}
                    {step === "crop" && "Tarik 4 titik sudut agar pas di tepi kertas"}
                    {step === "filter" && "Atur filter dokumen agar teks terbaca jelas"}
                    {step === "pages" && "Tambah halaman jika lebih dari 1 lembar & simpan sesuai isi surat"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleClose}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Tutup"
              >
                <X size={20} />
              </button>
            </div>

            {/* Stepper Progress Bar */}
            <div className="flex border-b border-slate-100 bg-slate-50 px-4 py-2 text-[11px] font-medium text-slate-600 sm:px-6">
              <div className="flex w-full items-center justify-between">
                <span className={step === "select" ? "font-bold text-blue-700" : "text-slate-400"}>
                  1. Ambil Foto
                </span>
                <span className="text-slate-300">→</span>
                <span className={step === "crop" ? "font-bold text-blue-700" : "text-slate-400"}>
                  2. Luruskan
                </span>
                <span className="text-slate-300">→</span>
                <span className={step === "filter" ? "font-bold text-blue-700" : "text-slate-400"}>
                  3. Pencahayaan
                </span>
                <span className="text-slate-300">→</span>
                <span className={step === "pages" ? "font-bold text-blue-700" : "text-slate-400"}>
                  4. Satukan & Arsip ({scannedPages.length} Hal)
                </span>
              </div>
            </div>

            {/* Main Modal Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              {/* Hidden Inputs for File Selection */}
              <input
                ref={fileInputRef}
                type="file"
                accept={acceptedTypes}
                className="hidden"
                onChange={handleFileInputChange}
              />
              <input
                ref={nativeCameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleFileInputChange}
              />

              {/* ================= STEP 1: SELECT / CAPTURE ================= */}
              {step === "select" && (
                <div className="space-y-4">
                  {!cameraActive ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {/* Native Mobile Camera Button (Top Choice for Phones) */}
                      <button
                        type="button"
                        onClick={() => nativeCameraInputRef.current?.click()}
                        className="group flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-blue-300 bg-blue-50/60 p-6 text-center transition hover:border-blue-500 hover:bg-blue-50 active:scale-[0.98]"
                      >
                        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md group-hover:scale-105 transition">
                          <Camera size={28} />
                        </div>
                        <span className="text-sm font-bold text-slate-800">
                          Foto Kamera HP Langsung
                        </span>
                        <span className="mt-1 text-xs text-slate-500 leading-relaxed">
                          Gunakan kamera bawaan HP untuk resolusi & autofokus tajam.
                        </span>
                      </button>

                      {/* Live Browser Camera Button */}
                      <button
                        type="button"
                        onClick={() => void startCamera()}
                        className="group flex flex-col items-center justify-center rounded-2xl border-2 border-slate-200 bg-slate-50 p-6 text-center transition hover:border-slate-300 hover:bg-slate-100 active:scale-[0.98]"
                      >
                        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-800 text-white shadow-sm group-hover:scale-105 transition">
                          <Maximize2 size={26} />
                        </div>
                        <span className="text-sm font-bold text-slate-800">
                          Kamera di Layar Web
                        </span>
                        <span className="mt-1 text-xs text-slate-500 leading-relaxed">
                          Buka jendela pemindai langsung dengan panduan bingkai kertas.
                        </span>
                      </button>

                      {/* Gallery / File Upload */}
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="sm:col-span-2 flex items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-center transition hover:bg-slate-50 active:scale-[0.99]"
                      >
                        <FileImage size={22} className="text-slate-600" />
                        <div className="text-left">
                          <p className="text-sm font-semibold text-slate-800">
                            Pilih dari Galeri atau Berkas (PDF, JPG, PNG)
                          </p>
                          <p className="text-xs text-slate-400">
                            Maksimal 20 MB · Dapat berupa dokumen PDF atau foto lembar surat
                          </p>
                        </div>
                      </button>
                    </div>
                  ) : (
                    /* Live Camera Viewfinder */
                    <div className="space-y-3">
                      <div className="relative overflow-hidden rounded-2xl bg-slate-950">
                        <video
                          ref={videoRef}
                          autoPlay
                          playsInline
                          muted
                          className="h-[52vh] sm:h-[46vh] w-full object-cover"
                        />
                        {/* Document viewfinder outline guide */}
                        <div className="pointer-events-none absolute inset-6 sm:inset-10 rounded-xl border-2 border-dashed border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.4)]">
                          <div className="absolute top-2 left-2 text-[10px] sm:text-xs font-semibold bg-black/60 text-white px-2 py-1 rounded">
                            Sejajarkan 4 sudut dokumen di sini
                          </div>
                        </div>

                        {/* Switch camera button */}
                        <button
                          type="button"
                          onClick={toggleCameraFacing}
                          className="absolute top-3 right-3 rounded-full bg-black/50 p-2.5 text-white backdrop-blur hover:bg-black/70 active:scale-95"
                          title="Ganti Kamera Depan/Belakang"
                        >
                          <RefreshCw size={18} />
                        </button>
                      </div>

                      {cameraError && (
                        <p className="rounded-lg bg-red-50 p-2.5 text-xs text-red-700">
                          {cameraError}
                        </p>
                      )}

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={stopCamera}
                          className="flex-1 rounded-xl border border-slate-200 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          onClick={captureFromVideo}
                          className="flex-[2] flex items-center justify-center gap-2 rounded-xl bg-blue-700 py-3 text-sm font-semibold text-white shadow-md hover:bg-blue-800 active:scale-95"
                        >
                          <Camera size={18} /> Ambil Foto Sekarang
                        </button>
                      </div>
                    </div>
                  )}

                  {cameraError && !cameraActive && (
                    <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                      {cameraError}
                    </div>
                  )}
                </div>
              )}

              {/* ================= STEP 2: CROP & STRAIGHTEN ================= */}
              {step === "crop" && rawImage && corners && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                    <span className="font-medium flex items-center gap-1.5">
                      <Crop size={15} className="text-blue-600" />
                      Tarik 4 titik sudut agar pas di tepi dokumen:
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleAutoDetectCorners}
                        className="rounded-lg px-2.5 py-1 text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-100 text-blue-700 shadow-2xs active:scale-95"
                        title="Deteksi Ulang Batas Dokumen"
                      >
                        Otomatis
                      </button>
                      <button
                        type="button"
                        onClick={handleSetFullCorners}
                        className="rounded-lg px-2.5 py-1 text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 shadow-2xs active:scale-95"
                        title="Pilih Keseluruhan Foto"
                      >
                        Penuh
                      </button>
                      <button
                        type="button"
                        onClick={handleRotateImage}
                        className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 shadow-2xs active:scale-95"
                        title="Putar 90 Derajat"
                      >
                        <RotateCw size={13} />
                        <span className="hidden sm:inline">Putar</span>
                      </button>
                    </div>
                  </div>

                  {/* Pixel-Perfect Interactive Crop Canvas */}
                  <div className="relative mx-auto flex items-center justify-center overflow-hidden rounded-xl border border-slate-300 bg-slate-950 p-1 select-none touch-none">
                    <div
                      ref={imageWrapperRef}
                      onPointerMove={handlePointerMoveWrapper}
                      onPointerUp={handlePointerUpWrapper}
                      className="relative inline-block select-none touch-none"
                    >
                      {/* Base Image */}
                      <img
                        ref={imageRef}
                        src={rawImage.src}
                        alt="Foto Dokumen Asli"
                        className="block max-h-[50vh] max-w-full w-auto h-auto object-contain pointer-events-none rounded shadow"
                      />

                      {/* SVG Overlay matching EXACT rendered pixels */}
                      <svg
                        className="absolute inset-0 h-full w-full pointer-events-auto"
                        viewBox={`0 0 ${rawImage.naturalWidth} ${rawImage.naturalHeight}`}
                        preserveAspectRatio="none"
                      >
                        {/* Shaded polygon for cropped area */}
                        <polygon
                          points={`${corners.tl.x},${corners.tl.y} ${corners.tr.x},${corners.tr.y} ${corners.br.x},${corners.br.y} ${corners.bl.x},${corners.bl.y}`}
                          fill="rgba(37, 99, 235, 0.25)"
                          stroke="#2563eb"
                          strokeWidth={rawImage.naturalWidth > 1200 ? 6 : 4}
                          strokeDasharray="10 5"
                        />

                        {/* 4 Interactive Corner Pins */}
                        {(
                          [
                            { key: "tl", pt: corners.tl, label: "Kiri Atas" },
                            { key: "tr", pt: corners.tr, label: "Kanan Atas" },
                            { key: "br", pt: corners.br, label: "Kanan Bawah" },
                            { key: "bl", pt: corners.bl, label: "Kiri Bawah" },
                          ] as const
                        ).map(({ key, pt }) => {
                          const isActive = activeCorner === key;
                          const pinRadius = rawImage.naturalWidth > 1200 ? 28 : 18;
                          const touchRadius = rawImage.naturalWidth > 1200 ? 50 : 36;

                          return (
                            <g key={key}>
                              {/* Invisible large hit area for effortless touch */}
                              <circle
                                cx={pt.x}
                                cy={pt.y}
                                r={touchRadius}
                                fill="transparent"
                                className="cursor-grab active:cursor-grabbing"
                                onPointerDown={(e) => handlePointerDownCorner(e, key)}
                              />
                              {/* Outer Glow */}
                              <circle
                                cx={pt.x}
                                cy={pt.y}
                                r={pinRadius + (isActive ? 12 : 6)}
                                fill={isActive ? "rgba(37, 99, 235, 0.4)" : "rgba(37, 99, 235, 0.2)"}
                                pointerEvents="none"
                              />
                              {/* Center Pin */}
                              <circle
                                cx={pt.x}
                                cy={pt.y}
                                r={pinRadius}
                                fill={isActive ? "#1d4ed8" : "#ffffff"}
                                stroke="#1d4ed8"
                                strokeWidth={rawImage.naturalWidth > 1200 ? 6 : 4}
                                pointerEvents="none"
                              />
                              {/* Inner Dot */}
                              <circle
                                cx={pt.x}
                                cy={pt.y}
                                r={pinRadius * 0.35}
                                fill={isActive ? "#ffffff" : "#1d4ed8"}
                                pointerEvents="none"
                              />
                            </g>
                          );
                        })}
                      </svg>

                      {/* Magnifier / Loupe on Drag */}
                      {loupePoint && (
                        <div className="absolute top-2 left-2 flex items-center gap-1.5 rounded-lg bg-black/85 px-2.5 py-1 text-xs text-white shadow-lg backdrop-blur pointer-events-none">
                          <ZoomIn size={14} className="text-blue-400" />
                          <span>
                            Sudut ({loupePoint.x}, {loupePoint.y})
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-500 text-center">
                    Sentuh atau seret lingkaran ke 4 sudut lembar dokumen Anda.
                  </p>
                </div>
              )}

              {/* ================= STEP 3: LIGHTING & FILTERS ================= */}
              {step === "filter" && (
                <div className="space-y-4">
                  {/* Scanned & Straightened Preview */}
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-900 shadow-inner">
                    <div className="flex max-h-[40vh] items-center justify-center p-2">
                      {currentFilterPreview && (
                        <img
                          src={currentFilterPreview}
                          alt="Dokumen diluruskan"
                          className="max-h-[36vh] max-w-full rounded object-contain shadow-md"
                        />
                      )}
                    </div>
                  </div>

                  {/* Preset Buttons */}
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-2">
                      Pilihan Kualitas Kertas Arsip
                    </label>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <button
                        type="button"
                        onClick={() => handlePresetSelect("magic")}
                        className={`flex flex-col items-center justify-center gap-1 rounded-xl border p-2.5 text-center transition ${
                          filterPreset === "magic"
                            ? "border-blue-600 bg-blue-50 text-blue-800 font-bold shadow-xs"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <Wand2 size={18} className="text-blue-600" />
                        <span className="text-xs">Dokumen Jelas</span>
                        <span className="text-[10px] text-slate-500">Putihkan kertas</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handlePresetSelect("bw")}
                        className={`flex flex-col items-center justify-center gap-1 rounded-xl border p-2.5 text-center transition ${
                          filterPreset === "bw"
                            ? "border-blue-600 bg-blue-50 text-blue-800 font-bold shadow-xs"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <FileText size={18} className="text-slate-800" />
                        <span className="text-xs">Hitam Putih</span>
                        <span className="text-[10px] text-slate-500">Teks sangat tajam</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handlePresetSelect("color")}
                        className={`flex flex-col items-center justify-center gap-1 rounded-xl border p-2.5 text-center transition ${
                          filterPreset === "color"
                            ? "border-blue-600 bg-blue-50 text-blue-800 font-bold shadow-xs"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <Sparkles size={18} className="text-amber-600" />
                        <span className="text-xs">Warna Asli+</span>
                        <span className="text-[10px] text-slate-500">Pertahankan stempel</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handlePresetSelect("original")}
                        className={`flex flex-col items-center justify-center gap-1 rounded-xl border p-2.5 text-center transition ${
                          filterPreset === "original"
                            ? "border-blue-600 bg-blue-50 text-blue-800 font-bold shadow-xs"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <Camera size={18} className="text-slate-600" />
                        <span className="text-xs">Foto Asli</span>
                        <span className="text-[10px] text-slate-500">Tanpa filter</span>
                      </button>
                    </div>
                  </div>

                  {/* Fine Adjustment Sliders */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    {/* Brightness */}
                    <div>
                      <div className="flex justify-between text-xs font-semibold text-slate-700">
                        <span className="flex items-center gap-1">
                          <Sun size={14} className="text-amber-500" /> Pencahayaan
                        </span>
                        <span className="font-mono text-slate-500">{brightness > 0 ? `+${brightness}` : brightness}</span>
                      </div>
                      <input
                        type="range"
                        min="-40"
                        max="40"
                        value={brightness}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setBrightness(val);
                          updateFilters(filterPreset, val, contrast, sharpness);
                        }}
                        className="mt-1.5 w-full accent-blue-600"
                      />
                    </div>

                    {/* Contrast */}
                    <div>
                      <div className="flex justify-between text-xs font-semibold text-slate-700">
                        <span className="flex items-center gap-1">
                          <Sliders size={14} className="text-indigo-500" /> Kontras
                        </span>
                        <span className="font-mono text-slate-500">{contrast}%</span>
                      </div>
                      <input
                        type="range"
                        min="70"
                        max="180"
                        value={contrast}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setContrast(val);
                          updateFilters(filterPreset, brightness, val, sharpness);
                        }}
                        className="mt-1.5 w-full accent-blue-600"
                      />
                    </div>

                    {/* Sharpness */}
                    <div>
                      <div className="flex justify-between text-xs font-semibold text-slate-700">
                        <span className="flex items-center gap-1">
                          <Sparkles size={14} className="text-blue-500" /> Ketajaman Teks
                        </span>
                        <span className="font-mono text-slate-500">{sharpness}%</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={sharpness}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setSharpness(val);
                          updateFilters(filterPreset, brightness, contrast, val);
                        }}
                        className="mt-1.5 w-full accent-blue-600"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ================= STEP 4: PAGES LIST & AUTO-NAMING ================= */}
              {step === "pages" && (
                <div className="space-y-5">
                  {/* Scanned Pages Gallery & Add Page Option */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Layers size={18} className="text-blue-700" />
                        <span className="text-sm font-bold text-slate-900">
                          Halaman Dokumen ({scannedPages.length || (selectedPdfFile ? "1 Berkas PDF" : "0")})
                        </span>
                      </div>
                      <span className="text-xs text-slate-500">
                        {scannedPages.length > 1 ? "Otomatis disatukan jadi 1 dokumen PDF" : ""}
                      </span>
                    </div>

                    {/* Thumbnails Grid */}
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {scannedPages.map((item, idx) => (
                        <div
                          key={item.id}
                          className="relative group overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-xs"
                        >
                          <div className="flex h-36 items-center justify-center overflow-hidden bg-slate-900 p-1.5">
                            <img
                              src={item.previewUrl}
                              alt={`Halaman ${idx + 1}`}
                              className="max-h-full max-w-full rounded object-contain"
                            />
                          </div>
                          <div className="flex items-center justify-between p-2 bg-white border-t border-slate-100 text-xs">
                            <span className="font-semibold text-slate-700">
                              Halaman {idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemovePage(item.id)}
                              className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              title="Hapus Halaman Ini"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      ))}

                      {selectedPdfFile && scannedPages.length === 0 && (
                        <div className="col-span-full flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-red-100 text-red-600 shrink-0">
                            <FileText size={24} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-sm text-slate-900 truncate">
                              {selectedPdfFile.name}
                            </p>
                            <p className="text-xs text-slate-500">
                              Berkas PDF siap diarsipkan ke dalam sistem.
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Add Page Card Button */}
                      <button
                        type="button"
                        onClick={() => setStep("select")}
                        className="flex h-36 sm:h-auto min-h-[140px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-blue-300 bg-blue-50/50 p-4 text-center transition hover:border-blue-500 hover:bg-blue-50 active:scale-[0.98]"
                      >
                        <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
                          <Plus size={20} />
                        </div>
                        <span className="text-xs font-bold text-blue-800">
                          + Tambah Halaman / Foto
                        </span>
                        <span className="mt-0.5 text-[10px] text-slate-500">
                          Pindai lembar ke-{scannedPages.length + 1}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Naming Form: Automatic storage name based on Nomor Surat or Judul */}
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
                    <div className="border-b border-slate-200/70 pb-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        Penamaan Dokumen Otomatis
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Dokumen disimpan dengan nama <b>Nomor Surat</b>. Jika tidak ada nomor surat, akan menggunakan <b>Perihal / Judul Surat</b>.
                      </p>
                    </div>

                    {/* OCR Loading Indicator */}
                    {ocrLoading && (
                      <div className="flex items-center gap-2.5 rounded-xl bg-blue-50 border border-blue-200 px-3 py-2.5">
                        <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-600 border-t-transparent shrink-0" />
                        <div>
                          <p className="text-xs font-semibold text-blue-800">Membaca teks dari gambar...</p>
                          <p className="text-[10px] text-blue-600">Sistem sedang mengekstrak nomor surat dan judul menggunakan OCR.</p>
                        </div>
                      </div>
                    )}

                    {/* OCR Result Badge */}
                    {!ocrLoading && ocrResult && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 space-y-1.5">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                          <ScanLine size={14} className="shrink-0" />
                          Hasil Deteksi OCR Otomatis
                        </div>
                        <div className="grid grid-cols-1 gap-1 sm:grid-cols-2 text-[11px]">
                          {ocrResult.nomor_surat && (
                            <div className="flex gap-1">
                              <span className="text-slate-500 shrink-0">Nomor:</span>
                              <span className="font-mono font-semibold text-slate-800 break-all">{ocrResult.nomor_surat}</span>
                            </div>
                          )}
                          {ocrResult.tanggal && (
                            <div className="flex gap-1">
                              <span className="text-slate-500 shrink-0">Tanggal:</span>
                              <span className="font-semibold text-slate-800">{ocrResult.tanggal}</span>
                            </div>
                          )}
                          {ocrResult.kategori && (
                            <div className="flex gap-1">
                              <span className="text-slate-500 shrink-0">Kategori:</span>
                              <span className="font-semibold text-emerald-700">{ocrResult.kategori}</span>
                              {ocrResult.confidence > 0 && (
                                <span className="text-slate-400">({(ocrResult.confidence * 100).toFixed(1)}%)</span>
                              )}
                            </div>
                          )}
                        </div>
                        <p className="text-[10px] text-emerald-700 mt-1">
                          ✓ Data di bawah telah diisi otomatis. Anda dapat menyesuaikan jika diperlukan.
                        </p>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {/* Nomor Surat Input */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Nomor Surat <span className="text-blue-600 font-normal">(Prioritas Utama)</span>
                        </label>
                        <input
                          type="text"
                          value={nomorSurat}
                          onChange={(e) => setNomorSurat(e.target.value)}
                          placeholder="Contoh: B/123/XI/2026/INFOLAHTA"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                        />
                      </div>

                      {/* Judul / Perihal Surat Input */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Perihal / Judul Surat <span className="text-slate-400 font-normal">(Opsi Cadangan)</span>
                        </label>
                        <input
                          type="text"
                          value={judulSurat}
                          onChange={(e) => setJudulSurat(e.target.value)}
                          placeholder="Contoh: Surat Edaran Jam Kerja Dinas"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                        />
                      </div>
                    </div>

                    {/* Resulting Filename Badge Preview */}
                    <div className="flex items-center gap-2 rounded-xl bg-blue-50/70 p-2.5 border border-blue-100 text-xs">
                      <FilePlus2 size={16} className="text-blue-700 shrink-0" />
                      <div className="min-w-0">
                        <span className="text-slate-600">Nama berkas penyimpanan: </span>
                        <span className="font-mono font-bold text-blue-900 break-all">
                          {getConstructedFileName()}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Modal Actions */}
            <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-6">
              {step === "select" && (
                <div className="flex w-full justify-between items-center">
                  {scannedPages.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setStep("pages")}
                      className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Lihat Halaman Tersimpan ({scannedPages.length})
                    </button>
                  ) : (
                    <div />
                  )}
                  <button
                    type="button"
                    onClick={handleClose}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 active:scale-95"
                  >
                    Batal
                  </button>
                </div>
              )}

              {step === "crop" && (
                <div className="flex w-full items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setStep(scannedPages.length > 0 ? "pages" : "select")}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Kembali
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyCropAndStraighten}
                    disabled={isProcessing}
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 active:scale-95 disabled:opacity-50"
                  >
                    {isProcessing ? "Meluruskan..." : "Luruskan Dokumen"} <Check size={16} />
                  </button>
                </div>
              )}

              {step === "filter" && (
                <div className="flex w-full items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setStep("crop")}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Ubah Sudut
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveCurrentPage}
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 active:scale-95"
                  >
                    Simpan Lembar Ini <Check size={16} />
                  </button>
                </div>
              )}

              {step === "pages" && (
                <div className="flex w-full items-center justify-between">
                  <button
                    type="button"
                    onClick={handleClose}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleFinalUpload}
                    disabled={isUploading || (scannedPages.length === 0 && !selectedPdfFile)}
                    className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white shadow-md hover:bg-blue-800 active:scale-95 disabled:opacity-50"
                  >
                    {isUploading ? "Menyatukan & Mengunggah..." : "Unggah & Satukan Dokumen"}
                    <Check size={16} />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
