import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebase';
import { collection, onSnapshot } from 'firebase/firestore';
import { excellenceData, SCHOOL_NAME, getDomainTheme } from '../data/excellenceData';
import SchoolExcellenceDashboard from './SchoolExcellenceDashboard';
import AchievementPortfolioPage from './AchievementPortfolioPage';
import ManageTeachers from '../components/ManageTeachers';
import ManageStudents from '../components/ManageStudents';
import ManageStaff from './ManageStaff';
import ExcellenceSurveyModal from '../components/ExcellenceSurveyModal';
import ExcellenceSurveyManager from '../components/ExcellenceSurveyManager';
import StudentExcellenceFile from '../components/StudentExcellenceFile';
import StudentRemedialPlans from '../components/StudentRemedialPlans';
import {
  Award,
  ClipboardList,
  ClipboardCheck,
  LogOut,
  Building2,
  UserCheck,
  Sparkles,
  CheckCircle2,
  Layers,
  Users,
  Briefcase,
  GraduationCap
} from 'lucide-react';

const ROLE_LABELS = {
  superadmin: 'الماستر العام',
  admin: 'مدير المدرسة',
  teacher: 'معلم',
  staff: 'وكيل / كادر إداري',
  supervisor: 'مشرف تربوي',
  parent: 'ولي أمر',
  student: 'طالب'
};

