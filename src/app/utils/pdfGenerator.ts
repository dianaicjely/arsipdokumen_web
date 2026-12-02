/**
 * Pure client-side PDF Generator for scanned document pages.
 * Embeds full-resolution JPEG images into a standard multi-page PDF.
 * No external dependencies required; compatible with all browsers and PDF readers.
 */

export interface PdfPageInput {
  canvas: HTMLCanvasElement;
}

/**
 * Converts a Canvas to a JPEG Blob
 */
function canvasToJpegBlob(canvas: HTMLCanvasElement, quality = 0.94): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Gagal mengonversi kanvas ke JPEG."));
      },
      "image/jpeg",
      quality
    );
  });
}

/**
 * Creates a valid, standard Multi-Page PDF from an array of canvases or JPEG blobs
 */
export async function createPdfFromCanvases(pages: PdfPageInput[]): Promise<Blob> {
  if (pages.length === 0) {
    throw new Error("Tidak ada halaman untuk dibuat PDF.");
  }

  // Convert each canvas to JPEG binary data and record dimensions
  const imageDatas: { width: number; height: number; bytes: Uint8Array }[] = [];

  for (const page of pages) {
    const blob = await canvasToJpegBlob(page.canvas, 0.94);
    const arrayBuffer = await blob.arrayBuffer();
    imageDatas.push({
      width: page.canvas.width,
      height: page.canvas.height,
      bytes: new Uint8Array(arrayBuffer),
    });
  }

  // Construct PDF structure
  // Standard A4 point width is 595.28; scale height proportionately
  const chunks: (Uint8Array | string)[] = [];
  const offsets: number[] = [];
  let currentOffset = 0;

  function write(strOrBytes: string | Uint8Array) {
    if (typeof strOrBytes === "string") {
      const encoder = new TextEncoder();
      const encoded = encoder.encode(strOrBytes);
      chunks.push(encoded);
      currentOffset += encoded.length;
    } else {
      chunks.push(strOrBytes);
      currentOffset += strOrBytes.length;
    }
  }

  // PDF Header
  write("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");

  const numPages = imageDatas.length;
  const pageObjIds: number[] = [];
  for (let i = 0; i < numPages; i++) {
    pageObjIds.push(3 + i * 3);
  }

  // Obj 1: Catalog
  offsets[1] = currentOffset;
  write("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // Obj 2: Pages root
  offsets[2] = currentOffset;
  const kidsStr = pageObjIds.map((id) => `${id} 0 R`).join(" ");
  write(`2 0 obj\n<< /Type /Pages /Kids [${kidsStr}] /Count ${numPages} >>\nendobj\n`);

  for (let i = 0; i < numPages; i++) {
    const img = imageDatas[i];
    const pageId = 3 + i * 3;
    const imgId = pageId + 1;
    const contentId = pageId + 2;

    // Standard portrait/landscape page box in points (72dpi equivalent)
    const aspect = img.height / img.width;
    const ptWidth = 595.28;
    const ptHeight = Math.round(ptWidth * aspect * 100) / 100;

    const contentStream = `q ${ptWidth} 0 0 ${ptHeight} 0 0 cm /Im${i} Do Q\n`;
    const contentEncoder = new TextEncoder();
    const contentBytes = contentEncoder.encode(contentStream);

    // Page Object
    offsets[pageId] = currentOffset;
    write(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptWidth} ${ptHeight}] /Resources << /XObject << /Im${i} ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );

    // Image XObject (embeds JPEG directly via DCTDecode)
    offsets[imgId] = currentOffset;
    write(
      `${imgId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.bytes.length} >>\nstream\n`
    );
    write(img.bytes);
    write("\nendstream\nendobj\n");

    // Content Stream Object
    offsets[contentId] = currentOffset;
    write(
      `${contentId} 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`
    );
    write(contentBytes);
    write("endstream\nendobj\n");
  }

  // Cross-reference table (xref)
  const startXref = currentOffset;
  const totalObjs = 3 + numPages * 3;
  write(`xref\n0 ${totalObjs}\n0000000000 65535 f \n`);
  for (let i = 1; i < totalObjs; i++) {
    const offStr = String(offsets[i]).padStart(10, "0");
    write(`${offStr} 00000 n \n`);
  }

  // Trailer
  write(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${startXref}\n%%EOF\n`);

  return new Blob(chunks, { type: "application/pdf" });
}
