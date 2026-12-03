import React, { useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { ConfirmModal, EmptyState, Modal, StatusBadge } from '../components/UI';
import {
  ADMISSION_YEARS,
  COURSES,
  formatDate,
  LEAD_PRIORITIES,
  LEAD_SOURCES,
  LEAD_STATUSES,
  toLocalYMD,
  uid,
} from '../data/seedData';
import { CrmDatabase, Lead, LeadPriority, LeadSource, LeadStatus } from '../types/crm';

export function LeadsModule({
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
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [sourceFilter, setSourceFilter] = useState('All');
  const [telecallerFilter, setTelecallerFilter] = useState('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Lead | null>(null);

  const telecallers = db.users
    .filter((u) => u.role === 'Telecaller' || u.role === 'Manager')
    .map((u) => u.name);

  const emptyForm: Omit<Lead, 'id' | 'createdAt'> = {
    studentName: '',
    phone: '',
    email: '',
    city: '',
    interestedCourse: COURSES[0],
    admissionYear: '2026',
    leadSource: 'Google Ads',
    campaignName: db.campaigns[0]?.name || '',
    priority: 'Warm',
    leadStatus: 'New Enquiry',
    assignedTelecaller: telecallers[0] || 'Priya Nair',
    nextFollowUpDate: toLocalYMD(new Date()),
  };

  const [form, setForm] = useState<Omit<Lead, 'id' | 'createdAt'>>(emptyForm);

  function openAdd() {
    setEditingLead(null);
    setForm(emptyForm);
    setModalOpen(true);
  }

  function openEdit(lead: Lead) {
    setEditingLead(lead);
    const { id: _id, createdAt: _createdAt, ...rest } = lead;
    setForm(rest);
    setModalOpen(true);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form.studentName.trim() || !form.phone.trim()) {
      notify('Student Name and Phone are required.', 'error');
      return;
    }

    if (editingLead) {
      setDb((prev) => ({
        ...prev,
        leads: prev.leads.map((l) =>
          l.id === editingLead.id ? { ...form, id: editingLead.id, createdAt: editingLead.createdAt } : l
        ),
        activities: [pushActivity('lead', `Updated lead profile for ${form.studentName}`), ...prev.activities],
      }));
      notify(`Lead "${form.studentName}" updated.`);
    } else {
      const today = toLocalYMD(new Date());
      const newLead: Lead = { ...form, id: uid('lead'), createdAt: today };
      const initialFollowUp = form.nextFollowUpDate
        ? [
            {
              id: uid('fu'),
              contactName: form.studentName,
              phone: form.phone,
              course: form.interestedCourse,
              dueDate: form.nextFollowUpDate,
              dueTime: '11:00',
              task: `Initial counseling call for ${form.interestedCourse}`,
              assignedTo: form.assignedTelecaller,
              status: 'Pending' as const,
              outcome: '',
              notes: '',
            },
          ]
        : [];

      setDb((prev) => ({
        ...prev,
        leads: [newLead, ...prev.leads],
        followUps: [...initialFollowUp, ...prev.followUps],
        activities: [
          pushActivity('lead', `Added new ${form.priority} lead: ${form.studentName} (${form.leadSource})`),
          ...prev.activities,
        ],
      }));
      notify(`Lead "${form.studentName}" added.`);
    }
    setModalOpen(false);
  }

  function handleDelete() {
    if (!deleteTarget) return;
    setDb((prev) => ({
      ...prev,
      leads: prev.leads.filter((l) => l.id !== deleteTarget.id),
      activities: [
        pushActivity('lead', `Deleted lead record: ${deleteTarget.studentName}`),
        ...prev.activities,
      ],
    }));
    notify(`Lead "${deleteTarget.studentName}" removed.`, 'info');
    setDeleteTarget(null);
  }

  function handleConvertToAdmission(lead: Lead) {
    const exists = db.admissions.some(
      (a) => a.phone === lead.phone && a.course === lead.interestedCourse
    );
    if (exists) {
      notify(`${lead.studentName} already has an application in Admission Management.`, 'info');
      return;
    }

    const appNo = `APP-${Math.floor(2610 + Math.random() * 800)}`;
    const today = toLocalYMD(new Date());
    const newAdmission = {
      id: uid('adm'),
      applicationNo: appNo,
      studentName: lead.studentName,
      phone: lead.phone,
      course: lead.interestedCourse,
      batchYear: lead.admissionYear,
      stage: 'Application Submitted' as const,
      counselor: lead.assignedTelecaller,
      updatedAt: today,
      remarks: `Converted from ${lead.leadSource} lead.`,
    };

    const studentExists = db.students.some(
      (s) => s.phone === lead.phone && s.enrolledCourse === lead.interestedCourse
    );
    const newStudent = studentExists
      ? []
      : [
          {
            id: uid('stu'),
            studentCode: `ACH-${lead.admissionYear}-${String(db.students.length + 1).padStart(3, '0')}`,
            name: lead.studentName,
            phone: lead.phone,
            email: lead.email,
            city: lead.city,
            enrolledCourse: lead.interestedCourse,
            batchYear: lead.admissionYear,
            admissionStatus: 'Application Submitted' as const,
            counselor: lead.assignedTelecaller,
            guardianName: 'Pending Update',
            guardianPhone: lead.phone,
            joinedDate: today,
          },
        ];

    setDb((prev) => ({
      ...prev,
      leads: prev.leads.map((l) => (l.id === lead.id ? { ...l, leadStatus: 'Converted' } : l)),
      admissions: [newAdmission, ...prev.admissions],
      students: [...newStudent, ...prev.students],
      activities: [
        pushActivity(
          'admission',
          `Converted ${lead.studentName} to Admission Application (${appNo})`
        ),
        ...prev.activities,
      ],
    }));
    notify(`${lead.studentName} converted to Admission & Student records.`);
  }

  const combinedQuery = (search || globalSearch).toLowerCase().trim();
  const filteredLeads = db.leads.filter((l) => {
    const matchQuery =
      !combinedQuery ||
      l.studentName.toLowerCase().includes(combinedQuery) ||
      l.phone.toLowerCase().includes(combinedQuery) ||
      l.email.toLowerCase().includes(combinedQuery) ||
      l.city.toLowerCase().includes(combinedQuery) ||
      l.interestedCourse.toLowerCase().includes(combinedQuery) ||
      l.campaignName.toLowerCase().includes(combinedQuery);
    const matchStatus = statusFilter === 'All' || l.leadStatus === statusFilter;
    const matchPriority = priorityFilter === 'All' || l.priority === priorityFilter;
    const matchSource = sourceFilter === 'All' || l.leadSource === sourceFilter;
    const matchTelecaller = telecallerFilter === 'All' || l.assignedTelecaller === telecallerFilter;
    return matchQuery && matchStatus && matchPriority && matchSource && matchTelecaller;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-navy-900">Lead Management</h2>
          <p className="text-xs text-slate-500">
            Capture student enquiries, filter by priority or source, assign telecallers, and convert to admissions.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" /> Add New Lead
        </button>
      </div>

      {/* Search & Multi-Filters */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, city, course..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
        >
          <option value="All">All Statuses</option>
          {LEAD_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
        >
          <option value="All">All Priorities</option>
          {LEAD_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
        >
          <option value="All">All Sources</option>
          {LEAD_SOURCES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={telecallerFilter}
          onChange={(e) => setTelecallerFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
        >
          <option value="All">All Telecallers</option>
          {telecallers.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      {/* Leads Table */}
      {filteredLeads.length === 0 ? (
        <EmptyState
          title="No matching leads found"
          description="Adjust your search filters or add a new student enquiry."
          action={
            <button
              type="button"
              onClick={openAdd}
              className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700"
            >
              Add New Lead
            </button>
          }
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Student & Contact</th>
                  <th className="py-3 px-4">Course & Year</th>
                  <th className="py-3 px-4">Source & Campaign</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Lead Status</th>
                  <th className="py-3 px-4">Telecaller</th>
                  <th className="py-3 px-4">Next Follow-up</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredLeads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-navy-900">{lead.studentName}</div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        {lead.phone} · {lead.city || '—'}
                      </div>
                      <div className="text-xs text-slate-400">{lead.email}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800">{lead.interestedCourse}</div>
                      <div className="text-xs text-slate-400 tabular-nums">Intake {lead.admissionYear}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-navy-800 text-xs">{lead.leadSource}</div>
                      <div
                        className="text-xs text-slate-400 max-w-[170px] truncate"
                        title={lead.campaignName}
                      >
                        {lead.campaignName || 'Direct'}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge label={lead.priority} />
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge label={lead.leadStatus} />
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-700 whitespace-nowrap">
                      {lead.assignedTelecaller}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                      {formatDate(lead.nextFollowUpDate)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {lead.leadStatus !== 'Converted' && (
                          <button
                            type="button"
                            onClick={() => handleConvertToAdmission(lead)}
                            className="px-2.5 py-1 rounded-md text-xs font-semibold bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-200 transition-colors whitespace-nowrap"
                          >
                            Convert
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(lead)}
                          aria-label={`Edit ${lead.studentName}`}
                          className="p-1.5 rounded-md text-slate-500 hover:text-navy-900 hover:bg-slate-100 transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(lead)}
                          aria-label={`Delete ${lead.studentName}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Lead Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingLead ? 'Edit Lead Details' : 'Add New Lead'}
        subtitle="Enter student enquiry details, source attribution, and counselor assignment"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Student Name *</label>
              <input
                required
                type="text"
                value={form.studentName}
                onChange={(e) => setForm({ ...form, studentName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone *</label>
              <input
                required
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Interested Course</label>
              <select
                value={form.interestedCourse}
                onChange={(e) => setForm({ ...form, interestedCourse: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500 focus:outline-none"
              >
                {COURSES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Admission Year</label>
              <select
                value={form.admissionYear}
                onChange={(e) => setForm({ ...form, admissionYear: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500 focus:outline-none"
              >
                {ADMISSION_YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Lead Source</label>
              <select
                value={form.leadSource}
                onChange={(e) => setForm({ ...form, leadSource: e.target.value as LeadSource })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500 focus:outline-none"
              >
                {LEAD_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Campaign Name</label>
              <select
                value={form.campaignName}
                onChange={(e) => setForm({ ...form, campaignName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500 focus:outline-none"
              >
                <option value="">Select a campaign</option>
                {db.campaigns.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value as LeadPriority })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500 focus:outline-none"
              >
                {LEAD_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Lead Status</label>
              <select
                value={form.leadStatus}
                onChange={(e) => setForm({ ...form, leadStatus: e.target.value as LeadStatus })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500 focus:outline-none"
              >
                {LEAD_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Assigned Telecaller</label>
              <select
                value={form.assignedTelecaller}
                onChange={(e) => setForm({ ...form, assignedTelecaller: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-teal-500 focus:outline-none"
              >
                {telecallers.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Next Follow-up Date</label>
              <input
                type="date"
                value={form.nextFollowUpDate}
                onChange={(e) => setForm({ ...form, nextFollowUpDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:outline-none"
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
              {editingLead ? 'Save Changes' : 'Create Lead'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={!!deleteTarget}
        title="Delete Lead"
        message={`Are you sure you want to delete the lead for "${deleteTarget?.studentName}"? This action cannot be undone.`}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
