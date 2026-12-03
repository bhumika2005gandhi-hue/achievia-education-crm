import React, { useState } from 'react';
import { Eye, Pencil, Plus, Search } from 'lucide-react';
import { EmptyState, Modal, StatusBadge } from '../components/UI';
import {
  ADMISSION_STAGES,
  ADMISSION_YEARS,
  COURSES,
  formatCurrency,
  formatDate,
  toLocalYMD,
  uid,
} from '../data/seedData';
import { AdmissionStage, CrmDatabase, Student } from '../types/crm';

export function StudentsModule({
  db,
  setDb,
  notify,
  pushActivity,
  globalSearch,
}: {
  db: CrmDatabase;
  setDb: React.Dispatch<React.SetStateAction<CrmDatabase>>;
  notify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
  pushActivity: (
    type: 'lead' | 'student' | 'admission' | 'followup' | 'campaign' | 'fee' | 'user',
    message: string,
    actor?: string
  ) => CrmDatabase['activities'][0];
  globalSearch: string;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [profileStudent, setProfileStudent] = useState<Student | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);

  const counselors = db.users
    .filter((u) => u.role === 'Telecaller' || u.role === 'Manager')
    .map((u) => u.name);

  const emptyStudent: Omit<Student, 'id' | 'joinedDate'> = {
    studentCode: `ACH-2026-${String(db.students.length + 1).padStart(3, '0')}`,
    name: '',
    phone: '',
    email: '',
    city: '',
    enrolledCourse: COURSES[0],
    batchYear: '2026',
    admissionStatus: 'Application Submitted',
    counselor: counselors[0] || 'Priya Nair',
    guardianName: '',
    guardianPhone: '',
  };

  const [form, setForm] = useState<Omit<Student, 'id' | 'joinedDate'>>(emptyStudent);

  function openAdd() {
    setEditingStudent(null);
    setForm({
      ...emptyStudent,
      studentCode: `ACH-2026-${String(db.students.length + 1).padStart(3, '0')}`,
    });
    setModalOpen(true);
  }

  function openEdit(s: Student) {
    setEditingStudent(s);
    const { id: _id, joinedDate: _joinedDate, ...rest } = s;
    setForm(rest);
    setModalOpen(true);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) {
      notify('Student Name and Phone are required.', 'error');
      return;
    }

    if (editingStudent) {
      setDb((prev) => ({
        ...prev,
        students: prev.students.map((s) =>
          s.id === editingStudent.id ? { ...form, id: editingStudent.id, joinedDate: editingStudent.joinedDate } : s
        ),
        activities: [pushActivity('student', `Updated student profile for ${form.name}`), ...prev.activities],
      }));
      notify(`Student profile "${form.name}" updated.`);
    } else {
      const newStu: Student = { ...form, id: uid('stu'), joinedDate: toLocalYMD(new Date()) };
      setDb((prev) => ({
        ...prev,
        students: [newStu, ...prev.students],
        activities: [
          pushActivity('student', `Created student profile ${form.studentCode} · ${form.name}`),
          ...prev.activities,
        ],
      }));
      notify(`Student "${form.name}" added.`);
    }
    setModalOpen(false);
  }

  const q = (search || globalSearch).toLowerCase().trim();
  const filtered = db.students.filter((s) => {
    const matchQ =
      !q ||
      s.name.toLowerCase().includes(q) ||
      s.studentCode.toLowerCase().includes(q) ||
      s.enrolledCourse.toLowerCase().includes(q) ||
      s.phone.toLowerCase().includes(q) ||
      s.city.toLowerCase().includes(q);
    const matchS = statusFilter === 'All' || s.admissionStatus === statusFilter;
    return matchQ && matchS;
  });

  const studentFee = profileStudent
    ? db.fees.find((f) => f.studentName === profileStudent.name)
    : undefined;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-navy-900">Student Management</h2>
          <p className="text-xs text-slate-500">
            Student directory, contact records, enrolled courses, batch years, and admission statuses.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" /> Add Student Profile
        </button>
      </div>

      {/* Search & Filter */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student ID, name, phone, city or course..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-teal-500 focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:ring-2 focus:ring-teal-500 focus:outline-none"
        >
          <option value="All">All Admission Statuses</option>
          {ADMISSION_STAGES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No students found"
          description="Adjust your search query or create a new student profile."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((s) => (
            <div
              key={s.id}
              className="bg-white rounded-xl border border-slate-200 p-5 hover:border-teal-400 transition-colors flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-navy-900 text-teal-300 font-bold flex items-center justify-center text-xs shrink-0">
                      {s.name
                        .split(' ')
                        .map((n) => n[0])
                        .join('')
                        .slice(0, 2)}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-navy-900 truncate">{s.name}</div>
                      <div className="text-xs font-mono text-slate-400 tabular-nums">{s.studentCode}</div>
                    </div>
                  </div>
                  <StatusBadge label={s.admissionStatus} />
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-600">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Course</span>
                    <span className="font-semibold text-navy-900 text-right">{s.enrolledCourse}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Batch Year</span>
                    <span className="font-semibold text-slate-700 tabular-nums">{s.batchYear}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Contact</span>
                    <span className="tabular-nums">{s.phone}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Location</span>
                    <span>{s.city || '—'}</span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setProfileStudent(s)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap"
                >
                  <Eye className="w-4 h-4" /> View Profile
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(s)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-navy-900 whitespace-nowrap"
                >
                  <Pencil className="w-3.5 h-3.5" /> Edit
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Full Profile Modal */}
      <Modal
        open={!!profileStudent}
        onClose={() => setProfileStudent(null)}
        title="Student Profile"
        subtitle={profileStudent?.studentCode}
        size="md"
      >
        {profileStudent && (
          <div className="space-y-5">
            <div className="flex items-center justify-between bg-slate-50 p-4 rounded-lg border border-slate-200">
              <div>
                <h4 className="text-lg font-bold text-navy-900">{profileStudent.name}</h4>
                <p className="text-xs text-slate-600">
                  {profileStudent.enrolledCourse} · Batch {profileStudent.batchYear}
                </p>
              </div>
              <StatusBadge label={profileStudent.admissionStatus} />
            </div>

            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200">
                <h5 className="text-xs font-bold text-slate-700">Student & Guardian Details</h5>
              </div>
              <div className="divide-y divide-slate-100 text-sm">
                <div className="grid grid-cols-[minmax(110px,0.8fr)_minmax(0,1.2fr)] gap-3 px-4 py-3">
                  <span className="text-xs text-slate-500">Student Phone</span>
                  <span className="font-semibold text-slate-800 tabular-nums break-all">{profileStudent.phone || '—'}</span>
                </div>
                <div className="grid grid-cols-[minmax(110px,0.8fr)_minmax(0,1.2fr)] gap-3 px-4 py-3">
                  <span className="text-xs text-slate-500">Email</span>
                  <span className="font-medium text-slate-800 break-all">{profileStudent.email || '—'}</span>
                </div>
                <div className="grid grid-cols-[minmax(110px,0.8fr)_minmax(0,1.2fr)] gap-3 px-4 py-3">
                  <span className="text-xs text-slate-500">City</span>
                  <span className="font-medium text-slate-800">{profileStudent.city || '—'}</span>
                </div>
                <div className="grid grid-cols-[minmax(110px,0.8fr)_minmax(0,1.2fr)] gap-3 px-4 py-3">
                  <span className="text-xs text-slate-500">Counselor</span>
                  <span className="font-medium text-slate-800">{profileStudent.counselor || '—'}</span>
                </div>
              </div>
              <div className="px-4 py-2.5 bg-slate-50 border-y border-slate-200">
                <h5 className="text-xs font-bold text-slate-700">Guardian Details</h5>
              </div>
              <div className="divide-y divide-slate-100 text-sm">
                <div className="grid grid-cols-[minmax(110px,0.8fr)_minmax(0,1.2fr)] gap-3 px-4 py-3">
                  <span className="text-xs text-slate-500">Guardian Name</span>
                  <span className="font-medium text-slate-800 break-words">{profileStudent.guardianName === 'Pending Update' ? 'Not updated yet' : profileStudent.guardianName || '—'}</span>
                </div>
                <div className="grid grid-cols-[minmax(110px,0.8fr)_minmax(0,1.2fr)] gap-3 px-4 py-3">
                  <span className="text-xs text-slate-500">Guardian Phone</span>
                  <span className="font-semibold text-slate-800 tabular-nums break-all">{profileStudent.guardianPhone || '—'}</span>
                </div>
                <div className="grid grid-cols-[minmax(110px,0.8fr)_minmax(0,1.2fr)] gap-3 px-4 py-3">
                  <span className="text-xs text-slate-500">Profile Created</span>
                  <span className="font-medium text-slate-800 tabular-nums">{formatDate(profileStudent.joinedDate)}</span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200">
              <h5 className="text-xs font-bold text-slate-600 mb-3">Fee Account Summary</h5>
              {studentFee ? (
                <div className="grid grid-cols-3 gap-3 text-sm">
                  <div>
                    <span className="text-xs text-slate-400 block">Total Fee</span>
                    <span className="font-bold text-navy-900 tabular-nums">
                      {formatCurrency(studentFee.totalFees)}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 block">Paid Amount</span>
                    <span className="font-bold text-emerald-700 tabular-nums">
                      {formatCurrency(studentFee.paidAmount)}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-400 block">Status</span>
                    <StatusBadge label={studentFee.status} className="mt-0.5" />
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  No fee invoice generated yet for this student.
                </p>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Add / Edit Student Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingStudent ? 'Edit Student Profile' : 'New Student Profile'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Student Code *</label>
              <input
                required
                type="text"
                value={form.studentCode}
                onChange={(e) => setForm({ ...form, studentCode: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
              <input
                required
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone *</label>
              <input
                required
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Enrolled Course</label>
              <select
                value={form.enrolledCourse}
                onChange={(e) => setForm({ ...form, enrolledCourse: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {COURSES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Batch Year</label>
              <select
                value={form.batchYear}
                onChange={(e) => setForm({ ...form, batchYear: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {ADMISSION_YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Admission Status</label>
              <select
                value={form.admissionStatus}
                onChange={(e) =>
                  setForm({ ...form, admissionStatus: e.target.value as AdmissionStage })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {ADMISSION_STAGES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Guardian Name</label>
              <input
                type="text"
                value={form.guardianName}
                onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Guardian Phone</label>
              <input
                type="text"
                value={form.guardianPhone}
                onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="pt-4 flex justify-end gap-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg text-sm font-medium border border-slate-300 text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg text-sm font-semibold bg-teal-600 text-white hover:bg-teal-700"
            >
              Save Profile
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
