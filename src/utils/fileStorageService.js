import { db } from '../firebase';
import { doc, setDoc, getDoc, collection, getDocs, query, orderBy } from 'firebase/firestore';

const CHUNK_SIZE = 850000; // ~630KB per chunk in Base64 (safely under Firestore 1MB doc limit)
const INLINE_SIZE_LIMIT = 750000; // Fits directly in 1 Firestore doc without chunking
const MAX_CACHE_ENTRIES = 60;

const fileDataCache = new Map();
const pendingFileFetches = new Map();

function setCachedFile(key, value) {
  if (fileDataCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = fileDataCache.keys().next().value;
    if (firstKey) fileDataCache.delete(firstKey);
  }
  fileDataCache.set(key, value);
}

/**
 * Reads a File object as Base64 Data URL
 */
export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
}

function drawResizedCanvas(img, maxDim, quality) {
  let { width, height } = img;
  if (width > maxDim || height > maxDim) {
    if (width >= height) {
      height = Math.round((height * maxDim) / width);
      width = maxDim;
    } else {
      width = Math.round((width * maxDim) / height);
      height = maxDim;
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Fast single-pass image compression from a File/Blob using ObjectURL
 * Returns both a crisp uploadable Data URL (max 1400px, fits in 1 Firestore doc)
 * and a lightweight thumbnail (max 600px, ~25KB for instant dashboard & print rendering).
 */
export function compressImageFile(file, maxDim = 1400, quality = 0.82) {
  return new Promise((resolve) => {
    if (!file || typeof Image === 'undefined' || typeof URL === 'undefined') {
      resolve(null);
      return;
    }
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let fullDataUrl = drawResizedCanvas(img, maxDim, quality);
        if (fullDataUrl && fullDataUrl.length > INLINE_SIZE_LIMIT) {
          fullDataUrl = drawResizedCanvas(img, 1100, 0.72);
        }
        let thumbDataUrl = drawResizedCanvas(img, 640, 0.68);
        if (thumbDataUrl && thumbDataUrl.length > 90000) {
          thumbDataUrl = drawResizedCanvas(img, 520, 0.58);
        }
        resolve({ fullDataUrl, thumbDataUrl });
      } catch {
        resolve(null);
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      resolve(null);
    };
    img.src = objUrl;
  });
}

/**
 * Generates a lightweight print-ready JPEG thumbnail Data URL from an existing Data URL
 */
export function createImageThumbnail(dataUrl, maxDim = 640, quality = 0.68) {
  return new Promise((resolve) => {
    if (!dataUrl || typeof Image === 'undefined') {
      resolve('');
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        const compressed = drawResizedCanvas(img, maxDim, quality);
        resolve(compressed.length < 95000 ? compressed : drawResizedCanvas(img, 500, 0.58));
      } catch {
        resolve('');
      }
    };
    img.onerror = () => resolve('');
    img.src = dataUrl;
  });
}

/**
 * Converts a Base64 data URL to a binary Blob
 */
export function dataUrlToBlob(dataUrl, defaultMime = 'application/octet-stream') {
  if (!dataUrl) return null;
  if (dataUrl.startsWith('blob:')) {
    return dataUrl;
  }

  try {
    const parts = dataUrl.split(';base64,');
    let contentType = defaultMime;
    let byteCharacters = '';

    if (parts.length === 2) {
      contentType = parts[0].split(':')[1] || defaultMime;
      byteCharacters = window.atob(parts[1]);
    } else {
      byteCharacters = window.atob(dataUrl);
    }

    const len = byteCharacters.length;
    const byteArray = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      byteArray[i] = byteCharacters.charCodeAt(i);
    }
    return new Blob([byteArray], { type: contentType });
  } catch (err) {
    console.error('Error converting dataUrl to Blob:', err);
    return new Blob([dataUrl], { type: defaultMime });
  }
}

/**
 * Fast file/image upload to Firestore.
 * Images are automatically compressed client-side so 99% upload in a single Firestore write (<0.5s).
 */
