import React, { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { ConfirmModal, EmptyState, Modal, StatusBadge } from '../components/UI';
import { uid, USER_ROLES } from '../data/seedData';
import { CrmDatabase, UserAccount, UserAccountStatus, UserRole } from '../types/crm';

export function UsersModule({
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
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserAccount | null>(null);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    role: 'Telecaller' as UserRole,
    status: 'Active' as UserAccountStatus,
    targetAdmissions: '15',
  });

  function openAdd() {
    setEditingUser(null);
    setForm({
      name: '',
      email: '',
      phone: '',
      role: 'Telecaller',
      status: 'Active',
      targetAdmissions: '15',
    });
    setModalOpen(true);
  }

  function openEdit(u: UserAccount) {
    setEditingUser(u);
    setForm({
      name: u.name,
      email: u.email,
      phone: u.phone,
      role: u.role,
      status: u.status,
      targetAdmissions: String(u.targetAdmissions),
    });
    setModalOpen(true);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim()) return;
    const targetNum = Number(form.targetAdmissions) || 0;

    if (editingUser) {
      setDb((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === editingUser.id
            ? {
                ...u,
                name: form.name.trim(),
                email: form.email.trim(),
                phone: form.phone.trim(),
                role: form.role,
                status: form.status,
                targetAdmissions: targetNum,
              }
            : u
        ),
        activities: [
          pushActivity('user', `Updated user role for ${form.name} (${form.role})`),
          ...prev.activities,
        ],
      }));
      notify(`User "${form.name}" updated.`);
    } else {
      const newUser: UserAccount = {
        id: uid('usr'),
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        role: form.role,
        status: form.status,
        targetAdmissions: targetNum,
      };
      setDb((prev) => ({
        ...prev,
        users: [...prev.users, newUser],
        activities: [
          pushActivity('user', `Added team member ${newUser.name} as ${newUser.role}`),
          ...prev.activities,
        ],
      }));
      notify(`User "${newUser.name}" added.`);
    }
    setModalOpen(false);
  }

  function toggleUserStatus(user: UserAccount) {
    if (user.id === db.activeUserId) {
      notify('Cannot deactivate the currently active user.', 'error');
      return;
    }
    const nextStatus: UserAccountStatus = user.status === 'Active' ? 'Inactive' : 'Active';
    setDb((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === user.id ? { ...u, status: nextStatus } : u)),
    }));
    notify(`${user.name} marked as ${nextStatus}.`, 'info');
  }

  function handleDeleteUser() {
    if (!deleteTarget) return;
    if (deleteTarget.id === db.activeUserId) {
      notify('Cannot delete the currently active user.', 'error');
      setDeleteTarget(null);
      return;
    }
    setDb((prev) => ({
      ...prev,
      users: prev.users.filter((u) => u.id !== deleteTarget.id),
      activities: [pushActivity('user', `Removed user ${deleteTarget.name}`), ...prev.activities],
    }));
    notify(`User "${deleteTarget.name}" removed.`, 'info');
    setDeleteTarget(null);
  }

  const q = globalSearch.toLowerCase().trim();
  const filtered = db.users.filter(
    (u) =>
      !q ||
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q)
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-navy-900">User Management</h2>
          <p className="text-xs text-slate-500">
            Manage Admin, Manager, and Telecaller accounts, admission targets, and access roles.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" /> Add Team Member
        </button>
      </div>

      {/* Role Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between">
            <span className="font-bold text-navy-900 text-sm">Admin</span>
            <StatusBadge
              label={`${db.users.filter((u) => u.role === 'Admin').length} Users`}
              tone="emerald"
            />
          </div>
          <p className="text-xs text-slate-500 mt-2">
            Full workspace access across user management, fee approvals, campaign budgets, and reports.
          </p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between">
            <span className="font-bold text-navy-900 text-sm">Manager</span>
            <StatusBadge
              label={`${db.users.filter((u) => u.role === 'Manager').length} Users`}
              tone="indigo"
            />
          </div>
          <p className="text-xs text-slate-500 mt-2">
            Supervises admissions pipeline, reallocates enquiries, and tracks team conversion targets.
          </p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between">
            <span className="font-bold text-navy-900 text-sm">Telecaller</span>
            <StatusBadge
              label={`${db.users.filter((u) => u.role === 'Telecaller').length} Users`}
              tone="sky"
            />
          </div>
          <p className="text-xs text-slate-500 mt-2">
            Manages assigned student leads, records call outcomes, and updates application stages.
          </p>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No matching team members"
          description="Clear the search filter or add a new team member."
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Team Member</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Monthly Target</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-navy-900 text-teal-300 font-bold text-xs flex items-center justify-center shrink-0">
                          {u.name
                            .split(' ')
                            .map((n) => n[0])
                            .join('')
                            .slice(0, 2)}
                        </div>
                        <div>
                          <div className="font-semibold text-navy-900">
                            {u.name}
                            {u.id === db.activeUserId && (
                              <span className="text-xs font-semibold text-teal-700 ml-1.5">
                                (Current View)
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-400">{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 tabular-nums">{u.phone}</td>
                    <td className="py-3 px-4">
                      <StatusBadge label={u.role} />
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge label={u.status} />
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold text-slate-700 tabular-nums">
                      {u.role === 'Admin' ? '—' : `${u.targetAdmissions} Admissions`}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleUserStatus(u)}
                          className="px-2.5 py-1 rounded-md border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
                        >
                          {u.status === 'Active' ? 'Deactivate' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(u)}
                          aria-label={`Edit ${u.name}`}
                          className="p-1.5 rounded-md text-slate-500 hover:text-navy-900 hover:bg-slate-100 transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(u)}
                          aria-label={`Delete ${u.name}`}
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingUser ? 'Edit Team Member' : 'Add Team Member'}
        size="md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email *</label>
              <input
                required
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Role</label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {USER_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Account Status
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as UserAccountStatus })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Monthly Admission Target
              </label>
              <input
                type="number"
                min="0"
                value={form.targetAdmissions}
                onChange={(e) => setForm({ ...form, targetAdmissions: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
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
              Save User
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={!!deleteTarget}
        title="Remove Team Member"
        message={`Are you sure you want to remove "${deleteTarget?.name}" from Achievia Education CRM?`}
        onConfirm={handleDeleteUser}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
