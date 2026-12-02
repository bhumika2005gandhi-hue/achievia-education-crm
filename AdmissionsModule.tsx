import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { EmptyState, Modal, StatusBadge } from '../components/UI';
import {
  ADMISSION_STAGES,
  ADMISSION_YEARS,
  COURSES,
  formatDate,
  toLocalYMD,
  uid,
} from '../data/seedData';
import { AdmissionStage, CrmDatabase } from '../types/crm';

export function AdmissionsModule({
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
  const [viewMode, setViewMode] = useState<'table' | 'board'>('table');
  const [stageFilter, setStageFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);

  const counselors = db.users
    .filter((u) => u.role === 'Telecaller' || u.role === 'Manager')
    .map((u) => u.name);

  const [form, setForm] = useState({
    studentName: '',
    phone: '',
    course: COURSES[0],
    batchYear: '2026',
    stage: 'Enquiry' as AdmissionStage,
    counselor: counselors[0] || 'Priya Nair',
    remarks: '',
  });

  function updateStage(admissionId: string, newStage: AdmissionStage) {
    const target = db.admissions.find((a) => a.id === admissionId);
    if (!target) return;

    const today = toLocalYMD(new Date());
    setDb((prev) => {
      const updatedAdmissions = prev.admissions.map((a) =>
        a.id === admissionId ? { ...a, stage: newStage, updatedAt: today } : a
      );

      const hasStudent = prev.students.some((s) => s.name === target.studentName);
      const updatedStudents = hasStudent
        ? prev.students.map((s) =>
            s.name === target.studentName ? { ...s, admissionStatus: newStage } : s
          )
        : newStage === 'Admission Confirmed'
        ? [
            {
              id: uid('stu'),
              studentCode: `ACH-${target.batchYear}-${String(prev.students.length + 1).padStart(3, '0')}`,
              name: target.studentName,
              phone: target.phone,
              email: '',
              city: '',
              enrolledCourse: target.course,
              batchYear: target.batchYear,
              admissionStatus: newStage,
              counselor: target.counselor,
              guardianName: 'Pending Update',
              guardianPhone: target.phone,
              joinedDate: today,
            },
            ...prev.students,
          ]
        : prev.students;

      const updatedLeads =
        newStage === 'Admission Confirmed'
          ? prev.leads.map((l) =>
              l.studentName === target.studentName ? { ...l, leadStatus: 'Converted' as const } : l
            )
          : prev.leads;

      return {
        ...prev,
        admissions: updatedAdmissions,
        students: updatedStudents,
        leads: updatedLeads,
        activities: [
          pushActivity(
            'admission',
            `${target.studentName} (${target.applicationNo}) moved to ${newStage}`
          ),
          ...prev.activities,
        ],
      };
    });
    notify(`${target.studentName} moved to "${newStage}".`);
  }

  function handleAddAdmission(e: React.FormEvent) {
    e.preventDefault();
    if (!form.studentName.trim() || !form.phone.trim()) {
      notify('Applicant Name and Phone are required.', 'error');
      return;
    }
    const appNo = `APP-${Math.floor(2620 + Math.random() * 800)}`;
    const today = toLocalYMD(new Date());
    const newAdm = {
      ...form,
      id: uid('adm'),
      applicationNo: appNo,
      updatedAt: today,
    };

    setDb((prev) => ({
      ...prev,
      admissions: [newAdm, ...prev.admissions],
      activities: [
        pushActivity('admission', `Created admission application ${appNo} for ${form.studentName}`),
        ...prev.activities,
      ],
    }));
    notify(`Application ${appNo} created.`);
    setModalOpen(false);
    setForm({
      studentName: '',
      phone: '',
      course: COURSES[0],
      batchYear: '2026',
      stage: 'Enquiry',
      counselor: counselors[0] || 'Priya Nair',
      remarks: '',
    });
  }

  const q = globalSearch.toLowerCase().trim();
  const filtered = db.admissions.filter((a) => {
    const matchQ =
      !q ||
      a.studentName.toLowerCase().includes(q) ||
      a.applicationNo.toLowerCase().includes(q) ||
      a.course.toLowerCase().includes(q);
    const matchStage = stageFilter === 'All' || a.stage === stageFilter;
    return matchQ && matchStage;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-navy-900">Admission Management</h2>
          <p className="text-xs text-slate-500">
            Track applicants across Enquiry, Application Submitted, Documents Pending, Review, and Confirmation.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="inline-flex rounded-lg bg-slate-100 p-1 border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'table' ? 'bg-white text-navy-900 shadow-xs' : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              Table View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'board' ? 'bg-white text-navy-900 shadow-xs' : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              Stage Board
            </button>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" /> New Application
          </button>
        </div>
      </div>

      {/* Stage Filter Controls */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setStageFilter('All')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap tabular-nums ${
            stageFilter === 'All'
              ? 'bg-navy-900 text-white border-navy-900'
              : 'bg-white text-slate-600 border-slate-200 hover:border-teal-500'
          }`}
        >
          All ({db.admissions.length})
        </button>
        {ADMISSION_STAGES.map((st) => {
          const count = db.admissions.filter((a) => a.stage === st).length;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setStageFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap tabular-nums ${
                stageFilter === st
                  ? 'bg-teal-600 text-white border-teal-600'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-teal-500'
              }`}
            >
              {st} ({count})
            </button>
          );
        })}
      </div>

      {filtered.length === 0 && viewMode === 'table' ? (
        <EmptyState
          title="No applications match this filter"
          description="Select another stage filter or create a new admission application."
        />
      ) : viewMode === 'table' ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Application #</th>
                  <th className="py-3 px-4">Applicant</th>
                  <th className="py-3 px-4">Course & Batch</th>
                  <th className="py-3 px-4">Counselor</th>
                  <th className="py-3 px-4">Admission Stage</th>
                  <th className="py-3 px-4">Remarks</th>
                  <th className="py-3 px-4">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((adm) => (
                  <tr key={adm.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs font-bold text-navy-800 tabular-nums">
                      {adm.applicationNo}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-navy-900">{adm.studentName}</div>
                      <div className="text-xs text-slate-400 tabular-nums">{adm.phone}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800">{adm.course}</div>
                      <div className="text-xs text-slate-400 tabular-nums">Batch {adm.batchYear}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                      {adm.counselor}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={adm.stage}
                        onChange={(e) => updateStage(adm.id, e.target.value as AdmissionStage)}
                        className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white focus:ring-2 focus:ring-teal-500 focus:outline-none"
                      >
                        {ADMISSION_STAGES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 max-w-xs">{adm.remarks || '—'}</td>
                    <td className="py-3 px-4 text-xs text-slate-400 whitespace-nowrap tabular-nums">
                      {formatDate(adm.updatedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {ADMISSION_STAGES.map((stage) => {
            const items = filtered.filter((a) => a.stage === stage);
            return (
              <div
                key={stage}
                className="w-72 shrink-0 bg-slate-100 rounded-xl p-3 border border-slate-200 flex flex-col"
              >
                <div className="flex items-center justify-between px-1 mb-3">
                  <span className="text-xs font-bold text-navy-900">{stage}</span>
                  <StatusBadge label={String(items.length)} tone="navy" />
                </div>
                <div className="space-y-2.5 flex-1">
                  {items.length === 0 ? (
                    <div className="text-center py-8 text-xs text-slate-400 border border-dashed border-slate-300 rounded-lg bg-white/50">
                      No applications
                    </div>
                  ) : (
                    items.map((item) => (
                      <div
                        key={item.id}
                        className="bg-white p-3.5 rounded-lg border border-slate-200 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-mono font-bold text-teal-700 tabular-nums">
                            {item.applicationNo}
                          </span>
                          <span className="text-xs text-slate-400 tabular-nums">
                            {formatDate(item.updatedAt)}
                          </span>
                        </div>
                        <div className="font-bold text-sm text-navy-900">{item.studentName}</div>
                        <div className="text-xs text-slate-600">{item.course}</div>
                        {item.remarks && <p className="text-xs text-slate-400">{item.remarks}</p>}
                        <select
                          value={item.stage}
                          onChange={(e) => updateStage(item.id, e.target.value as AdmissionStage)}
                          className="w-full mt-1 px-2 py-1.5 text-xs font-semibold rounded-md border border-slate-200 bg-slate-50"
                        >
                          {ADMISSION_STAGES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Admission Application"
      >
        <form onSubmit={handleAddAdmission} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Applicant Name *
              </label>
              <input
                required
                type="text"
                value={form.studentName}
                onChange={(e) => setForm({ ...form, studentName: e.target.value })}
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Course</label>
              <select
                value={form.course}
                onChange={(e) => setForm({ ...form, course: e.target.value })}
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Initial Stage</label>
              <select
                value={form.stage}
                onChange={(e) => setForm({ ...form, stage: e.target.value as AdmissionStage })}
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Counselor</label>
              <select
                value={form.counselor}
                onChange={(e) => setForm({ ...form, counselor: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {counselors.map((c) => (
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
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
            <textarea
              rows={2}
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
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
              Create Application
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