export default function ExcellencePortal() {
  const { userData, userRole, logout } = useAuth();
  const navigate = useNavigate();

  const isAdmin = userRole === 'admin' || userRole === 'superadmin';
  const isParentOrStudent = userRole === 'parent' || userRole === 'student';

  // Strictly ONLY: 'indicators' | 'management' | 'portfolios' | 'remedial' | 'survey_admin' | 'survey'
  const [activeSection, setActiveSection] = useState('indicators');
  const [managementSubTab, setManagementSubTab] = useState('teachers'); // 'teachers' | 'staff' | 'students'
  const [portfoliosSubTab, setPortfoliosSubTab] = useState('electronic'); // 'electronic' | 'student_excellence'
  const [remedialStudentTarget, setRemedialStudentTarget] = useState(null);
  const [familyTab, setFamilyTab] = useState(() => (userRole === 'student' ? 'student_file' : 'survey'));
  const [showSurveyModal, setShowSurveyModal] = useState(false);

  // School switcher for SuperAdmin
  const [schoolsList, setSchoolsList] = useState([]);
  const [selectedSchoolId, setSelectedSchoolId] = useState(() => {
    if (userData?.schoolId && userData.schoolId !== 'ALL') return userData.schoolId;
    return 'default_school_1';
  });

  useEffect(() => {
    if (userRole !== 'superadmin') return;
    const unsub = onSnapshot(collection(db, 'schools'), (snap) => {
      const list = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
      setSchoolsList(list);
      if (list.length > 0) {
        setSelectedSchoolId((prev) => {
          if (prev && prev !== 'default_school_1') return prev;
          const hasDefault = list.some((s) => s.id === 'default_school_1');
          return hasDefault ? prev : list[0].id;
        });
      }
    });
    return () => unsub();
  }, [userRole]);

  const activeSchoolId = useMemo(() => {
    if (userRole === 'superadmin') return selectedSchoolId || 'default_school_1';
    return userData?.schoolId || 'default_school_1';
  }, [userRole, selectedSchoolId, userData]);

  const activeSchoolName = useMemo(() => {
    if (userRole === 'superadmin' && schoolsList.length > 0) {
      const found = schoolsList.find((s) => s.id === activeSchoolId);
      if (found?.name) return found.name;
    }
    if (userData?.schoolName && userData.schoolId !== 'ALL') {
      return userData.schoolName;
    }
    return SCHOOL_NAME;
  }, [userRole, schoolsList, activeSchoolId, userData]);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const navButtonStyle = (isActive) => ({
    padding: '8px 14px',
    borderRadius: '10px',
    border: 'none',
    cursor: 'pointer',
    fontFamily: 'inherit',
    fontWeight: 700,
    fontSize: '0.86rem',
    display: 'flex',
    alignItems: 'center',
    gap: '7px',
    whiteSpace: 'nowrap',
    background: isActive ? 'var(--color-primary-dark)' : 'transparent',
    color: isActive ? '#ffffff' : 'var(--color-text-main)',
    transition: 'all 0.15s ease'
  });

  return (
    <div dir="rtl" className="excellence-shell" style={{ fontFamily: "'Cairo', sans-serif" }}>
      {/* Clean Standalone Top Navigation Bar (ZERO other platform modules) */}
      <header
        className="no-print"
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 40,
          background: 'rgba(255, 255, 255, 0.92)',
          backdropFilter: 'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
          borderBottom: '1px solid rgba(99, 178, 198, 0.25)',
          boxShadow: '0 4px 20px rgba(15, 23, 42, 0.05)'
        }}
      >
        <div
          style={{
            maxWidth: '1440px',
            margin: '0 auto',
            padding: '12px 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px'
          }}
        >
          {/* Brand Identity */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <img
              src={`${import.meta.env.BASE_URL}logo.webp`}
              alt="شعار المدارس المتقدمة"
              width="44"
              height="44"
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = `${import.meta.env.BASE_URL}default_logo.png`;
              }}
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                objectFit: 'contain',
                background: '#fff',
                border: '1px solid rgba(99, 178, 198, 0.3)',
                padding: '3px'
              }}
            />
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--color-primary-dark)', lineHeight: 1.2 }}>
                شركة المدارس المتقدمة
              </div>
              <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '2px' }}>
                بوابة ملفات التميز المدرسي
              </div>
            </div>
          </div>

          {/* Focused Navigation */}
          {isParentOrStudent ? (
            <nav style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', background: 'rgba(99, 178, 198, 0.08)', padding: '5px', borderRadius: '14px', border: '1px solid rgba(99, 178, 198, 0.2)' }}>
              {(userRole === 'student' || userData?.studentNationalId) && (
                <>
                  <button
                    type="button"
                    onClick={() => setFamilyTab('student_file')}
                    style={navButtonStyle(familyTab === 'student_file')}
                  >
                    <GraduationCap size={16} />
                    <span>{userRole === 'student' ? 'ملف تميزي وإنجازي' : 'ملف تميز الطالب'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFamilyTab('remedial')}
                    style={navButtonStyle(familyTab === 'remedial')}
                  >
                    <ClipboardCheck size={16} />
                    <span>{userRole === 'student' ? 'خطتي العلاجية' : 'الخطة العلاجية'}</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setFamilyTab('survey')}
                style={navButtonStyle(familyTab === 'survey')}
              >
                <ClipboardList size={16} />
                <span>الاستبيانات</span>
              </button>
            </nav>
          ) : (
            <nav style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', background: 'rgba(99, 178, 198, 0.08)', padding: '5px', borderRadius: '14px', border: '1px solid rgba(99, 178, 198, 0.2)' }}>
              <button
                type="button"
                onClick={() => setActiveSection('indicators')}
                style={navButtonStyle(activeSection === 'indicators')}
              >
                <Award size={16} />
                <span>خطة التميز</span>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setActiveSection('management')}
                  style={navButtonStyle(activeSection === 'management')}
                >
                  <Users size={16} />
                  <span>المعلمون والكادر والطلاب</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setActiveSection('portfolios')}
                style={navButtonStyle(activeSection === 'portfolios')}
              >
                <Briefcase size={16} />
                <span>ملفات الإنجاز</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setRemedialStudentTarget(null);
                  setActiveSection('remedial');
                }}
                style={navButtonStyle(activeSection === 'remedial')}
              >
                <ClipboardCheck size={16} />
                <span>الخطط العلاجية</span>
              </button>

              {isAdmin ? (
                <button
                  type="button"
                  onClick={() => setActiveSection('survey_admin')}
                  style={navButtonStyle(activeSection === 'survey_admin')}
                >
                  <ClipboardList size={16} />
                  <span>الاستبيانات</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveSection('survey')}
                  style={navButtonStyle(activeSection === 'survey')}
                >
                  <ClipboardList size={16} />
                  <span>الاستبيانات</span>
                </button>
              )}
            </nav>
          )}

          {/* User Info & Controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {userRole === 'superadmin' && schoolsList.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '5px 10px' }}>
                <Building2 size={16} color="var(--color-primary-dark)" />
                <select
                  value={activeSchoolId}
                  onChange={(e) => setSelectedSchoolId(e.target.value)}
                  style={{ border: 'none', background: 'transparent', fontFamily: 'inherit', fontWeight: 700, fontSize: '0.82rem', color: '#0f172a', cursor: 'pointer' }}
                >
                  {schoolsList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'rgba(99, 178, 198, 0.1)', border: '1px solid rgba(99, 178, 198, 0.25)', padding: '6px 12px', borderRadius: '12px' }}>
              <UserCheck size={16} color="var(--color-primary-dark)" />
              <div style={{ fontSize: '0.82rem', lineHeight: 1.2 }}>
                <strong style={{ color: '#0f172a', display: 'block' }}>{userData?.name || 'مستخدم'}</strong>
                <span style={{ color: 'var(--color-primary-dark)', fontSize: '0.72rem', fontWeight: 700 }}>
                  {ROLE_LABELS[userRole] || userRole}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              style={{
                background: 'rgba(229, 62, 62, 0.08)',
                color: '#dc2626',
                border: '1px solid rgba(229, 62, 62, 0.25)',
                padding: '8px 12px',
                borderRadius: '10px',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontWeight: 700,
                fontSize: '0.82rem',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <LogOut size={15} />
              <span>خروج</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="excellence-container" style={{ flex: 1 }}>
        {isParentOrStudent ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', maxWidth: '1120px', margin: '0 auto' }}>
            <div
              className="glass-panel"
              style={{
                padding: '28px',
                background: 'linear-gradient(135deg, rgba(255,255,255,0.95), rgba(240, 249, 255, 0.92))',
                border: '1px solid rgba(99, 178, 198, 0.35)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '20px'
              }}
            >
              <div style={{ flex: '1 1 420px' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'rgba(99, 178, 198, 0.14)', color: 'var(--color-primary-dark)', padding: '5px 12px', borderRadius: '999px', fontSize: '0.8rem', fontWeight: 800, marginBottom: '12px' }}>
                  <Sparkles size={15} />
                  <span>بوابة التميز المدرسي — {userRole === 'student' ? 'الطالب' : 'ولي الأمر'}</span>
                </div>
                <h1 style={{ margin: '0 0 8px 0', fontSize: '1.55rem', color: 'var(--color-primary-dark)' }}>
                  أهلاً بك، {userData?.name || (userRole === 'student' ? 'طالبنا المتميز' : 'ولي الأمر الكريم')}
                </h1>
                <p style={{ margin: 0, fontSize: '0.95rem', color: '#475569', lineHeight: 1.7 }}>
                  {userRole === 'student'
                    ? 'يمكنك هنا توثيق إنجازاتك وشهاداتك في ملف التميز والإنجاز الطلابي والمشاركة في استبيان التميز المدرسي.'
                    : 'مشاركتك في استبيان التميز المدرسي تساعد إدارة المدرسة على تطوير جودة التعليم والبيئة المدرسية.'}
                </p>
              </div>

              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                {(userRole === 'student' || userData?.studentNationalId) && (
                  <button
                    type="button"
                    onClick={() => setFamilyTab('student_file')}
                    className={familyTab === 'student_file' ? 'btn btn-primary' : 'btn btn-secondary'}
                    style={{ borderRadius: '14px' }}
                  >
                    <GraduationCap size={20} />
                    <span>{userRole === 'student' ? 'ملف تميزي وإنجازي' : 'ملف تميز الطالب'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowSurveyModal(true)}
                  className="btn btn-primary"
                  style={{
                    borderRadius: '14px',
                    boxShadow: '0 10px 25px rgba(74, 147, 166, 0.28)'
                  }}
                >
                  <ClipboardList size={20} />
                  <span>الاستبيانات</span>
                </button>
              </div>
            </div>

            {familyTab === 'student_file' && (userRole === 'student' || userData?.studentNationalId) ? (
              <StudentExcellenceFile
                schoolId={activeSchoolId}
                schoolName={activeSchoolName}
                userData={userData}
                userRole={userRole}
                readOnly={userRole === 'parent'}
              />
            ) : familyTab === 'remedial' && (userRole === 'student' || userData?.studentNationalId) ? (
              <StudentRemedialPlans
                schoolId={activeSchoolId}
                schoolName={activeSchoolName}
                userData={userData}
                userRole={userRole}
                readOnly={true}
              />
            ) : (
              <>
                <ExcellenceSurveyModal
                  schoolId={activeSchoolId}
                  schoolName={activeSchoolName}
                  userData={userData}
                  userRole={userRole}
                  inline={true}
                />

                <div className="glass-panel" style={{ padding: '24px 28px', background: 'rgba(255,255,255,0.88)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
                    <Layers size={20} color="var(--color-primary-dark)" />
                    <h2 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--color-primary-dark)' }}>
                      مجالات التميز المدرسي المعتمدة في {activeSchoolName}
                    </h2>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
                    {excellenceData.map((domain) => {
                      const theme = getDomainTheme(domain.id);
                      return (
                      <div
                        key={domain.id}
                        style={{
                          background: theme.bgLight,
                          border: `1.5px solid ${theme.border}`,
                          borderRight: `5px solid ${theme.primary}`,
                          borderRadius: '14px',
                          padding: '16px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '8px'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: theme.text, fontWeight: 800, fontSize: '0.94rem' }}>
                          <CheckCircle2 size={17} color={theme.primary} />
                          <span>{domain.title}</span>
                        </div>
                        <p style={{ margin: 0, fontSize: '0.83rem', color: '#475569', lineHeight: 1.6 }}>
                          {domain.description}
                        </p>
                      </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {showSurveyModal && (
              <ExcellenceSurveyModal
                schoolId={activeSchoolId}
                schoolName={activeSchoolName}
                userData={userData}
                userRole={userRole}
                inline={false}
                onClose={() => setShowSurveyModal(false)}
              />
            )}
          </div>
        ) : activeSection === 'management' && isAdmin ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div
              className="glass-panel"
              style={{
                padding: '14px 20px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Users size={22} color="var(--color-primary-dark)" />
                <div>
                  <strong style={{ color: 'var(--color-primary-dark)', fontSize: '1.05rem', display: 'block' }}>
                    إدارة المعلمين والكادر الإداري والطلاب
                  </strong>
                  <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                    إضافة وتعديل وحذف المعلمين والكادر الإداري والطلاب وتعيين صلاحيات التميز
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => setManagementSubTab('teachers')}
                  className={managementSubTab === 'teachers' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                >
                  <Users size={16} />
                  <span>المعلمون وصلاحيات التميز</span>
                </button>
                <button
                  type="button"
                  onClick={() => setManagementSubTab('staff')}
                  className={managementSubTab === 'staff' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                >
                  <Briefcase size={16} />
                  <span>الكادر الإداري</span>
                </button>
                <button
                  type="button"
                  onClick={() => setManagementSubTab('students')}
                  className={managementSubTab === 'students' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                >
                  <GraduationCap size={16} />
                  <span>إدارة الطلاب</span>
                </button>
              </div>
            </div>

            {managementSubTab === 'teachers' ? (
              <ManageTeachers schoolId={activeSchoolId} showExcellencePermissions={true} excellenceOnly={true} />
            ) : managementSubTab === 'staff' ? (
              <ManageStaff schoolId={activeSchoolId} excellenceOnly={true} />
            ) : (
              <ManageStudents
                schoolId={activeSchoolId}
                onOpenStudentExcellence={() => {
                  setActiveSection('portfolios');
                  setPortfoliosSubTab('student_excellence');
                }}
                onOpenRemedialPlan={(stu) => {
                  setRemedialStudentTarget(stu);
                  setActiveSection('remedial');
                }}
              />
            )}
          </div>
        ) : activeSection === 'remedial' ? (
          <StudentRemedialPlans
            schoolId={activeSchoolId}
            schoolName={activeSchoolName}
            userData={userData}
            userRole={userRole}
            initialStudent={remedialStudentTarget}
          />
        ) : activeSection === 'portfolios' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div
              className="glass-panel"
              style={{
                padding: '14px 20px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Briefcase size={22} color="var(--color-primary-dark)" />
                <div>
                  <strong style={{ color: 'var(--color-primary-dark)', fontSize: '1.05rem', display: 'block' }}>
                    ملفات الإنجاز والتميز
                  </strong>
                  <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                    ملفات الإنجاز الإلكترونية للمعلمين والطلاب وشواهد تميز الطلاب
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => setPortfoliosSubTab('electronic')}
                  className={portfoliosSubTab === 'electronic' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                >
                  <Briefcase size={16} />
                  <span>{isAdmin ? 'ملفات الإنجاز (معلمون وطلاب)' : 'ملف إنجازي'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPortfoliosSubTab('student_excellence')}
                  className={portfoliosSubTab === 'student_excellence' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                >
                  <GraduationCap size={16} />
                  <span>ملف تميز الطلاب وشواهدهم</span>
                </button>
              </div>
            </div>

            {portfoliosSubTab === 'student_excellence' ? (
              <StudentExcellenceFile
                schoolId={activeSchoolId}
                schoolName={activeSchoolName}
                userData={userData}
                userRole={userRole}
              />
            ) : (
              <AchievementPortfolioPage overrideSchoolId={activeSchoolId} />
            )}
          </div>
        ) : activeSection === 'survey_admin' && isAdmin ? (
          <ExcellenceSurveyManager
            schoolId={activeSchoolId}
            schoolName={activeSchoolName}
            userData={userData}
            userRole={userRole}
          />
        ) : activeSection === 'survey' && !isAdmin ? (
          <ExcellenceSurveyModal
            schoolId={activeSchoolId}
            schoolName={activeSchoolName}
            userData={userData}
            userRole={userRole}
            inline={true}
          />
        ) : (
          <SchoolExcellenceDashboard
            overrideSchoolId={activeSchoolId}
            overrideSchoolName={activeSchoolName}
            isStandalone={true}
          />
        )}
      </main>
    </div>
  );
}
