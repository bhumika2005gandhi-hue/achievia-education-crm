import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { EmptyState, Modal, StatusBadge } from '../components/UI';
import { formatCurrency, LEAD_SOURCES, toLocalYMD, uid } from '../data/seedData';
import { CrmDatabase, LeadSource } from '../types/crm';

export function CampaignsModule({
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
  const [channelFilter, setChannelFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    channel: LEAD_SOURCES[0] as LeadSource,
    budget: '25000',
    notes: '',
  });

  function handleAddCampaign(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return;
    const newCamp = {
      id: uid('camp'),
      name: form.name.trim(),
      channel: form.channel,
      budget: Number(form.budget) || 0,
      status: 'Active' as const,
      startDate: toLocalYMD(new Date()),
      notes: form.notes,
    };
    setDb((prev) => ({
      ...prev,
      campaigns: [newCamp, ...prev.campaigns],
      activities: [
        pushActivity('campaign', `Added campaign "${newCamp.name}" (${newCamp.channel})`),
        ...prev.activities,
      ],
    }));
    notify(`Campaign "${newCamp.name}" added.`);
    setModalOpen(false);
    setForm({ name: '', channel: LEAD_SOURCES[0], budget: '25000', notes: '' });
  }

  function toggleStatus(id: string) {
    setDb((prev) => ({
      ...prev,
      campaigns: prev.campaigns.map((c) =>
        c.id === id ? { ...c, status: c.status === 'Active' ? 'Paused' : 'Active' } : c
      ),
    }));
    notify('Campaign status updated.', 'info');
  }

  const enriched = db.campaigns.map((c) => {
    const matchedLeads = db.leads.filter(
      (l) => l.campaignName === c.name || (l.leadSource === c.channel && !l.campaignName)
    );
    const leadsCount = matchedLeads.length;
    const qualified = matchedLeads.filter((l) =>
      ['Qualified', 'Counseling Done', 'Converted'].includes(l.leadStatus)
    ).length;
    const converted = matchedLeads.filter((l) => l.leadStatus === 'Converted').length;
    const cpl = leadsCount > 0 ? Math.round(c.budget / leadsCount) : c.budget;
    const convRate = leadsCount > 0 ? ((converted / leadsCount) * 100).toFixed(1) : '0.0';
    return { ...c, leadsCount, qualified, converted, cpl, convRate };
  });

  const q = globalSearch.toLowerCase().trim();
  const filtered = enriched.filter((c) => {
    const matchChan = channelFilter === 'All' || c.channel === channelFilter;
    const matchQ =
      !q || c.name.toLowerCase().includes(q) || c.channel.toLowerCase().includes(q);
    return matchChan && matchQ;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-navy-900">Campaign Tracking</h2>
          <p className="text-xs text-slate-500">
            Measure lead volume and admission conversions across Facebook, Instagram, Google Ads, Website, Walk-in, Referral, and Organic.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" /> Add Campaign
        </button>
      </div>

      {/* Channel Filter Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {LEAD_SOURCES.map((src) => {
          const count = db.leads.filter((l) => l.leadSource === src).length;
          const active = channelFilter === src;
          return (
            <button
              key={src}
              type="button"
              onClick={() => setChannelFilter(active ? 'All' : src)}
              className={`p-3.5 rounded-xl border text-left transition-colors ${
                active
                  ? 'bg-navy-900 text-white border-navy-900'
                  : 'bg-white border-slate-200 hover:border-teal-500'
              }`}
            >
              <div className={`text-xs font-semibold truncate ${active ? 'text-teal-300' : 'text-slate-500'}`}>
                {src}
              </div>
              <div className="text-xl font-bold mt-1 tabular-nums">{count}</div>
              <div className={`text-xs ${active ? 'text-slate-300' : 'text-slate-400'}`}>Leads</div>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No campaigns match this filter"
          description="Clear the channel filter or add a new tracking campaign."
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Campaign Name</th>
                  <th className="py-3 px-4">Channel</th>
                  <th className="py-3 px-4 text-right">Budget</th>
                  <th className="py-3 px-4 text-right">Leads</th>
                  <th className="py-3 px-4 text-right">Qualified</th>
                  <th className="py-3 px-4 text-right">Conversions</th>
                  <th className="py-3 px-4 text-right">Cost / Lead</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-navy-900">{c.name}</div>
                      <div className="text-xs text-slate-400">{c.notes}</div>
                    </td>
                    <td className="py-3 px-4 font-medium text-navy-800 whitespace-nowrap">
                      {c.channel}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                      {formatCurrency(c.budget)}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-navy-900 tabular-nums">
                      {c.leadsCount}
                    </td>
                    <td className="py-3 px-4 text-right text-indigo-700 font-semibold tabular-nums">
                      {c.qualified}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                      <span className="font-bold text-emerald-700">{c.converted}</span>
                      <span className="text-xs text-slate-400 ml-1">({c.convRate}%)</span>
                    </td>
                    <td className="py-3 px-4 text-right text-xs font-medium text-slate-600 tabular-nums whitespace-nowrap">
                      {formatCurrency(c.cpl)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge label={c.status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => toggleStatus(c.id)}
                        className="px-2.5 py-1 rounded-md text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
                      >
                        {c.status === 'Active' ? 'Pause' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Tracking Campaign" size="md">
        <form onSubmit={handleAddCampaign} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Campaign Name *</label>
            <input
              required
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g., Fall 2026 Engineering Promo"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Channel</label>
              <select
                value={form.channel}
                onChange={(e) => setForm({ ...form, channel: e.target.value as LeadSource })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {LEAD_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Allocated Budget (INR)
              </label>
              <input
                type="number"
                min="0"
                value={form.budget}
                onChange={(e) => setForm({ ...form, budget: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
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
              Save Campaign
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
