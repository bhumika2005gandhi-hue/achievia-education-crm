import {
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  GraduationCap,
  HardDrive,
  Megaphone,
  PhoneCall,
  UserPlus,
  Users,
} from 'lucide-react';
import { LeadSourceDonut, MonthlyAdmissionsChart } from '../components/Charts';
import { StatusBadge } from '../components/UI';
import { formatDate, LEAD_SOURCES, toLocalYMD } from '../data/seedData';
import { CrmDatabase, ModuleId } from '../types/crm';

export function DashboardModule({
  db,
  setActiveModule,
  globalSearch,
}: {
  db: CrmDatabase;
  setActiveModule: (id: ModuleId) => void;
  globalSearch: string;
}) {
  const totalLeads = db.leads.length;
  const newEnquiries = db.leads.filter((l) => l.leadStatus === 'New Enquiry').length;
  const qualifiedLeads = db.leads.filter((l) =>
    ['Qualified', 'Counseling Done', 'Converted'].includes(l.leadStatus)
  ).length;
  const confirmedAdmissions = db.admissions.filter((a) => a.stage === 'Admission Confirmed').length;
  const pendingFollowUps = db.followUps.filter((f) => f.status === 'Pending').length;
  const conversionRate = totalLeads > 0 ? ((confirmedAdmissions / totalLeads) * 100).toFixed(1) : '0.0';

  const kpis: {
    label: string;
    value: string | number;
    sub: string;
    target: ModuleId;
    icon: typeof Users;
    accent: string;
  }[] = [
    {
      label: 'Total Leads',
      value: totalLeads,
      sub: 'Active intake pipeline',
      target: 'leads',
      icon: Users,
      accent: 'text-navy-800 bg-navy-50',
    },
    {
      label: 'New Enquiries',
      value: newEnquiries,
      sub: 'Awaiting first contact',
      target: 'leads',
      icon: UserPlus,
      accent: 'text-sky-700 bg-sky-50',
    },
    {
      label: 'Qualified Leads',
      value: qualifiedLeads,
      sub: 'Counseling & admission ready',
      target: 'leads',
      icon: ClipboardList,
      accent: 'text-indigo-700 bg-indigo-50',
    },
    {
      label: 'Confirmed Admissions',
      value: confirmedAdmissions,
      sub: 'Verified & seats locked',
      target: 'admissions',
      icon: CheckCircle2,
      accent: 'text-emerald-700 bg-emerald-50',
    },
    {
      label: 'Pending Follow-ups',
      value: pendingFollowUps,
      sub: 'Scheduled counselor calls',
      target: 'followups',
      icon: CalendarClock,
      accent: 'text-amber-700 bg-amber-50',
    },
    {
      label: 'Conversion Rate',
      value: `${conversionRate}%`,
      sub: 'Confirmed vs total leads',
      target: 'reports',
      icon: GraduationCap,
      accent: 'text-teal-700 bg-teal-50',
    },
  ];

  const currentMonthLabel = new Date().toLocaleDateString('en-IN', { month: 'short' });
  const monthlyData = [
    ...db.monthlyBaseline,
    { month: currentMonthLabel, enquiries: totalLeads, admissions: confirmedAdmissions },
  ];

  const sourceData = LEAD_SOURCES.map((src) => ({
    label: src,
    value: db.leads.filter((l) => l.leadSource === src).length,
  }));

  const q = globalSearch.toLowerCase().trim();
  const filteredActivities = q
    ? db.activities.filter(
        (a) => a.message.toLowerCase().includes(q) || a.actor.toLowerCase().includes(q)
      )
    : db.activities;

  const today = toLocalYMD(new Date());
  const urgentFollowUps = db.followUps
    .filter((f) => f.status === 'Pending')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 5);

  const activityIcon = (type: string) => {
    switch (type) {
      case 'fee':
        return <CreditCard className="w-4 h-4" />;
      case 'followup':
        return <PhoneCall className="w-4 h-4" />;
      case 'admission':
        return <GraduationCap className="w-4 h-4" />;
      case 'campaign':
        return <Megaphone className="w-4 h-4" />;
      case 'drive':
        return <HardDrive className="w-4 h-4" />;
      default:
        return <Users className="w-4 h-4" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Executive Intake Header */}
      <div className="bg-navy-900 rounded-xl p-6 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 border border-navy-800">
        <div>
          <p className="text-xs font-medium text-teal-300">Academic Cycle 2026–27 · Admissions Overview</p>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight mt-1 text-balance">
            Admissions & Counseling Command Center
          </h2>
          <p className="text-sm text-slate-300 mt-1">
            Monitor incoming student enquiries, telecaller follow-ups, admission stages, and fee collections.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setActiveModule('leads')}
            className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
          >
            Manage Leads
          </button>
          <button
            type="button"
            onClick={() => setActiveModule('followups')}
            className="px-4 py-2 rounded-lg bg-navy-800 hover:bg-navy-700 text-slate-100 font-semibold text-sm border border-navy-700 transition-colors whitespace-nowrap shrink-0 tabular-nums"
          >
            Follow-up Queue ({pendingFollowUps})
          </button>
        </div>
      </div>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {kpis.map((k) => {
          const IconComp = k.icon;
          return (
            <button
              key={k.label}
              type="button"
              onClick={() => setActiveModule(k.target)}
              className="text-left bg-white p-4 rounded-xl border border-slate-200 hover:border-teal-500 transition-colors group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-500 truncate">{k.label}</span>
                <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${k.accent}`}>
                  <IconComp className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl font-bold text-navy-900 mt-2.5 tabular-nums group-hover:text-teal-700 transition-colors">
                {k.value}
              </div>
              <div className="text-xs text-slate-400 mt-1 truncate">{k.sub}</div>
            </button>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-navy-900">Monthly Enquiries & Admissions</h3>
              <p className="text-xs text-slate-500">6-month student intake conversion trend</p>
            </div>
            <span className="text-xs font-medium text-slate-500">Updated live</span>
          </div>
          <MonthlyAdmissionsChart data={monthlyData} />
        </div>

        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-navy-900">Lead Source Breakdown</h3>
              <p className="text-xs text-slate-500">Distribution across 7 acquisition channels</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveModule('campaigns')}
              className="text-xs font-semibold text-teal-700 hover:underline whitespace-nowrap shrink-0"
            >
              View Campaigns
            </button>
          </div>
          <LeadSourceDonut items={sourceData} />
        </div>
      </div>

      {/* Recent Activities & Follow-ups Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-navy-900">Recent Activities</h3>
              <p className="text-xs text-slate-500">Latest updates across leads, admissions, and fees</p>
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {filteredActivities.slice(0, 6).map((act) => (
              <div key={act.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                <div className="w-8 h-8 rounded-lg bg-navy-50 text-navy-800 flex items-center justify-center shrink-0 mt-0.5">
                  {activityIcon(act.type)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-800">{act.message}</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {act.actor} · {act.time}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-navy-900">Priority Follow-ups</h3>
              <p className="text-xs text-slate-500">Overdue and upcoming counselor tasks</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveModule('followups')}
              className="text-xs font-semibold text-teal-700 hover:underline whitespace-nowrap shrink-0"
            >
              Open Queue
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {urgentFollowUps.map((f) => {
              const statusLabel =
                f.dueDate < today ? 'Overdue' : f.dueDate === today ? 'Due Today' : 'Upcoming';
              return (
                <div key={f.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-navy-900 truncate">{f.contactName}</span>
                      <StatusBadge label={statusLabel} />
                    </div>
                    <p className="text-xs text-slate-600 truncate mt-1">{f.task}</p>
                    <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                      {f.assignedTo} · {formatDate(f.dueDate)} · {f.dueTime}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
