import { useState } from 'react';
import { Download, HardDrive } from 'lucide-react';
import { Modal, StatusBadge } from '../components/UI';
import {
  ADMISSION_STAGES,
  LEAD_SOURCES,
  LEAD_STATUSES,
  toLocalYMD,
} from '../data/seedData';
import { clearCachedToken, getAccessToken } from '../services/googleAuth';
import { DriveAuthError, uploadTextFileToDrive } from '../services/googleDrive';
import { CrmDatabase } from '../types/crm';

type ReportTabId = 'leadStatus' | 'leadSource' | 'followup' | 'telecaller' | 'conversion';

export function ReportsModule({
  db,
  setDb,
  notify,
  pushActivity,
  needsAuth,
  onGoogleLogin,
  onRequireReauth,
}: {
  db: CrmDatabase;
  setDb: React.Dispatch<React.SetStateAction<CrmDatabase>>;
  notify: (msg: string, tone?: 'success' | 'info' | 'error') => void;
  pushActivity: (
    type: 'lead' | 'student' | 'admission' | 'followup' | 'campaign' | 'fee' | 'user' | 'drive',
    message: string,
    actor?: string
  ) => CrmDatabase['activities'][0];
  needsAuth: boolean;
  onGoogleLogin: () => Promise<void>;
  onRequireReauth: () => void;
}) {
  const [reportTab, setReportTab] = useState<ReportTabId>('leadStatus');
  const [driveModalOpen, setDriveModalOpen] = useState(false);
  const [savingToDrive, setSavingToDrive] = useState(false);
  const todayStr = toLocalYMD(new Date());

  const leadStatusRows = LEAD_STATUSES.map((st) => {
    const count = db.leads.filter((l) => l.leadStatus === st).length;
    const pct = db.leads.length ? ((count / db.leads.length) * 100).toFixed(1) : '0.0';
    return { label: st, count, pct };
  });

  const sourceRows = LEAD_SOURCES.map((src) => {
    const matched = db.leads.filter((l) => l.leadSource === src);
    const converted = matched.filter((l) => l.leadStatus === 'Converted').length;
    const convPct = matched.length ? ((converted / matched.length) * 100).toFixed(1) : '0.0';
    return { source: src, total: matched.length, converted, convPct };
  });

  const followUpMetrics = {
    total: db.followUps.length,
    completed: db.followUps.filter((f) => f.status === 'Completed').length,
    today: db.followUps.filter((f) => f.status === 'Pending' && f.dueDate === todayStr).length,
    overdue: db.followUps.filter((f) => f.status === 'Pending' && f.dueDate < todayStr).length,
    upcoming: db.followUps.filter((f) => f.status === 'Pending' && f.dueDate > todayStr).length,
  };
  const followUpCompletionRate = followUpMetrics.total
    ? ((followUpMetrics.completed / followUpMetrics.total) * 100).toFixed(1)
    : '0.0';

  const telecallers = db.users.filter((u) => u.role === 'Telecaller' || u.role === 'Manager');
  const telecallerRows = telecallers.map((u) => {
    const assignedLeads = db.leads.filter((l) => l.assignedTelecaller === u.name);
    const converted = assignedLeads.filter((l) => l.leadStatus === 'Converted').length;
    const completedCalls = db.followUps.filter(
      (f) => f.assignedTo === u.name && f.status === 'Completed'
    ).length;
    const pendingCalls = db.followUps.filter(
      (f) => f.assignedTo === u.name && f.status === 'Pending'
    ).length;
    const rate = assignedLeads.length
      ? ((converted / assignedLeads.length) * 100).toFixed(1)
      : '0.0';
    return {
      name: u.name,
      role: u.role,
      leads: assignedLeads.length,
      completedCalls,
      pendingCalls,
      converted,
      rate,
    };
  });

  const admissionFunnel = ADMISSION_STAGES.map((st) => {
    const count = db.admissions.filter((a) => a.stage === st).length;
    const pct = db.admissions.length ? ((count / db.admissions.length) * 100).toFixed(1) : '0.0';
    return { stage: st, count, pct };
  });

  function buildReportCsv(): { filename: string; csv: string } {
    let headers: string[] = [];
    let rows: (string | number)[][] = [];

    if (reportTab === 'leadStatus') {
      headers = ['Lead Status', 'Count', 'Share (%)'];
      rows = leadStatusRows.map((r) => [r.label, r.count, r.pct]);
    } else if (reportTab === 'leadSource') {
      headers = ['Lead Source', 'Total Leads', 'Converted', 'Conversion Rate (%)'];
      rows = sourceRows.map((r) => [r.source, r.total, r.converted, r.convPct]);
    } else if (reportTab === 'telecaller') {
      headers = [
        'Team Member',
        'Role',
        'Assigned Leads',
        'Completed Follow-ups',
        'Pending Follow-ups',
        'Conversions',
        'Conversion Rate (%)',
      ];
      rows = telecallerRows.map((r) => [
        r.name,
        r.role,
        r.leads,
        r.completedCalls,
        r.pendingCalls,
        r.converted,
        r.rate,
      ]);
    } else if (reportTab === 'conversion') {
      headers = ['Admission Stage', 'Applications', 'Share (%)'];
      rows = admissionFunnel.map((r) => [r.stage, r.count, r.pct]);
    } else {
      headers = ['Metric', 'Count'];
      rows = [
        ['Total Follow-ups', followUpMetrics.total],
        ['Completed', followUpMetrics.completed],
        ['Due Today', followUpMetrics.today],
        ['Overdue', followUpMetrics.overdue],
        ['Upcoming', followUpMetrics.upcoming],
      ];
    }

    return {
      filename: `achievia-report-${reportTab}-${todayStr}.csv`,
      csv: [headers.join(','), ...rows.map((r) => r.join(','))].join('\n'),
    };
  }

  function exportCSV() {
    const { filename, csv } = buildReportCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    notify('Report exported as CSV.');
  }

  async function handleSaveReportToDrive() {
    if (needsAuth) {
      await onGoogleLogin();
      return;
    }
    const token = await getAccessToken();
    if (!token) {
      onRequireReauth();
      return;
    }
    const { filename, csv } = buildReportCsv();
    setSavingToDrive(true);
    try {
      await uploadTextFileToDrive(token, filename, csv, 'text/csv');
      setDb((prev) => ({
        ...prev,
        activities: [
          pushActivity('drive', `Saved report "${filename}" to Google Drive`),
          ...prev.activities,
        ],
      }));
      notify(`Saved "${filename}" to Google Drive.`);
      setDriveModalOpen(false);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearCachedToken();
        onRequireReauth();
      }
      notify(err instanceof Error ? err.message : 'Unable to save report to Drive.', 'error');
    } finally {
      setSavingToDrive(false);
    }
  }

  const tabs: { id: ReportTabId; label: string }[] = [
    { id: 'leadStatus', label: 'Lead Status Overview' },
    { id: 'leadSource', label: 'Lead Source Analysis' },
    { id: 'followup', label: 'Follow-up Performance' },
    { id: 'telecaller', label: 'Telecaller Performance' },
    { id: 'conversion', label: 'Admission Conversion Analysis' },
  ];

  const currentTabLabel = tabs.find((t) => t.id === reportTab)?.label || 'Report';

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-navy-900">Reports & Analytics</h2>
          <p className="text-xs text-slate-500">
            Real-time breakdowns across lead pipeline, acquisition sources, follow-up adherence, telecallers, and conversions.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setDriveModalOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-navy-900 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <HardDrive className="w-4 h-4 text-teal-700" /> Save to Drive
          </button>
          <button
            type="button"
            onClick={exportCSV}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setReportTab(t.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
              reportTab === t.id
                ? 'bg-teal-600 text-white border-teal-600'
                : 'bg-white text-slate-700 border-slate-200 hover:border-teal-500'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6">
        {reportTab === 'leadStatus' && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-navy-900 tabular-nums">
              Lead Status Overview ({db.leads.length} Total Leads)
            </h3>
            <div className="space-y-3.5">
              {leadStatusRows.map((r) => (
                <div key={r.label} className="space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold tabular-nums">
                    <span className="text-navy-900">{r.label}</span>
                    <span className="text-slate-600">
                      {r.count} leads ({r.pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-600 rounded-full transition-all"
                      style={{ width: `${r.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {reportTab === 'leadSource' && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-navy-900">Lead Source Analysis</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600 bg-slate-50">
                    <th className="py-3 px-4">Source Channel</th>
                    <th className="py-3 px-4 text-right">Leads Generated</th>
                    <th className="py-3 px-4 text-right">Converted</th>
                    <th className="py-3 px-4">Conversion Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {sourceRows.map((r) => (
                    <tr key={r.source}>
                      <td className="py-3 px-4 font-semibold text-navy-900">{r.source}</td>
                      <td className="py-3 px-4 text-right tabular-nums">{r.total}</td>
                      <td className="py-3 px-4 text-right font-semibold text-emerald-700 tabular-nums">
                        {r.converted}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-28 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-navy-800"
                              style={{ width: `${Math.min(100, Number(r.convPct))}%` }}
                            />
                          </div>
                          <span className="text-xs font-semibold tabular-nums">{r.convPct}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {reportTab === 'followup' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">Follow-up Performance</h3>
              <StatusBadge label={`${followUpCompletionRate}% Completion Rate`} tone="teal" />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Total Tasks</div>
                <div className="text-2xl font-bold text-navy-900 mt-1 tabular-nums">
                  {followUpMetrics.total}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200">
                <div className="text-xs text-emerald-800">Completed</div>
                <div className="text-2xl font-bold text-emerald-800 mt-1 tabular-nums">
                  {followUpMetrics.completed}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-amber-50 border border-amber-200">
                <div className="text-xs text-amber-800">Due Today</div>
                <div className="text-2xl font-bold text-amber-800 mt-1 tabular-nums">
                  {followUpMetrics.today}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-rose-50 border border-rose-200">
                <div className="text-xs text-rose-800">Overdue</div>
                <div className="text-2xl font-bold text-rose-800 mt-1 tabular-nums">
                  {followUpMetrics.overdue}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-sky-50 border border-sky-200">
                <div className="text-xs text-sky-800">Upcoming</div>
                <div className="text-2xl font-bold text-sky-800 mt-1 tabular-nums">
                  {followUpMetrics.upcoming}
                </div>
              </div>
            </div>
          </div>
        )}

        {reportTab === 'telecaller' && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-navy-900">Telecaller Performance</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600 bg-slate-50">
                    <th className="py-3 px-4">Team Member</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4 text-right">Assigned Leads</th>
                    <th className="py-3 px-4 text-right">Completed Calls</th>
                    <th className="py-3 px-4 text-right">Pending Calls</th>
                    <th className="py-3 px-4 text-right">Converted</th>
                    <th className="py-3 px-4 text-right">Conversion Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {telecallerRows.map((r) => (
                    <tr key={r.name}>
                      <td className="py-3 px-4 font-semibold text-navy-900">{r.name}</td>
                      <td className="py-3 px-4">
                        <StatusBadge label={r.role} />
                      </td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums">{r.leads}</td>
                      <td className="py-3 px-4 text-right text-teal-700 font-semibold tabular-nums">
                        {r.completedCalls}
                      </td>
                      <td className="py-3 px-4 text-right text-amber-700 font-semibold tabular-nums">
                        {r.pendingCalls}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-emerald-700 tabular-nums">
                        {r.converted}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-navy-900 tabular-nums">
                        {r.rate}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {reportTab === 'conversion' && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-navy-900 tabular-nums">
              Admission Conversion Analysis ({db.admissions.length} Applications)
            </h3>
            <div className="space-y-3">
              {admissionFunnel.map((f) => (
                <div
                  key={f.stage}
                  className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-4"
                >
                  <div className="w-48 font-semibold text-sm text-navy-900 shrink-0">{f.stage}</div>
                  <div className="flex-1 h-2.5 bg-white rounded-full border border-slate-200 overflow-hidden">
                    <div className="h-full bg-navy-800 rounded-full" style={{ width: `${f.pct}%` }} />
                  </div>
                  <div className="w-28 text-right text-xs font-bold text-slate-700 tabular-nums shrink-0">
                    {f.count} ({f.pct}%)
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Explicit Confirmation Modal for Saving Report to Google Drive */}
      <Modal
        open={driveModalOpen}
        onClose={() => setDriveModalOpen(false)}
        title="Save Report to Google Drive"
        size="sm"
      >
        <p className="text-sm text-slate-600 leading-relaxed">
          {needsAuth
            ? `Connect your Google account to save "${currentTabLabel}" as a CSV file in your Google Drive.`
            : `This will create "achievia-report-${reportTab}-${todayStr}.csv" (${currentTabLabel}) in your Google Drive.`}
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={() => setDriveModalOpen(false)}
            className="px-4 py-2 rounded-lg text-sm font-medium border border-slate-300 text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={savingToDrive}
            onClick={handleSaveReportToDrive}
            className="px-4 py-2 rounded-lg text-sm font-semibold bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-60"
          >
            {savingToDrive
              ? 'Saving...'
              : needsAuth
              ? 'Sign in with Google'
              : 'Confirm & Save'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
