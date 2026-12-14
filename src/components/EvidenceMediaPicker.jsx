import React, { useState } from 'react';
import {
  Image as ImageIcon,
  Upload,
  FileText,
  Clipboard,
  Link as LinkIcon,
  X,
  Plus
} from 'lucide-react';
import { uploadFileToFirestore } from '../utils/fileStorageService';

/**
 * Reusable media & evidence picker supporting:
 * - Uploading multiple images from device
 * - Uploading PDFs / Office documents from device
 * - Inserting an image directly via Clipboard paste (Ctrl+V or button)
 * - Inserting an image directly via direct Image URL
 * - Drag-and-drop for images & files
 */
export default function EvidenceMediaPicker({
  files = [],
  onChange,
  category = 'excellence',
  metadata = {},
  onUploadingChange = () => {},
  accentColor = 'var(--color-primary-dark)'
}) {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [imageUrlDraft, setImageUrlDraft] = useState('');
  const [imageTitleDraft, setImageTitleDraft] = useState('');
  const [pasteNotice, setPasteNotice] = useState('');

  const setUploadingState = (val) => {
    setIsUploading(val);
    onUploadingChange(val);
  };

  const processSelectedFiles = async (fileList) => {
    const selectedFiles = Array.from(fileList || []);
    if (selectedFiles.length === 0) return;

    for (const f of selectedFiles) {
      if (f.size > 25 * 1024 * 1024) {
        alert(`الملف "${f.name}" أكبر من 25 ميجابايت.`);
        return;
      }
    }

    setUploadingState(true);
    setUploadProgress(5);
    try {
      const CONCURRENCY = 3;
      const uploadedBatch = new Array(selectedFiles.length);
      const progressPerFile = new Array(selectedFiles.length).fill(0);
      const updateOverallProgress = () => {
        const sum = progressPerFile.reduce((a, b) => a + b, 0);
        setUploadProgress(Math.min(99, Math.max(5, Math.round(sum / selectedFiles.length))));
      };

      for (let start = 0; start < selectedFiles.length; start += CONCURRENCY) {
        const chunk = selectedFiles.slice(start, start + CONCURRENCY);
        await Promise.all(
          chunk.map(async (file, offset) => {
            const idx = start + offset;
            const isImg = file.type.startsWith('image/');

            const result = await uploadFileToFirestore(file, {
              category,
              onProgress: (p) => {
                progressPerFile[idx] = p;
                updateOverallProgress();
              },
              metadata
            });

            progressPerFile[idx] = 100;
            updateOverallProgress();

            const previewData = isImg ? result.thumbDataUrl || result.dataUrl || '' : '';

            uploadedBatch[idx] = {
              id: result.fileId || `f_${Date.now()}_${idx}`,
              fileName: file.name || (isImg ? `صورة_${Date.now()}.png` : 'مرفق'),
              fileUrl: result.url,
              fileData: previewData,
              fileType: isImg
                ? 'image'
                : file.name?.toLowerCase().endsWith('.pdf')
                  ? 'pdf'
                  : 'document'
            };
          })
        );
      }

      onChange([...(files || []), ...uploadedBatch]);
    } catch (err) {
      console.error('Media upload error:', err);
      alert('حدث خطأ أثناء رفع المرفقات: ' + (err.message || ''));
    } finally {
      setUploadingState(false);
      setUploadProgress(0);
    }
  };

  const handleInputChange = async (e) => {
    const selected = e.target.files;
    if (selected && selected.length > 0) {
      await processSelectedFiles(selected);
    }
    e.target.value = '';
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      await processSelectedFiles(e.dataTransfer.files);
    }
  };

  const handlePasteEvent = async (e) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imageFiles = [];
    for (const item of items) {
      if (item.type && item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) {
          const ext = item.type.split('/')[1] || 'png';
          const named = new File([blob], `صورة_ملصقة_${Date.now()}.${ext}`, { type: item.type });
          imageFiles.push(named);
        }
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      await processSelectedFiles(imageFiles);
    }
  };

  const handleClipboardButton = async () => {
    setPasteNotice('');
    try {
      if (!navigator.clipboard || !navigator.clipboard.read) {
        setPasteNotice('اضغط داخل هذا الصندوق ثم استخدم Ctrl + V للصق الصورة مباشرة.');
        return;
      }
      const clipboardItems = await navigator.clipboard.read();
      const imageFiles = [];
      for (const cItem of clipboardItems) {
        const imgType = cItem.types.find((t) => t.startsWith('image/'));
        if (imgType) {
          const blob = await cItem.getType(imgType);
          const ext = imgType.split('/')[1] || 'png';
          imageFiles.push(new File([blob], `صورة_من_الحافظة_${Date.now()}.${ext}`, { type: imgType }));
        }
      }
      if (imageFiles.length > 0) {
        await processSelectedFiles(imageFiles);
      } else {
        setPasteNotice('لا توجد صورة منسوخة في الحافظة حالياً. انسخ أي صورة أو التقط لقطة شاشة ثم أعد المحاولة.');
      }
    } catch {
      setPasteNotice('اضغط داخل هذا الصندوق ثم اضغط Ctrl + V للصق الصورة مباشرة.');
    }
  };

  const handleInsertImageUrl = () => {
    const url = imageUrlDraft.trim();
    if (!url) return;
    if (!/^https?:\/\/|^data:image\//i.test(url)) {
      alert('يرجى إدخال رابط صورة صحيح يبدأ بـ https:// أو http://');
      return;
    }

    const newImg = {
      id: `img_url_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      fileName: imageTitleDraft.trim() || `صورة مدرجة #${(files || []).length + 1}`,
      fileUrl: url,
      fileData: url,
      fileType: 'image',
      isExternalImage: true
    };
    onChange([...(files || []), newImg]);
    setImageUrlDraft('');
    setImageTitleDraft('');
    setShowUrlInput(false);
  };

  const handleRemoveFile = (fileId) => {
    onChange((files || []).filter((f) => f.id !== fileId));
  };

  return (
    <div
      onPaste={handlePasteEvent}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      tabIndex={0}
      style={{
        background: isDragging ? 'rgba(99, 178, 198, 0.1)' : '#ffffff',
        border: isDragging ? `2px dashed ${accentColor}` : '2px dashed rgba(99, 178, 198, 0.45)',
        padding: '16px',
        borderRadius: '14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        outline: 'none',
        transition: 'all 0.2s ease'
      }}
    >
      {/* Action Buttons: Upload Images + Insert Image (Clipboard / URL) + Upload Documents */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <label className="btn btn-primary btn-sm" style={{ cursor: 'pointer', margin: 0 }}>
          <ImageIcon size={16} />
          <span>رفع صور</span>
          <input
            type="file"
            multiple
            onChange={handleInputChange}
            accept="image/*"
            style={{ display: 'none' }}
          />
        </label>

        <button
          type="button"
          onClick={handleClipboardButton}
          className="btn btn-secondary btn-sm"
          title="إدراج صورة منسوخة في الحافظة أو اضغط Ctrl+V"
        >
          <Clipboard size={16} />
          <span>إدراج صورة (لصق)</span>
        </button>

        <button
          type="button"
          onClick={() => setShowUrlInput((prev) => !prev)}
          className="btn btn-secondary btn-sm"
          title="إدراج صورة عبر رابط مباشر"
        >
          <LinkIcon size={16} />
          <span>إدراج صورة برابط</span>
        </button>

        <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer', margin: 0 }}>
          <Upload size={16} />
          <span>رفع ملفات (PDF / Word / PPT)</span>
          <input
            type="file"
            multiple
            onChange={handleInputChange}
            accept="application/pdf,.pdf,.doc,.docx,.ppt,.pptx"
            style={{ display: 'none' }}
          />
        </label>
      </div>

      {/* Inline Insert Image by URL Panel */}
      {showUrlInput && (
        <div
          style={{
            background: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: '12px',
            padding: '12px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '8px',
            alignItems: 'center'
          }}
        >
          <input
            type="url"
            value={imageUrlDraft}
            onChange={(e) => setImageUrlDraft(e.target.value)}
            placeholder="https://example.com/image.jpg"
            style={{ direction: 'ltr', textAlign: 'left', padding: '8px 10px', fontSize: '0.86rem' }}
          />
          <input
            type="text"
            value={imageTitleDraft}
            onChange={(e) => setImageTitleDraft(e.target.value)}
            placeholder="وصف مختصر للصورة (اختياري)"
            style={{ padding: '8px 10px', fontSize: '0.86rem' }}
          />
          <div style={{ display: 'flex', gap: '6px' }}>
            <button type="button" onClick={handleInsertImageUrl} className="btn btn-primary btn-sm">
              <Plus size={15} />
              <span>إدراج الصورة</span>
            </button>
            <button
              type="button"
              onClick={() => setShowUrlInput(false)}
              style={{ background: '#e2e8f0', border: 'none', borderRadius: '8px', padding: '6px 10px', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 700 }}
            >
              إلغاء
            </button>
          </div>
        </div>
      )}

      {/* Status / Helper Hint */}
      {isUploading ? (
        <span style={{ color: accentColor, fontWeight: 'bold', fontSize: '0.86rem' }}>
          جاري معالجة ورفع المرفقات... {uploadProgress}%
        </span>
      ) : (
        <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
          يمكنك رفع عدد غير محدود من الصور والملفات، أو سحبها وإفلاتها هنا، أو لصق لقطة شاشة مباشرة بـ <strong dir="ltr">Ctrl + V</strong> أو إدراج رابط صورة.
        </span>
      )}

      {pasteNotice && (
        <div style={{ fontSize: '0.82rem', color: '#b45309', background: '#fffbeb', border: '1px solid #fde68a', padding: '8px 12px', borderRadius: '8px' }}>
          {pasteNotice}
        </div>
      )}

      {/* Attached Files & Inserted Images Preview Grid */}
      {files && files.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '10px' }}>
          {files.map((f, fIdx) => (
            <div
              key={f.id || fIdx}
              style={{
                border: '1px solid #cbd5e1',
                borderRadius: '10px',
                padding: '8px',
                background: '#f8fafc',
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px'
              }}
            >
              <button
                type="button"
                onClick={() => handleRemoveFile(f.id)}
                title="إزالة المرفق"
                style={{
                  position: 'absolute',
                  top: '4px',
                  left: '4px',
                  background: 'rgba(220, 38, 38, 0.9)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '50%',
                  width: '22px',
                  height: '22px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
              >
                <X size={13} />
              </button>
              {f.fileType === 'image' && (f.fileData || f.fileUrl) ? (
                <img
                  src={f.fileData || f.fileUrl}
                  alt={f.fileName}
                  style={{ width: '100%', height: '90px', objectFit: 'cover', borderRadius: '6px' }}
                />
              ) : (
                <div style={{ height: '70px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: accentColor }}>
                  <FileText size={28} />
                </div>
              )}
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#334155', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {f.fileName}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
