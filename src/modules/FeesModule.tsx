import React, { useMemo, useState } from 'react';
import { FileDown, History, Plus } from 'lucide-react';
import { jsPDF } from 'jspdf';
import { EmptyState, Modal, StatusBadge } from '../components/UI';
import {
  COURSES,
  FEE_STATUSES,
  formatCurrency,
  formatDate,
  toLocalYMD,
  uid,
} from '../data/seedData';
import { CrmDatabase, FeeRecord } from '../types/crm';

export function FeesModule({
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
  const [statusFilter, setStatusFilter] = useState('All');
  const [payModal, setPayModal] = useState<FeeRecord | null>(null);
  const [historyModal, setHistoryModal] = useState<FeeRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('UPI / NEFT');
  const [addOpen, setAddOpen] = useState(false);
  const [newFee, setNewFee] = useState({
    studentName: '',
    course: COURSES[0],
    totalFees: '300000',
    paidAmount: '0',
  });

  const summary = useMemo(() => {
    const activeRecords = db.fees.filter((f) => f.status !== 'Refunded');
    const total = activeRecords.reduce((s, f) => s + Number(f.totalFees), 0);
    const collected = activeRecords.reduce((s, f) => s + Number(f.paidAmount), 0);
    const pending = activeRecords.reduce(
      (s, f) => s + Math.max(0, Number(f.totalFees) - Number(f.paidAmount)),
      0
    );
    const refunded = db.fees
      .filter((f) => f.status === 'Refunded')
      .reduce((s, f) => s + Number(f.paidAmount), 0);
    return { total, collected, pending, refunded };
  }, [db.fees]);

  function downloadFeeSummary(fee: FeeRecord) {
    const student = db.students.find(
      (s) => s.name.trim().toLowerCase() === fee.studentName.trim().toLowerCase()
        && s.enrolledCourse.trim().toLowerCase() === fee.course.trim().toLowerCase()
    ) || db.students.find(
      (s) => s.name.trim().toLowerCase() === fee.studentName.trim().toLowerCase()
    );
    const pending = fee.status === 'Refunded' ? 0 : Math.max(0, fee.totalFees - fee.paidAmount);
    // jsPDF's built-in Helvetica font may not render the Indian rupee glyph reliably.
    // Use an ASCII-safe INR label so amounts remain clear in every PDF viewer.
    const pdfMoney = (amount: number) =>
      `INR ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(amount || 0)}`;
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    doc.setFillColor(15, 35, 65);
    doc.rect(0, 0, pageWidth, 38, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(19);
    doc.text('ACHIEVIA EDUCATION', 15, 17);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text('STUDENT FEE STATEMENT', 15, 27);
    doc.setTextColor(35, 45, 60);
    doc.setFontSize(10);
    doc.text(`Statement Date: ${formatDate(toLocalYMD(new Date()))}`, pageWidth - 15, 48, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('Student Details', 15, 58);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    const details = [
      [`Student Name: ${fee.studentName}`, `Course: ${fee.course}`],
      [`Student ID: ${student?.studentCode || 'N/A'}`, `Fee Status: ${fee.status}`],
      [`Student Phone: ${student?.phone || 'N/A'}`, `Email: ${student?.email || 'N/A'}`],
      [`Guardian Name: ${student?.guardianName || 'N/A'}`, `Guardian Phone: ${student?.guardianPhone || 'N/A'}`],
    ];
    let y = 67;
    details.forEach((line) => {
      doc.text(line[0], 15, y);
      doc.text(line[1], pageWidth / 2 + 3, y);
      y += 9;
    });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('Fee Summary', 15, y + 5);
    y += 15;
    const rows = [
      ['Total Course Fees', pdfMoney(fee.totalFees)],
      ['Amount Paid', pdfMoney(fee.paidAmount)],
      ['Pending Balance', pdfMoney(pending)],
      ['Last Payment Date', fee.lastPaymentDate ? formatDate(fee.lastPaymentDate) : 'Not received'],
    ];
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    rows.forEach(([label, value], index) => {
      if (index % 2 === 0) {
        doc.setFillColor(242, 246, 250);
        doc.rect(15, y - 5, pageWidth - 30, 9, 'F');
      }
      doc.text(label, 18, y);
      doc.setFont('helvetica', 'bold');
      doc.text(value, pageWidth - 18, y, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      y += 10;
    });
    y += 10;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('Payment History', 15, y);
    y += 9;
    doc.setFontSize(9);
    doc.text('Date', 15, y);
    doc.text('Payment Mode', 55, y);
    doc.text('Reference', 112, y);
    doc.text('Amount', pageWidth - 15, y, { align: 'right' });
    y += 3;
    doc.setDrawColor(190, 200, 210);
    doc.line(15, y, pageWidth - 15, y);
    y += 7;
    doc.setFont('helvetica', 'normal');
    const payments = fee.payments || [];
    if (payments.length === 0) {
      doc.text('No payments recorded.', 15, y);
    } else {
      payments.forEach((payment) => {
        if (y > 265) {
          doc.addPage();
          y = 20;
        }
        doc.text(formatDate(payment.date), 15, y);
        doc.text(payment.mode || 'N/A', 55, y);
        doc.text(payment.reference || 'N/A', 112, y);
        doc.text(pdfMoney(payment.amount), pageWidth - 15, y, { align: 'right' });
        y += 8;
      });
    }
    doc.setFontSize(8);
    doc.setTextColor(110, 120, 130);
    doc.text('This is a computer-generated fee statement for information purposes.', 15, 285);
    doc.save(`Achievia-Fee-Summary-${fee.studentName.replace(/[^a-z0-9]/gi, '-')}.pdf`);
    notify('Fee summary PDF downloaded. You can now share it with the student or guardian.');
  }

  function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(payAmount);
    if (!payModal || amt <= 0) {
      notify('Enter a valid payment amount.', 'error');
      return;
    }

    const today = toLocalYMD(new Date());
    setDb((prev) => ({
      ...prev,
      fees: prev.fees.map((f) => {
        if (f.id !== payModal.id) return f;
        const nextPaid = Math.min(f.totalFees, f.paidAmount + amt);
        const nextStatus =
          nextPaid >= f.totalFees ? 'Paid' : nextPaid > 0 ? 'Partially Paid' : 'Pending';
        return {
          ...f,
          paidAmount: nextPaid,
          status: nextStatus,
          lastPaymentDate: today,
          payments: [
            ...(f.payments || []),
            {
              id: uid('pay'),
              amount: amt,
              date: today,
              mode: payMode,
              reference: `TXN-${Math.floor(90000 + Math.random() * 9999)}`,
            },
          ],
        };
      }),
      activities: [
        pushActivity('fee', `Recorded ${formatCurrency(amt)} payment from ${payModal.studentName}`),
        ...prev.activities,
      ],
    }));

    notify(`Payment of ${formatCurrency(amt)} recorded for ${payModal.studentName}.`);
    setPayModal(null);
    setPayAmount('');
  }

  function handleRefund(fee: FeeRecord) {
    setDb((prev) => ({
      ...prev,
      fees: prev.fees.map((f) => (f.id === fee.id ? { ...f, status: 'Refunded' } : f)),
      activities: [
        pushActivity('fee', `Marked fee account for ${fee.studentName} as Refunded`),
        ...prev.activities,
      ],
    }));
    notify(`Fee record for ${fee.studentName} marked as Refunded.`, 'info');
  }

  function handleCreateFee(e: React.FormEvent) {
    e.preventDefault();
    if (!newFee.studentName.trim()) return;
    const tot = Number(newFee.totalFees) || 0;
    const pd = Math.min(tot, Number(newFee.paidAmount) || 0);
    const st = pd >= tot && tot > 0 ? 'Paid' : pd > 0 ? 'Partially Paid' : 'Pending';
    const today = toLocalYMD(new Date());

    const record: FeeRecord = {
      id: uid('fee'),
      studentName: newFee.studentName.trim(),
      course: newFee.course,
      totalFees: tot,
      paidAmount: pd,
      status: st,
      lastPaymentDate: pd > 0 ? today : '',
      payments:
        pd > 0
          ? [
              {
                id: uid('pay'),
                amount: pd,
                date: today,
                mode: 'Initial Deposit',
                reference: `TXN-${Math.floor(90000 + Math.random() * 9999)}`,
              },
            ]
          : [],
    };

    setDb((prev) => ({
      ...prev,
      fees: [record, ...prev.fees],
      activities: [
        pushActivity('fee', `Generated fee invoice for ${record.studentName} (${formatCurrency(tot)})`),
        ...prev.activities,
      ],
    }));
    notify(`Fee record created for ${record.studentName}.`);
    setAddOpen(false);
    setNewFee({ studentName: '', course: COURSES[0], totalFees: '300000', paidAmount: '0' });
  }

  const q = globalSearch.toLowerCase().trim();
  const filtered = db.fees.filter((f) => {
    const matchS = statusFilter === 'All' || f.status === statusFilter;
    const matchQ =
      !q || f.studentName.toLowerCase().includes(q) || f.course.toLowerCase().includes(q);
    return matchS && matchQ;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-navy-900">Fee Management</h2>
          <p className="text-xs text-slate-500">
            Track total fees, paid amounts, pending balances, installment receipts, and refunds.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" /> Add Fee Record
        </button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs font-semibold text-slate-500">Total Fees Collectible</div>
          <div className="text-2xl font-bold text-navy-900 mt-1 tabular-nums">
            {formatCurrency(summary.total)}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs font-semibold text-slate-500">Paid Amount</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
            {formatCurrency(summary.collected)}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs font-semibold text-slate-500">Pending Amount</div>
          <div className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">
            {formatCurrency(summary.pending)}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs font-semibold text-slate-500">Refunded Amount</div>
          <div className="text-2xl font-bold text-slate-700 mt-1 tabular-nums">
            {formatCurrency(summary.refunded)}
          </div>
        </div>
      </div>

      {/* Status Filter Buttons */}
      <div className="flex flex-wrap gap-2">
        {['All', ...FEE_STATUSES].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
              statusFilter === st
                ? 'bg-navy-900 text-white border-navy-900'
                : 'bg-white text-slate-600 border-slate-200 hover:border-teal-500'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No fee records found"
          description="Try another fee status filter or create a new student fee record."
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Student & Course</th>
                  <th className="py-3 px-4 text-right">Total Fees</th>
                  <th className="py-3 px-4 text-right">Paid Amount</th>
                  <th className="py-3 px-4 text-right">Pending Amount</th>
                  <th className="py-3 px-4">Fee Status</th>
                  <th className="py-3 px-4">Last Payment</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((f) => {
                  const pendingAmt =
                    f.status === 'Refunded' ? 0 : Math.max(0, f.totalFees - f.paidAmount);
                  return (
                    <tr key={f.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-navy-900">{f.studentName}</div>
                        <div className="text-xs text-slate-500">{f.course}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-navy-900 tabular-nums whitespace-nowrap">
                        {formatCurrency(f.totalFees)}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                        {formatCurrency(f.paidAmount)}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-amber-700 tabular-nums whitespace-nowrap">
                        {formatCurrency(pendingAmt)}
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge label={f.status} />
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {formatDate(f.lastPaymentDate)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => downloadFeeSummary(f)}
                            aria-label={`Download fee summary PDF for ${f.studentName}`}
                            title="Download fee summary PDF"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-100 transition-colors text-xs font-semibold whitespace-nowrap"
                          >
                            <FileDown className="w-4 h-4" />
                            Download PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => setHistoryModal(f)}
                            aria-label={`Payment history for ${f.studentName}`}
                            className="p-1.5 rounded-md text-slate-500 hover:text-navy-900 hover:bg-slate-100 transition-colors"
                          >
                            <History className="w-4 h-4" />
                          </button>
                          {f.status !== 'Paid' && f.status !== 'Refunded' && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayModal(f);
                                setPayAmount(String(pendingAmt));
                              }}
                              className="px-3 py-1.5 rounded-md bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                            >
                              Record Payment
                            </button>
                          )}
                          {f.paidAmount > 0 && f.status !== 'Refunded' && (
                            <button
                              type="button"
                              onClick={() => handleRefund(f)}
                              className="px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors whitespace-nowrap"
                            >
                              Refund
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Payment History Modal */}
      <Modal
        open={!!historyModal}
        onClose={() => setHistoryModal(null)}
        title="Payment Ledger"
        subtitle={historyModal ? `${historyModal.studentName} · ${historyModal.course}` : ''}
        size="md"
      >
        {historyModal && (
          <div className="space-y-4">
            {historyModal.payments.length === 0 ? (
              <p className="text-sm text-slate-500">No payments recorded yet.</p>
            ) : (
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                {historyModal.payments.map((p) => (
                  <div key={p.id} className="p-3 flex items-center justify-between text-sm">
                    <div>
                      <div className="font-semibold text-navy-900">{p.mode}</div>
                      <div className="text-xs text-slate-400 tabular-nums">
                        {formatDate(p.date)} · {p.reference || 'Receipt logged'}
                      </div>
                    </div>
                    <div className="font-bold text-emerald-700 tabular-nums">
                      {formatCurrency(p.amount)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={!!payModal}
        onClose={() => setPayModal(null)}
        title="Record Fee Payment"
        subtitle={
          payModal
            ? `${payModal.studentName} · Pending: ${formatCurrency(payModal.totalFees - payModal.paidAmount)}`
            : ''
        }
        size="sm"
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Amount (INR) *
            </label>
            <input
              required
              type="number"
              min="1"
              max={payModal ? payModal.totalFees - payModal.paidAmount : undefined}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Mode</label>
            <select
              value={payMode}
              onChange={(e) => setPayMode(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option>UPI / NEFT</option>
              <option>Bank Transfer</option>
              <option>Credit / Debit Card</option>
              <option>Demand Draft / Cheque</option>
            </select>
          </div>
          <div className="pt-4 flex justify-end gap-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setPayModal(null)}
              className="px-4 py-2 rounded-lg text-sm font-medium border border-slate-300 text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg text-sm font-semibold bg-teal-600 text-white hover:bg-teal-700"
            >
              Confirm Payment
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Fee Record Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="New Student Fee Record" size="md">
        <form onSubmit={handleCreateFee} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Student Name *
            </label>
            <input
              list="fee-student-names"
              required
              type="text"
              value={newFee.studentName}
              onChange={(e) => setNewFee({ ...newFee, studentName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <datalist id="fee-student-names">
              {db.students.map((s) => (
                <option key={s.id} value={s.name} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Course</label>
            <select
              value={newFee.course}
              onChange={(e) => setNewFee({ ...newFee, course: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {COURSES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Total Fees (INR)
              </label>
              <input
                required
                type="number"
                min="0"
                value={newFee.totalFees}
                onChange={(e) => setNewFee({ ...newFee, totalFees: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Initial Paid Amount
              </label>
              <input
                type="number"
                min="0"
                value={newFee.paidAmount}
                onChange={(e) => setNewFee({ ...newFee, paidAmount: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
          </div>
          <div className="pt-4 flex justify-end gap-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="px-4 py-2 rounded-lg text-sm font-medium border border-slate-300 text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg text-sm font-semibold bg-teal-600 text-white hover:bg-teal-700"
            >
              Create Record
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
