import React, { useMemo, useState } from 'react';
import { Calendar, Clock, PhoneCall, Plus } from 'lucide-react';
import { EmptyState, Modal, StatusBadge } from '../components/UI';
import {
  addDaysYMD,
  CALL_OUTCOMES,
  COURSES,
  formatDate,
  toLocalYMD,
  uid,
} from '../data/seedData';
import { CrmDatabase, FollowUpTask } from '../types/crm';

export function FollowUpsModule({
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
  const [tab, setTab] = useState<'today' | 'overdue' | 'upcoming' | 'completed' | 'all'>('today');
  const [createOpen, setCreateOpen] = useState(false);
  const [outcomeTarget, setOutcomeTarget] = useState<FollowUpTask | null>(null);

  const todayStr = toLocalYMD(new Date());
  const staff = db.users.filter((u) => u.status === 'Active').map((u) => u.name);

  const [form, setForm] = useState({
    contactName: db.leads[0]?.studentName || '',
    phone: db.leads[0]?.phone || '',
    course: db.leads[0]?.interestedCourse || COURSES[0],
    dueDate: todayStr,
    dueTime: '11:00',
    task: '',
    assignedTo: staff[0] || 'Priya Nair',
  });

  const [outcomeForm, setOutcomeForm] = useState({
    outcome: CALL_OUTCOMES[0],
    notes: '',
    scheduleNext: false,
    nextDate: addDaysYMD(2),
    nextTime: '11:00',
  });

  const buckets = useMemo(() => {
    const q = globalSearch.toLowerCase().trim();
    const base = db.followUps.filter(
      (f) =>
        !q ||
        f.contactName.toLowerCase().includes(q) ||
        f.task.toLowerCase().includes(q) ||
        f.course.toLowerCase().includes(q)
    );
    return {
      today: base.filter((f) => f.status === 'Pending' && f.dueDate === todayStr),
      overdue: base.filter((f) => f.status === 'Pending' && f.dueDate < todayStr),
      upcoming: base.filter((f) => f.status === 'Pending' && f.dueDate > todayStr),
      completed: base.filter((f) => f.status === 'Completed'),
      all: base,
    };
  }, [db.followUps, todayStr, globalSearch]);

  function handleSelectLead(name: string) {
    const found = db.leads.find((l) => l.studentName === name);
    if (found) {
      setForm((prev) => ({
        ...prev,
        contactName: found.studentName,
        phone: found.phone,
        course: found.interestedCourse,
        assignedTo: found.assignedTelecaller || prev.assignedTo,
      }));
    } else {
      setForm((prev) => ({ ...prev, contactName: name }));
    }
  }

  function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    if (!form.contactName.trim() || !form.task.trim()) {
      notify('Contact Name and Task Description are required.', 'error');
      return;
    }
    const newTask: FollowUpTask = {
      ...form,
      id: uid('fu'),
      status: 'Pending',
      outcome: '',
      notes: '',
    };
    setDb((prev) => ({
      ...prev,
      followUps: [newTask, ...prev.followUps],
      activities: [
        pushActivity(
          'followup',
          `Scheduled follow-up for ${form.contactName} on ${formatDate(form.dueDate)}`
        ),
        ...prev.activities,
      ],
    }));
    notify('Follow-up task scheduled.');
    setCreateOpen(false);
    setForm((prev) => ({ ...prev, task: '' }));
  }

  function handleSaveOutcome(e: React.FormEvent) {
    e.preventDefault();
    if (!outcomeTarget) return;

    setDb((prev) => {
      const updated = prev.followUps.map((f) =>
        f.id === outcomeTarget.id
          ? {
              ...f,
              status: 'Completed' as const,
              outcome: outcomeForm.outcome,
              notes: outcomeForm.notes,
            }
          : f
      );

      const extra: FollowUpTask[] = outcomeForm.scheduleNext
        ? [
            {
              id: uid('fu'),
              contactName: outcomeTarget.contactName,
              phone: outcomeTarget.phone,
              course: outcomeTarget.course,
              dueDate: outcomeForm.nextDate,
              dueTime: outcomeForm.nextTime,
              task: `Follow-up after: ${outcomeForm.outcome}`,
              assignedTo: outcomeTarget.assignedTo,
              status: 'Pending',
              outcome: '',
              notes: '',
            },
          ]
        : [];

      return {
        ...prev,
        followUps: [...extra, ...updated],
        activities: [
          pushActivity(
            'followup',
            `Logged call outcome "${outcomeForm.outcome}" for ${outcomeTarget.contactName}`
          ),
          ...prev.activities,
        ],
      };
    });
    notify(`Call outcome recorded for ${outcomeTarget.contactName}.`);
    setOutcomeTarget(null);
  }

  const tabList: { id: 'today' | 'overdue' | 'upcoming' | 'completed' | 'all'; label: string; count: number }[] = [
    { id: 'today', label: "Today's", count: buckets.today.length },
    { id: 'overdue', label: 'Overdue', count: buckets.overdue.length },
    { id: 'upcoming', label: 'Upcoming', count: buckets.upcoming.length },
    { id: 'completed', label: 'Completed', count: buckets.completed.length },
    { id: 'all', label: 'All Tasks', count: buckets.all.length },
  ];

  const activeList = buckets[tab] || [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-navy-900">Follow-ups & Call Logging</h2>
          <p className="text-xs text-slate-500">
            Schedule counselor call tasks, track Today's, Overdue, and Upcoming queues, and record call outcomes.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" /> Schedule Follow-up
        </button>
      </div>

      {/* Queue Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabList.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold border flex items-center gap-2 transition-colors whitespace-nowrap tabular-nums ${
              tab === t.id
                ? 'bg-navy-900 text-white border-navy-900'
                : 'bg-white text-slate-700 border-slate-200 hover:border-teal-500'
            }`}
          >
            <span>{t.label}</span>
            <span
              className={`px-1.5 py-0.5 rounded text-xs ${
                tab === t.id ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {t.count}
            </span>
          </button>
        ))}
      </div>

      {activeList.length === 0 ? (
        <EmptyState
          title={`No ${tab} follow-ups`}
          description="You are caught up in this queue, or schedule a new counselor follow-up task."
          action={
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700"
            >
              Schedule Follow-up
            </button>
          }
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
          {activeList.map((item) => {
            const statusText =
              item.status === 'Completed'
                ? 'Completed'
                : item.dueDate < todayStr
                ? 'Overdue'
                : item.dueDate === todayStr
                ? 'Due Today'
                : 'Upcoming';

            return (
              <div
                key={item.id}
                className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-bold text-navy-900 text-sm">{item.contactName}</span>
                    <span className="text-xs text-slate-500 tabular-nums">{item.phone}</span>
                    <StatusBadge label={statusText} />
                  </div>
                  <p className="text-sm font-medium text-slate-800">{item.task}</p>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-teal-700" />
                      {formatDate(item.dueDate)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-teal-700" />
                      {item.dueTime}
                    </span>
                    <span>
                      Course: <strong className="text-slate-700">{item.course}</strong>
                    </span>
                    <span>
                      Assigned: <strong className="text-slate-700">{item.assignedTo}</strong>
                    </span>
                  </div>
                  {item.status === 'Completed' && (
                    <div className="mt-2 pt-2 border-t border-slate-100 text-xs text-emerald-800">
                      <strong>Outcome:</strong> {item.outcome}
                      {item.notes ? ` — ${item.notes}` : ''}
                    </div>
                  )}
                </div>

                {item.status === 'Pending' && (
                  <div className="shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setOutcomeTarget(item);
                        setOutcomeForm({
                          outcome: CALL_OUTCOMES[0],
                          notes: '',
                          scheduleNext: false,
                          nextDate: addDaysYMD(2),
                          nextTime: '11:00',
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      <PhoneCall className="w-3.5 h-3.5" /> Record Outcome
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create Follow-up Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Schedule Follow-up Task">
        <form onSubmit={handleCreateTask} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Lead / Student Name *
              </label>
              <input
                list="followup-lead-names"
                required
                type="text"
                value={form.contactName}
                onChange={(e) => handleSelectLead(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <datalist id="followup-lead-names">
                {db.leads.map((l) => (
                  <option key={l.id} value={l.studentName} />
                ))}
              </datalist>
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Follow-up Date *
              </label>
              <input
                required
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Time *</label>
              <input
                required
                type="time"
                value={form.dueTime}
                onChange={(e) => setForm({ ...form, dueTime: e.target.value })}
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Assigned Telecaller
              </label>
              <select
                value={form.assignedTo}
                onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {staff.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Task / Call Agenda *
            </label>
            <textarea
              required
              rows={2}
              value={form.task}
              onChange={(e) => setForm({ ...form, task: e.target.value })}
              placeholder="e.g., Discuss scholarship criteria and confirm campus visit"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="pt-4 flex justify-end gap-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-lg text-sm font-medium border border-slate-300 text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg text-sm font-semibold bg-teal-600 text-white hover:bg-teal-700"
            >
              Create Task
            </button>
          </div>
        </form>
      </Modal>

      {/* Record Call Outcome Modal */}
      <Modal
        open={!!outcomeTarget}
        onClose={() => setOutcomeTarget(null)}
        title="Record Call Outcome"
        subtitle={outcomeTarget ? `${outcomeTarget.contactName} · ${outcomeTarget.phone}` : ''}
        size="md"
      >
        <form onSubmit={handleSaveOutcome} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Call Outcome *</label>
            <select
              value={outcomeForm.outcome}
              onChange={(e) => setOutcomeForm({ ...outcomeForm, outcome: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {CALL_OUTCOMES.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Call Notes / Remarks
            </label>
            <textarea
              rows={3}
              value={outcomeForm.notes}
              onChange={(e) => setOutcomeForm({ ...outcomeForm, notes: e.target.value })}
              placeholder="Summarize conversation details and next steps..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-navy-900 cursor-pointer">
              <input
                type="checkbox"
                checked={outcomeForm.scheduleNext}
                onChange={(e) =>
                  setOutcomeForm({ ...outcomeForm, scheduleNext: e.target.checked })
                }
                className="rounded text-teal-600"
              />
              Schedule next follow-up automatically
            </label>
            {outcomeForm.scheduleNext && (
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="date"
                  value={outcomeForm.nextDate}
                  onChange={(e) => setOutcomeForm({ ...outcomeForm, nextDate: e.target.value })}
                  className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                />
                <input
                  type="time"
                  value={outcomeForm.nextTime}
                  onChange={(e) => setOutcomeForm({ ...outcomeForm, nextTime: e.target.value })}
                  className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                />
              </div>
            )}
          </div>
          <div className="pt-4 flex justify-end gap-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setOutcomeTarget(null)}
              className="px-4 py-2 rounded-lg text-sm font-medium border border-slate-300 text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg text-sm font-semibold bg-teal-600 text-white hover:bg-teal-700"
            >
              Complete & Save
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