export async function uploadFileToFirestore(file, options = {}) {
  const {
    category = 'general',
    onProgress = () => {},
    metadata = {},
    skipImageCompression = false
  } = options;

  if (!file) throw new Error('لم يتم تحديد أي ملف للرفع');

  const MAX_FILE_SIZE = 30 * 1024 * 1024;
  if (file.size > MAX_FILE_SIZE) {
    throw new Error('حجم الملف كبير جداً. الحد الأقصى المسموح به هو 30 ميجابايت.');
  }

  onProgress(10);

  const isCompressibleImage =
    !skipImageCompression &&
    file.type &&
    file.type.startsWith('image/') &&
    !file.type.includes('svg') &&
    !file.type.includes('gif');

  let dataUrl = '';
  let thumbDataUrl = '';
  let mimeType =
    file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream');

  if (isCompressibleImage) {
    const compressed = await compressImageFile(file, 1400, 0.82);
    if (compressed?.fullDataUrl) {
      dataUrl = compressed.fullDataUrl;
      thumbDataUrl = compressed.thumbDataUrl || compressed.fullDataUrl;
      mimeType = 'image/jpeg';
    }
  }

  if (!dataUrl) {
    dataUrl = await readFileAsDataUrl(file);
    if (file.type?.startsWith('image/')) {
      thumbDataUrl = dataUrl.length <= 95000 ? dataUrl : await createImageThumbnail(dataUrl);
    }
  }

  onProgress(40);

  const fileId = `${category}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  const mainDocRef = doc(db, 'system_files', fileId);

  // Fast single-document inline storage (eliminates multi-chunk latency)
  if (dataUrl.length <= INLINE_SIZE_LIMIT) {
    const docPayload = {
      id: fileId,
      name: file.name,
      fileName: file.name,
      size: file.size,
      type: mimeType,
      category,
      totalChunks: 1,
      isChunked: false,
      inlineData: dataUrl,
      createdAt: new Date().toISOString(),
      ...metadata
    };
    await setDoc(mainDocRef, docPayload);

    // Pre-populate in-memory cache immediately so preview/download is 0ms
    const blob = dataUrlToBlob(dataUrl, mimeType);
    const blobUrl = URL.createObjectURL(blob);
    setCachedFile(fileId, { ...docPayload, blob, blobUrl, dataUrl });

    onProgress(100);

    return {
      fileId,
      id: fileId,
      name: file.name,
      fileName: file.name,
      size: file.size,
      type: mimeType,
      url: `#/file-viewer?id=${fileId}`,
      dataUrl,
      thumbDataUrl: thumbDataUrl || dataUrl
    };
  }

  // Chunked upload for large PDFs/documents
  const totalChunks = Math.ceil(dataUrl.length / CHUNK_SIZE);

  await setDoc(mainDocRef, {
    id: fileId,
    name: file.name,
    fileName: file.name,
    size: file.size,
    type: mimeType,
    category,
    totalChunks,
    isChunked: true,
    createdAt: new Date().toISOString(),
    ...metadata
  });

  onProgress(50);

  const BATCH_SIZE = 8;
  for (let i = 0; i < totalChunks; i += BATCH_SIZE) {
    const batchPromises = [];
    for (let j = i; j < Math.min(i + BATCH_SIZE, totalChunks); j++) {
      const chunkStr = dataUrl.substring(j * CHUNK_SIZE, (j + 1) * CHUNK_SIZE);
      const chunkDocRef = doc(db, `system_files/${fileId}/chunks`, `chunk_${j}`);
      batchPromises.push(setDoc(chunkDocRef, { index: j, data: chunkStr }));
    }
    await Promise.all(batchPromises);
    onProgress(Math.min(95, Math.round(50 + ((i + BATCH_SIZE) / totalChunks) * 45)));
  }

  onProgress(100);

  return {
    fileId,
    id: fileId,
    name: file.name,
    fileName: file.name,
    size: file.size,
    type: mimeType,
    url: `#/file-viewer?id=${fileId}`,
    dataUrl,
    thumbDataUrl: thumbDataUrl || ''
  };
}

/**
 * Retrieves file metadata and data with in-memory caching & concurrent fetch deduplication.
 */
