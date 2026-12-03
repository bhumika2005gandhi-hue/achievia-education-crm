import React, { useMemo, useState } from 'react';
import { MessageCircle, Send, ShieldCheck } from 'lucide-react';
import { CrmDatabase } from '../types/crm';

type Contact = { id: string; name: string; phone: string; course: string; kind: 'Lead' | 'Student' | 'Guardian' };

const templates = {
  'Fee Reminder': (name: string, course: string) => `Hello ${name}, this is a gentle reminder from Achievia Education regarding the pending fee for ${course}. Please contact our office for the fee details. Thank you.`,
  'Follow-up': (name: string, course: string) => `Hello ${name}, greetings from Achievia Education! We are following up on your enquiry for ${course}. Please let us know a convenient time to connect. Thank you.`,
  'Admission Enquiry': (name: string, course: string) => `Hello ${name}, thank you for your interest in ${course} at Achievia Education. Our counselling team would be happy to guide you through the admission process. Please reply here if you need any information.`,
};

export function WhatsAppModule({ db, notify }: { db: CrmDatabase; notify: (msg: string, tone?: 'success' | 'info' | 'error') => void }) {
  const contacts = useMemo<Contact[]>(() => {
    const normalizePhone = (phone: string) => (phone || '').replace(/\\D/g, '').replace(/^91(?=\\d{10}$)/, '');
    const studentContacts: Contact[] = db.students.map((x) => ({
      id: `student-${x.id}`, name: x.name, phone: x.phone, course: x.enrolledCourse, kind: 'Student',
    }));
    const studentPhones = new Set(studentContacts.map((x) => normalizePhone(x.phone)).filter(Boolean));

    // Converted leads already exist as students, so keep them only in the Students group.
    const seenLeadPhones = new Set<string>();
    const leadContacts: Contact[] = db.leads
      .filter((x) => {
        const phone = normalizePhone(x.phone);
        if (x.status === 'Converted' || (phone && studentPhones.has(phone))) return false;
        if (phone && seenLeadPhones.has(phone)) return false;
        if (phone) seenLeadPhones.add(phone);
        return true;
      })
      .map((x) => ({ id: `lead-${x.id}`, name: x.studentName, phone: x.phone, course: x.interestedCourse, kind: 'Lead' }));

    const usedPhones = new Set([...studentContacts, ...leadContacts].map((x) => normalizePhone(x.phone)).filter(Boolean));
    const guardianContacts: Contact[] = db.students.flatMap((x) => x.guardianPhone ? [{
      id: `guardian-${x.id}`,
      name: !x.guardianName || x.guardianName === 'Pending Update' ? `${x.name}'s Guardian (name not updated)` : x.guardianName,
      phone: x.guardianPhone,
      course: x.enrolledCourse,
      kind: 'Guardian' as const,
    }] : []).filter((x) => {
      const phone = normalizePhone(x.phone);
      if (!phone || usedPhones.has(phone)) return false;
      usedPhones.add(phone);
      return true;
    });

    return [...leadContacts, ...studentContacts, ...guardianContacts];
  }, [db.leads, db.students]);
  const [contactId, setContactId] = useState(contacts[0]?.id || '');
  const [template, setTemplate] = useState<keyof typeof templates>('Follow-up');
  const selected = contacts.find((x) => x.id === contactId);
  const [message, setMessage] = useState('');
  const defaultMessage = selected ? templates[template](selected.name, selected.course) : '';
  const currentMessage = message || defaultMessage;
  const phoneDigits = (selected?.phone || '').replace(/\D/g, '');
  const whatsappNumber = phoneDigits.length === 10 ? `91${phoneDigits}` : phoneDigits;
  const validNumber = whatsappNumber.length >= 11 && whatsappNumber.length <= 15;

  function changeTemplate(value: keyof typeof templates) {
    setTemplate(value);
    setMessage('');
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-navy-900">WhatsApp Messages</h2>
        <p className="text-xs text-slate-500 mt-1">Prepare fee reminders and student follow-ups from CRM contact records.</p>
      </div>
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex gap-3">
        <ShieldCheck className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-900">
          <strong>Demo / Click-to-chat mode:</strong> This opens WhatsApp with a pre-filled message. It does not send automatically and is not the official WhatsApp Business API connection.
        </div>
      </div>
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 max-w-3xl">
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-700">Select student / lead / guardian</label>
          <select value={contactId} onChange={(e) => { setContactId(e.target.value); setMessage(''); }} className="block w-full min-w-0 min-h-12 px-4 py-3 text-sm leading-6 border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500">
            {contacts.length === 0 && <option value="">No contacts available</option>}
            {db.leads.length > 0 && <optgroup label="LEADS — New enquiries">
              {contacts.filter((x) => x.kind === 'Lead').map((x) => <option key={x.id} value={x.id}>LEAD  |  {x.name}  |  {x.phone || 'No phone'}</option>)}
            </optgroup>}
            {db.students.length > 0 && <optgroup label="STUDENTS — Enrolled students">
              {contacts.filter((x) => x.kind === 'Student').map((x) => <option key={x.id} value={x.id}>STUDENT  |  {x.name}  |  {x.phone || 'No phone'}</option>)}
            </optgroup>}
            {contacts.some((x) => x.kind === 'Guardian') && <optgroup label="GUARDIANS — Parent / guardian contacts">
              {contacts.filter((x) => x.kind === 'Guardian').map((x) => <option key={x.id} value={x.id}>GUARDIAN  |  {x.name}  |  {x.phone || 'No phone'}</option>)}
            </optgroup>}
          </select>
        </div>
        {selected && <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="min-w-0 rounded-lg bg-slate-50 border border-slate-100 p-3"><div className="text-[11px] text-slate-500">Contact number</div><div className="text-sm font-semibold text-slate-800 mt-1 break-all tabular-nums">{selected.phone || 'Not available'}</div></div>
          <div className="min-w-0 rounded-lg bg-slate-50 border border-slate-100 p-3"><div className="text-[11px] text-slate-500">Course</div><div className="text-sm font-semibold text-slate-800 mt-1 break-words">{selected.course || '—'}</div></div>
        </div>}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Message template</label>
          <select value={template} onChange={(e) => changeTemplate(e.target.value as keyof typeof templates)} className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white">
            {Object.keys(templates).map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Message preview / edit</label>
          <textarea rows={6} value={currentMessage} onChange={(e) => setMessage(e.target.value)} className="w-full px-3 py-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500" placeholder="Select a contact to prepare a message..." />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500">Please verify the phone number before opening WhatsApp.</span>
          <button type="button" disabled={!selected || !validNumber || !currentMessage.trim()} onClick={() => { const url = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(currentMessage)}`; window.open(url, '_blank', 'noopener,noreferrer'); notify('WhatsApp chat opened. Review and send the message in WhatsApp.', 'info'); }} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-green-600 hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold">
            <MessageCircle className="w-4 h-4" /> Open WhatsApp <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
