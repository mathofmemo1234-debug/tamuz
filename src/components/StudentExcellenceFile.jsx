import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { db } from '../firebase';
import {
  collection,
  query,
  where,
  onSnapshot,
  setDoc,
  doc,
  deleteDoc
} from 'firebase/firestore';
import { downloadFile } from '../utils/fileStorageService';
import EvidenceMediaPicker from './EvidenceMediaPicker';
import AchievementPortfolioPage from '../pages/AchievementPortfolioPage';
import {
  Award,
  Plus,
  Search,
  FileText,
  Trash2,
  Edit3,
  Printer,
  ExternalLink,
  Save,
  GraduationCap,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  Image as ImageIcon,
  Briefcase
} from 'lucide-react';

const STUDENT_EXCELLENCE_CATEGORIES = [
  'تفوق دراسي وشهادات شكر',
  'مسابقة وأولمبياد وطني',
  'مشروع علمي وابتكار STEM',
  'موهبة وإبداع ومهارات',
  'عمل تطوعي ومبادرات',
  'نشاط مدرسي وإذاعة'
];

export default function StudentExcellenceFile({
  schoolId = 'default_school_1',
  schoolName = 'المدارس المتقدمة للتعلم الذكي',
  userData = {},
  userRole = 'student',
  readOnly = false
}) {
  const isStaffOrAdmin = ['admin', 'superadmin', 'teacher', 'staff', 'supervisor'].includes(userRole);
  const isStudentSelf = userRole === 'student';
  const isParentView = userRole === 'parent';

  const [studentsList, setStudentsList] = useState([]);
  const [selectedStudent, setSelectedStudent] = useState(() => {
    if (isStudentSelf) {
      return {
        id: userData?.id || userData?.nationalId,
        nationalId: String(userData?.nationalId || userData?.id || ''),
        name: userData?.name || 'طالب',
        class: userData?.class || userData?.className || '',
        schoolId
      };
    }
    if (isParentView && userData?.studentNationalId) {
      return {
        id: userData.studentNationalId,
        nationalId: String(userData.studentNationalId),
        name: userData.studentName || `طالب (${userData.studentNationalId})`,
        class: userData.studentClass || '',
        schoolId
      };
    }
    return null;
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState('');

  // All student excellence items for schoolId grouped by studentNationalId
  const [allStudentEvidences, setAllStudentEvidences] = useState([]);

  // Sub-mode when a student is active: 'evidences' | 'portfolio'
  const [studentViewTab, setStudentViewTab] = useState('evidences');

  // Add/Edit form state
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(STUDENT_EXCELLENCE_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [docDate, setDocDate] = useState(new Date().toISOString().split('T')[0]);
  const [linkUrl, setLinkUrl] = useState('');
  const [files, setFiles] = useState([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [showPrintPreview, setShowPrintPreview] = useState(false);

  // Sync student self/parent target if userData loads asynchronously
  useEffect(() => {
    if (isStudentSelf && userData) {
      setSelectedStudent({
        id: userData.id || userData.nationalId,
        nationalId: String(userData.nationalId || userData.id || ''),
        name: userData.name || 'طالب',
        class: userData.class || userData.className || '',
        schoolId
      });
    } else if (isParentView && userData?.studentNationalId) {
      setSelectedStudent({
        id: userData.studentNationalId,
        nationalId: String(userData.studentNationalId),
        name: userData.studentName || `طالب (${userData.studentNationalId})`,
        class: userData.studentClass || '',
        schoolId
      });
    }
  }, [isStudentSelf, isParentView, userData, schoolId]);

  // Fetch students list for Admin/Teacher/Staff
  useEffect(() => {
    if (!isStaffOrAdmin || !schoolId || schoolId === 'ALL') return;
    const q = query(collection(db, 'students'), where('schoolId', '==', schoolId));
    const unsub = onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ar'));
      setStudentsList(list);
    });
    return () => unsub();
  }, [isStaffOrAdmin, schoolId]);

  // Listen to student_excellence_files for schoolId
  useEffect(() => {
    if (!schoolId || schoolId === 'ALL') return;
    const q = query(collection(db, 'student_excellence_files'), where('schoolId', '==', schoolId));
    const unsub = onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) =>
        String(b.docDate || b.createdAt || '').localeCompare(String(a.docDate || a.createdAt || ''))
      );
      setAllStudentEvidences(list);
    });
    return () => unsub();
  }, [schoolId]);

  const evidenceCountByStudent = useMemo(() => {
    const counts = {};
    allStudentEvidences.forEach((ev) => {
      const key = String(ev.studentNationalId || ev.studentId || '').trim();
      if (key) counts[key] = (counts[key] || 0) + 1;
    });
    return counts;
  }, [allStudentEvidences]);

  const activeStudentEvidences = useMemo(() => {
    if (!selectedStudent) return [];
    const targetNid = String(selectedStudent.nationalId || selectedStudent.id || '').trim();
    return allStudentEvidences.filter(
      (ev) =>
        String(ev.studentNationalId || '').trim() === targetNid ||
        String(ev.studentId || '').trim() === String(selectedStudent.id || '').trim()
    );
  }, [allStudentEvidences, selectedStudent]);

  const availableClasses = useMemo(() => {
    return Array.from(
      new Set(studentsList.map((s) => s.class || s.className).filter(Boolean))
    );
  }, [studentsList]);

  const filteredStudents = useMemo(() => {
    return studentsList.filter((s) => {
      const cls = s.class || s.className || '';
      if (classFilter && cls !== classFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          String(s.name || '').toLowerCase().includes(q) ||
          String(s.nationalId || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [studentsList, classFilter, searchQuery]);

  const canEdit = !readOnly && (isStudentSelf || isStaffOrAdmin);

  const resetForm = () => {
    setEditingItem(null);
    setTitle('');
    setCategory(STUDENT_EXCELLENCE_CATEGORIES[0]);
    setDescription('');
    setDocDate(new Date().toISOString().split('T')[0]);
    setLinkUrl('');
    setFiles([]);
    setShowForm(false);
  };

  const handleOpenEdit = (item) => {
    setEditingItem(item);
    setTitle(item.title || '');
    setCategory(item.category || STUDENT_EXCELLENCE_CATEGORIES[0]);
    setDescription(item.description || '');
    setDocDate(item.docDate || new Date().toISOString().split('T')[0]);
    setLinkUrl(item.linkUrl || '');
    setFiles(item.files || []);
    setShowForm(true);
  };

  const handleSaveEvidence = async (e) => {
    e.preventDefault();
    if (!selectedStudent || !canEdit) return;
    if (!title.trim() && !description.trim() && files.length === 0 && !linkUrl.trim()) {
      alert('يرجى إدخال عنوان الإنجاز أو وصفه أو إرفاق ملف واحد على الأقل.');
      return;
    }

    setIsSaving(true);
    const nowIso = new Date().toISOString();
    const stuNid = String(selectedStudent.nationalId || selectedStudent.id || '').trim();
    const docId = editingItem?.id || `stu_exc_${schoolId}_${stuNid}_${Date.now()}`;

    try {
      await setDoc(
        doc(db, 'student_excellence_files', docId),
        {
          id: docId,
          schoolId,
          studentId: selectedStudent.id || stuNid,
          studentNationalId: stuNid,
          studentName: selectedStudent.name || 'طالب',
          studentClass: selectedStudent.class || selectedStudent.className || '',
          title: title.trim() || category,
          category,
          description: description.trim(),
          docDate,
          linkUrl: linkUrl.trim(),
          files,
          addedByName: userData?.name || selectedStudent.name || '',
          addedByRole: userRole,
          createdAt: editingItem?.createdAt || nowIso,
          updatedAt: nowIso
        },
        { merge: true }
      );
      resetForm();
      setSuccessMsg('تم حفظ شاهد التميز في ملف الطالب بنجاح!');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      console.error('Error saving student excellence:', err);
      alert('حدث خطأ أثناء حفظ الشاهد.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteEvidence = async (itemId) => {
    if (!canEdit) return;
    if (!window.confirm('هل أنت متأكد من حذف هذا الشاهد من ملف تميز الطالب؟')) return;
    try {
      await deleteDoc(doc(db, 'student_excellence_files', itemId));
      setSuccessMsg('تم حذف الشاهد بنجاح.');
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      console.error(err);
      alert('تعذر حذف الشاهد.');
    }
  };

  // Directory view for Admin / Teacher / Staff when no student is selected yet
  if (isStaffOrAdmin && !selectedStudent) {
    return (
      <div dir="rtl" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div
          className="glass-panel"
          style={{
            padding: '24px 28px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '16px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                width: '50px',
                height: '50px',
                borderRadius: '14px',
                background: 'linear-gradient(135deg, #0284c7, #0f766e)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <GraduationCap size={26} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.35rem', color: 'var(--color-primary-dark)' }}>
                ملفات التميز للطلاب
              </h2>
              <p style={{ margin: '3px 0 0 0', fontSize: '0.88rem', color: '#64748b' }}>
                {schoolName} • متابعة شواهد تميز الطلاب وإنجازاتهم وشهاداتهم وطباعتها
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative' }}>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث باسم الطالب أو الهوية..."
                style={{
                  padding: '9px 36px 9px 12px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  background: '#fff',
                  minWidth: '230px',
                  fontSize: '0.88rem'
                }}
              />
              <Search size={16} color="#64748b" style={{ position: 'absolute', right: '11px', top: '11px' }} />
            </div>

            {availableClasses.length > 0 && (
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                style={{
                  padding: '9px 12px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  background: '#fff',
                  fontFamily: 'inherit',
                  fontSize: '0.88rem'
                }}
              >
                <option value="">كافة الفصول ({studentsList.length})</option>
                {availableClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {filteredStudents.length === 0 ? (
          <div className="glass-panel" style={{ padding: '44px', textAlign: 'center', color: '#64748b' }}>
            لا يوجد طلاب مطابقون للبحث في هذه المدرسة حالياً.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '14px' }}>
            {filteredStudents.map((stu) => {
              const stuKey = String(stu.nationalId || stu.id || '').trim();
              const evCount = evidenceCountByStudent[stuKey] || 0;
              return (
                <div
                  key={stu.id}
                  className="glass-panel"
                  style={{
                    padding: '18px 20px',
                    background: '#fff',
                    border: '1px solid #e2e8f0',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                    justifyContent: 'space-between'
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '6px' }}>
                      <strong style={{ fontSize: '1rem', color: 'var(--color-primary-dark)' }}>
                        {stu.name}
                      </strong>
                      <span
                        style={{
                          fontSize: '0.74rem',
                          fontWeight: 800,
                          padding: '2px 9px',
                          borderRadius: '999px',
                          background: evCount > 0 ? 'rgba(22, 163, 74, 0.12)' : '#f1f5f9',
                          color: evCount > 0 ? '#15803d' : '#64748b'
                        }}
                      >
                        {evCount} {evCount === 1 ? 'شاهد' : 'شواهد'}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: '#64748b' }}>
                      الصف: <strong>{stu.class || stu.className || 'غير محدد'}</strong> • الهوية: <span dir="ltr">{stu.nationalId}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStudent(stu);
                      setStudentViewTab('evidences');
                    }}
                    className="btn btn-primary btn-sm"
                    style={{ width: '100%' }}
                  >
                    <Award size={16} />
                    <span>فتح ملف تميز الطالب</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (!selectedStudent) {
    return (
      <div className="glass-panel" style={{ padding: '32px', textAlign: 'center', color: '#64748b' }}>
        لا يوجد طالب مرتبط بهذا الحساب حالياً.
      </div>
    );
  }

  const getPrintGridCols = (imgCount) => {
    if (imgCount <= 1) return { cols: 1, height: '240px' };
    if (imgCount === 2) return { cols: 2, height: '185px' };
    if (imgCount === 3) return { cols: 3, height: '150px' };
    if (imgCount === 4) return { cols: 2, height: '170px' };
    if (imgCount <= 6) return { cols: 3, height: '140px' };
    return { cols: 4, height: '120px' };
  };

  return (
    <div dir="rtl" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Student Header Banner */}
      <div
        className="glass-panel"
        style={{
          padding: '22px 26px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '16px',
          background: 'rgba(255,255,255,0.92)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
          {isStaffOrAdmin && (
            <button
              type="button"
              onClick={() => {
                resetForm();
                setSelectedStudent(null);
              }}
              className="btn btn-secondary btn-sm"
            >
              <ArrowRight size={16} />
              <span>قائمة الطلاب</span>
            </button>
          )}
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '14px',
              background: 'linear-gradient(135deg, #0284c7, #0f766e)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <GraduationCap size={26} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.3rem', color: 'var(--color-primary-dark)' }}>
              ملف التميز للطلاب — {selectedStudent.name}
            </h2>
            <p style={{ margin: '2px 0 0 0', fontSize: '0.86rem', color: '#64748b' }}>
              {schoolName} • الصف: {selectedStudent.class || selectedStudent.className || 'غير محدد'} • الشواهد الموثقة: <strong>{activeStudentEvidences.length}</strong>
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setStudentViewTab('evidences')}
            className={studentViewTab === 'evidences' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
          >
            <Award size={16} />
            <span>شواهد التميز ({activeStudentEvidences.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setStudentViewTab('portfolio')}
            className={studentViewTab === 'portfolio' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
          >
            <Briefcase size={16} />
            <span>ملف الإنجاز</span>
          </button>

          {studentViewTab === 'evidences' && (
            <button
              type="button"
              onClick={() => setShowPrintPreview(true)}
              className="btn btn-secondary btn-sm"
            >
              <Printer size={16} />
              <span>طباعة ملف التميز</span>
            </button>
          )}
        </div>
      </div>

      {studentViewTab === 'portfolio' ? (
        <AchievementPortfolioPage targetRole="student" targetUser={selectedStudent} />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {successMsg && (
            <div
              style={{
                background: 'rgba(56, 161, 105, 0.12)',
                border: '1px solid #16a34a',
                color: '#15803d',
                padding: '12px 16px',
                borderRadius: '12px',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              <CheckCircle2 size={18} />
              <span>{successMsg}</span>
            </div>
          )}

          {canEdit && !showForm && (
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setShowForm(true)}
                className="btn btn-primary"
              >
                <Plus size={18} />
                <span>إضافة شاهد تميز / إنجاز جديد</span>
              </button>
            </div>
          )}

          {canEdit && showForm && (
            <form
              onSubmit={handleSaveEvidence}
              className="glass-panel"
              style={{
                padding: '22px 24px',
                background: '#ffffff',
                border: '1.5px solid rgba(99, 178, 198, 0.45)',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <h3 style={{ margin: 0, color: 'var(--color-primary-dark)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Sparkles size={18} />
                  <span>{editingItem ? 'تعديل شاهد تميز الطالب' : 'إضافة شاهد تميز جديد للطالب'}</span>
                </h3>
                <button
                  type="button"
                  onClick={resetForm}
                  style={{ background: '#f1f5f9', border: 'none', padding: '6px 12px', borderRadius: '8px', cursor: 'pointer', fontWeight: 700 }}
                >
                  إلغاء
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>عنوان الشاهد / الإنجاز *</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="مثال: المركز الأول في مسابقة الروبوت"
                    required
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>مجال التميز</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    style={{ width: '100%', padding: '11px 12px', borderRadius: '12px', border: '1px solid #cbd5e1', fontFamily: 'inherit', background: '#fff' }}
                  >
                    {STUDENT_EXCELLENCE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>تاريخ الإنجاز</label>
                  <input
                    type="date"
                    value={docDate}
                    onChange={(e) => setDocDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>تفاصيل الإنجاز والمشاركة</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="صف الإنجاز أو الجائزة أو المشروع المشارك به..."
                  style={{ width: '100%', padding: '12px', borderRadius: '12px', border: '1px solid #cbd5e1', fontFamily: 'inherit', resize: 'vertical' }}
                />
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>رابط خارجي (إن وجد)</label>
                <input
                  type="url"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://..."
                  style={{ direction: 'ltr', textAlign: 'left' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: 700 }}>
                  إدراج صور ورفع ملفات الشهادات / المشاريع (رفع أو لصق مباشر أو رابط صورة)
                </label>
                <EvidenceMediaPicker
                  files={files}
                  onChange={setFiles}
                  category="student_excellence"
                  metadata={{ schoolId, studentNationalId: selectedStudent?.nationalId || '' }}
                  onUploadingChange={setIsUploading}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="btn btn-primary" disabled={isSaving || isUploading}>
                  <Save size={18} />
                  <span>{isSaving ? 'جاري الحفظ...' : 'حفظ الشاهد في ملف الطالب'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Evidences Cards */}
          {activeStudentEvidences.length === 0 ? (
            <div className="glass-panel" style={{ padding: '42px', textAlign: 'center', color: '#64748b' }}>
              <Award size={44} color="var(--color-primary)" style={{ marginBottom: '10px' }} />
              <p style={{ margin: 0, fontSize: '1rem' }}>
                لا توجد شواهد مضافة في ملف تميز الطالب حتى الآن.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {activeStudentEvidences.map((ev, idx) => {
                const evFiles = ev.files || [];
                const imgFiles = evFiles.filter((f) => f.fileType === 'image');
                const docFiles = evFiles.filter((f) => f.fileType !== 'image');

                return (
                  <div
                    key={ev.id}
                    className="glass-panel"
                    style={{
                      padding: '18px 22px',
                      background: '#ffffff',
                      border: '1px solid #cbd5e1',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '12px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ background: 'var(--color-primary-dark)', color: '#fff', fontSize: '0.75rem', fontWeight: 800, padding: '2px 10px', borderRadius: '8px' }}>
                            شاهد #{idx + 1}
                          </span>
                          <strong style={{ fontSize: '1.04rem', color: '#0f172a' }}>{ev.title}</strong>
                          <span style={{ background: 'rgba(99, 178, 198, 0.14)', color: 'var(--color-primary-dark)', fontSize: '0.75rem', fontWeight: 700, padding: '2px 10px', borderRadius: '8px' }}>
                            {ev.category}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '5px' }}>
                          {ev.docDate && <span>التاريخ: <strong>{ev.docDate}</strong></span>}
                          {ev.addedByName && <span> • أضيف بواسطة: <strong>{ev.addedByName}</strong></span>}
                        </div>
                      </div>

                      {canEdit && (
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(ev)}
                            style={{ background: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', padding: '6px 12px', borderRadius: '8px', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                          >
                            <Edit3 size={14} /> تعديل
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteEvidence(ev.id)}
                            style={{ background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', padding: '6px 10px', borderRadius: '8px', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                          >
                            <Trash2 size={14} /> حذف
                          </button>
                        </div>
                      )}
                    </div>

                    {ev.description && (
                      <p style={{ margin: 0, fontSize: '0.9rem', color: '#334155', lineHeight: 1.7, background: '#f8fafc', padding: '10px 14px', borderRadius: '10px', whiteSpace: 'pre-line' }}>
                        {ev.description}
                      </p>
                    )}

                    {ev.linkUrl && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem' }}>
                        <ExternalLink size={15} color="#0284c7" />
                        <a href={ev.linkUrl} target="_blank" rel="noreferrer" style={{ color: '#0284c7', textDecoration: 'underline' }}>
                          {ev.linkUrl}
                        </a>
                      </div>
                    )}

                    {imgFiles.length > 0 && (
                      <div style={{ display: 'grid', gridTemplateColumns: imgFiles.length === 1 ? 'minmax(0, 320px)' : imgFiles.length === 2 ? 'repeat(2, minmax(0, 1fr))' : 'repeat(auto-fill, minmax(160px, 1fr))', gap: '10px' }}>
                        {imgFiles.map((f, fIdx) => (
                          <div key={f.id || fIdx} style={{ border: '1px solid #e2e8f0', borderRadius: '10px', overflow: 'hidden', background: '#f8fafc' }}>
                            {(f.fileData || f.fileUrl) ? (
                              <img src={f.fileData || f.fileUrl} alt={f.fileName} style={{ width: '100%', height: '145px', objectFit: 'cover', display: 'block' }} />
                            ) : (
                              <div style={{ height: '110px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}>
                                <ImageIcon size={26} />
                              </div>
                            )}
                            <div style={{ padding: '6px 8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', borderTop: '1px solid #e2e8f0' }}>
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.fileName}</span>
                              {f.fileUrl && (
                                <button type="button" onClick={() => downloadFile(f.fileUrl, f.fileName)} style={{ background: 'none', border: 'none', color: '#0f766e', fontWeight: 700, cursor: 'pointer' }}>
                                  تحميل
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {docFiles.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        {docFiles.map((f, fIdx) => (
                          <div key={f.id || fIdx} style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'rgba(99, 178, 198, 0.1)', border: '1px solid rgba(99, 178, 198, 0.3)', padding: '6px 12px', borderRadius: '10px', fontSize: '0.82rem' }}>
                            <FileText size={15} color="var(--color-primary-dark)" />
                            <strong>{f.fileName}</strong>
                            {f.fileUrl && (
                              <button type="button" onClick={() => downloadFile(f.fileUrl, f.fileName)} style={{ background: '#0f766e', color: '#fff', border: 'none', padding: '2px 8px', borderRadius: '6px', cursor: 'pointer', fontSize: '0.74rem', fontWeight: 700 }}>
                                تحميل
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Print Preview Modal for Student Excellence File */}
      {showPrintPreview &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="excellence-modal-root"
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.78)',
              zIndex: 99999,
              padding: '16px',
              overflowY: 'auto',
              display: 'flex',
              justifyContent: 'center'
            }}
            dir="rtl"
          >
            <style>{`
              @media print {
                body > *:not(.excellence-modal-root) { display: none !important; }
                .no-print { display: none !important; }
                .excellence-modal-root { position: static !important; padding: 0 !important; background: #fff !important; display: block !important; }
                .avoid-break { break-inside: avoid !important; page-break-inside: avoid !important; }
                @page { size: A4 portrait; margin: 12mm; }
              }
            `}</style>
            <div style={{ width: '210mm', maxWidth: '100%', background: '#fff', borderRadius: '16px', overflow: 'hidden', height: 'fit-content' }}>
              <div className="no-print" style={{ background: '#0f172a', color: '#fff', padding: '14px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>معاينة وطباعة ملف تميز الطالب — {selectedStudent.name}</strong>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button type="button" onClick={() => window.print()} className="btn btn-primary btn-sm">
                    <Printer size={16} /> طباعة (PDF)
                  </button>
                  <button type="button" onClick={() => setShowPrintPreview(false)} className="btn btn-secondary btn-sm">
                    إغلاق
                  </button>
                </div>
              </div>

              <div style={{ padding: '20mm 15mm', fontFamily: "'Cairo', sans-serif", color: '#0f172a' }}>
                <div style={{ textAlign: 'center', borderBottom: '2px solid #0284c7', paddingBottom: '14px', marginBottom: '20px' }}>
                  <h1 style={{ margin: 0, fontSize: '1.35rem', color: '#0369a1' }}>ملف التميز والإنجاز الطلابي</h1>
                  <p style={{ margin: '6px 0 0 0', fontSize: '0.95rem', color: '#334155' }}>
                    {schoolName} • الطالب: <strong>{selectedStudent.name}</strong> • الصف: <strong>{selectedStudent.class || selectedStudent.className || '—'}</strong>
                  </p>
                </div>

                {activeStudentEvidences.length === 0 ? (
                  <p style={{ textAlign: 'center', color: '#64748b' }}>لا توجد شواهد مضافة للطباعة.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    {activeStudentEvidences.map((ev, idx) => {
                      const imgs = (ev.files || []).filter((f) => f.fileType === 'image' && f.fileData);
                      const gridCfg = getPrintGridCols(imgs.length);
                      return (
                        <div key={ev.id} className={imgs.length <= 4 ? 'avoid-break' : undefined} style={{ border: '1px solid #cbd5e1', borderRadius: '8px', padding: '12px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, color: '#0369a1', marginBottom: '6px' }}>
                            <span>{idx + 1}. {ev.title} ({ev.category})</span>
                            <span style={{ fontSize: '0.8rem', color: '#64748b' }}>{ev.docDate}</span>
                          </div>
                          {ev.description && <p style={{ margin: '0 0 8px 0', fontSize: '0.88rem', lineHeight: 1.6 }}>{ev.description}</p>}
                          {imgs.length > 0 && (
                            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${gridCfg.cols}, minmax(0, 1fr))`, gap: '8px' }}>
                              {imgs.map((img, iIdx) => (
                                <div key={img.id || iIdx} className="avoid-break" style={{ border: '1px solid #e2e8f0', borderRadius: '6px', padding: '4px', textAlign: 'center' }}>
                                  <img src={img.fileData} alt={img.fileName} style={{ width: '100%', height: gridCfg.height, objectFit: 'contain' }} />
                                  <div style={{ fontSize: '0.68rem', color: '#475569' }}>{img.fileName}</div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