export async function getFileData(fileId) {
  if (!fileId) throw new Error('معرف الملف غير صحيح');

  if (fileDataCache.has(fileId)) {
    return fileDataCache.get(fileId);
  }

  if (pendingFileFetches.has(fileId)) {
    return pendingFileFetches.get(fileId);
  }

  const fetchPromise = (async () => {
    let metaSnap = await getDoc(doc(db, 'system_files', fileId));
    let isLegacyExcellence = false;

    if (!metaSnap.exists()) {
      metaSnap = await getDoc(doc(db, 'excellence_files', fileId));
      if (metaSnap.exists()) {
        isLegacyExcellence = true;
      } else {
        throw new Error('لم يتم العثور على الملف المطلوب أو ربما تم حذفه');
      }
    }

    const meta = metaSnap.data();

    if (meta.inlineData) {
      const blob = dataUrlToBlob(meta.inlineData, meta.type || 'application/pdf');
      const blobUrl = URL.createObjectURL(blob);
      const result = {
        ...meta,
        blob,
        blobUrl,
        dataUrl: meta.inlineData
      };
      setCachedFile(fileId, result);
      return result;
    }

    const collectionPath = isLegacyExcellence
      ? `excellence_files/${fileId}/chunks`
      : `system_files/${fileId}/chunks`;

    const chunksRef = collection(db, collectionPath);
    const q = query(chunksRef, orderBy('index'));
    const snap = await getDocs(q);

    let fullData = '';
    snap.forEach((docSnap) => {
      fullData += docSnap.data().data || '';
    });

    if (!fullData && meta.attachmentBase64) {
      fullData = meta.attachmentBase64;
    }

    if (!fullData) {
      throw new Error('بيانات الملف فارغة أو غير مكتملة');
    }

    const mimeType =
      meta.type ||
      meta.mimeType ||
      (meta.name?.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream');
    const blob = dataUrlToBlob(fullData, mimeType);
    const blobUrl = URL.createObjectURL(blob);

    const result = {
      ...meta,
      blob,
      blobUrl,
      dataUrl: fullData
    };
    setCachedFile(fileId, result);
    return result;
  })();

  pendingFileFetches.set(fileId, fetchPromise);
  try {
    return await fetchPromise;
  } finally {
    pendingFileFetches.delete(fileId);
  }
}

/**
 * Universal download helper that handles fileId, hash URLs, external URLs, and Data URLs
 */
export async function downloadFile(fileIdOrUrl, fileName = 'document.pdf') {
  try {
    let resolvedBlobUrl = null;
    let resolvedName = fileName;

    if (typeof fileIdOrUrl === 'string') {
      if (fileIdOrUrl.startsWith('http://') || fileIdOrUrl.startsWith('https://')) {
        const match = fileIdOrUrl.match(/id=([^&]+)/);
        if (match) {
          const fileData = await getFileData(match[1]);
          resolvedBlobUrl = fileData.blobUrl;
          resolvedName = fileData.name || fileData.fileName || fileName;
        } else {
          window.open(fileIdOrUrl, '_blank');
          return;
        }
      } else if (fileIdOrUrl.includes('#/file-viewer?id=')) {
        const match = fileIdOrUrl.match(/id=([^&]+)/);
        if (match) {
          const fileData = await getFileData(match[1]);
          resolvedBlobUrl = fileData.blobUrl;
          resolvedName = fileData.name || fileData.fileName || fileName;
        }
      } else if (fileIdOrUrl.startsWith('data:')) {
        const blob = dataUrlToBlob(fileIdOrUrl);
        resolvedBlobUrl = URL.createObjectURL(blob);
      } else {
        const fileData = await getFileData(fileIdOrUrl);
        resolvedBlobUrl = fileData.blobUrl;
        resolvedName = fileData.name || fileData.fileName || fileName;
      }
    } else if (fileIdOrUrl && fileIdOrUrl.fileId) {
      const fileData = await getFileData(fileIdOrUrl.fileId);
      resolvedBlobUrl = fileData.blobUrl;
      resolvedName = fileData.name || fileData.fileName || fileName;
    }

    if (!resolvedBlobUrl) {
      throw new Error('تعذر إيجاد رابط التحميل');
    }

    const a = document.createElement('a');
    a.href = resolvedBlobUrl;
    a.download = resolvedName;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
    }, 150);
  } catch (err) {
    console.error('Download error:', err);
    alert('حدث خطأ أثناء تحميل الملف: ' + err.message);
  }
}
