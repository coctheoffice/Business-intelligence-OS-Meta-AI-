import React, { useMemo, useState } from 'react';
import { Mail, PhoneCall, Plus, Trash2, Users, Video } from 'lucide-react';
import { CommunicationLog, Customer, Workflow } from '../types/os';

interface CustomersViewProps {
  customers: Customer[];
  workflows: Workflow[];
  communications: CommunicationLog[];
  globalSearch?: string;
  onCreateCustomer: (input: {
    name: string;
    company: string;
    email: string;
    phone: string;
    tier: Customer['tier'];
    industry: string;
    slaHours: number;
    monthlyValue: number;
    notes: string;
  }) => Promise<void>;
  onDeleteCustomer: (id: string) => Promise<void>;
  onQuickDial: (customerId: string) => void;
  onQuickEmail: (customerId: string) => void;
  onQuickVideoCall: (customerId: string) => void;
}

export const CustomersView: React.FC<CustomersViewProps> = ({
  customers,
  workflows,
  communications,
  globalSearch = '',
  onCreateCustomer,
  onDeleteCustomer,
  onQuickDial,
  onQuickEmail,
  onQuickVideoCall,
}) => {
  const [selectedId, setSelectedId] = useState<string>(customers[0]?.id || '');
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [tier, setTier] = useState<Customer['tier']>('Enterprise');
  const [industry, setIndustry] = useState('');
  const [slaHours, setSlaHours] = useState(4);
  const [monthlyValue, setMonthlyValue] = useState(12000);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const filteredCustomers = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.company.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
    );
  }, [customers, globalSearch]);

  const activeCustomer =
    filteredCustomers.find((c) => c.id === selectedId) || filteredCustomers[0] || null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !company.trim() || !email.trim() || !phone.trim()) return;
    setSaving(true);
    try {
      await onCreateCustomer({
        name: name.trim(),
        company: company.trim(),
        email: email.trim(),
        phone: phone.trim(),
        tier,
        industry: industry.trim() || 'Enterprise Services',
        slaHours,
        monthlyValue,
        notes: notes.trim(),
      });
      setName('');
      setCompany('');
      setEmail('');
      setPhone('');
      setIndustry('');
      setNotes('');
      setShowForm(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col lg:flex-row min-h-[680px] lg:h-[calc(100vh-112px)]">
      {/* LEFT PANE: Outlook People Directory */}
      <aside className="w-full lg:w-80 xl:w-96 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 flex flex-col shrink-0">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              People &amp; Accounts ({filteredCustomers.length})
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Customized SLA &amp; workflow contacts
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowForm((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] rounded-md transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showForm ? 'Cancel' : 'New contact'}</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {filteredCustomers.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Users className="w-7 h-7 text-slate-400 mx-auto" />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No contacts yet. Click &ldquo;New contact&rdquo; to add one.
              </p>
            </div>
          ) : (
            filteredCustomers.map((cust) => {
              const isSelected = !showForm && activeCustomer?.id === cust.id;
              return (
                <button
                  key={cust.id}
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setSelectedId(cust.id);
                  }}
                  className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                    isSelected
                      ? 'bg-[#EBF3FC] dark:bg-blue-950/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {cust.avatarUrl ? (
                      <img
                        src={cust.avatarUrl}
                        alt={cust.name}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0">
                        {cust.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {cust.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {cust.company} · {cust.tier}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                    {cust.slaHours}h SLA
                  </span>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* RIGHT PANE: Outlook Contact Card or New Contact Form */}
      <section className="flex-1 overflow-y-auto p-6">
        {showForm ? (
          <div className="max-w-2xl space-y-5">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              New Customer Contact
            </h3>
            <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Primary Contact Name"
                required
                className="px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              />
              <input
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Company Name"
                required
                className="px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Contact Email"
                required
                className="px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              />
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone (+1 ...)"
                required
                className="px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              />
              <input
                type="text"
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                placeholder="Industry"
                className="px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              />
              <select
                value={tier}
                onChange={(e) => setTier(e.target.value as Customer['tier'])}
                className="px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              >
                <option value="Enterprise">Enterprise Tier</option>
                <option value="Strategic">Strategic Tier</option>
                <option value="Growth">Growth Tier</option>
              </select>
              <div className="space-y-1">
                <label className="text-xs text-slate-500">SLA Target (Hours)</label>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={slaHours}
                  onChange={(e) => setSlaHours(Number(e.target.value))}
                  className="w-full px-3.5 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-slate-500">Monthly Contract ($)</label>
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={monthlyValue}
                  onChange={(e) => setMonthlyValue(Number(e.target.value))}
                  className="w-full px-3.5 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Custom solution notes & workflow playbook..."
                className="md:col-span-2 px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              />
              <div className="md:col-span-2 flex gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] disabled:opacity-50 rounded-md"
                >
                  {saving ? 'Saving...' : 'Save Contact'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-md"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        ) : !activeCustomer ? (
          <div className="h-full flex items-center justify-center text-sm text-slate-500">
            Select a contact to view account details, workflows, and communication history.
          </div>
        ) : (
          <div className="max-w-3xl space-y-6">
            {/* Contact Header Card */}
            <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-4">
                {activeCustomer.avatarUrl ? (
                  <img
                    src={activeCustomer.avatarUrl}
                    alt={activeCustomer.name}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-[#EBF3FC] dark:bg-blue-950 flex items-center justify-center text-lg font-bold text-[#0F6CBD] dark:text-blue-300">
                    {activeCustomer.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                    {activeCustomer.name}
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    {activeCustomer.company} · {activeCustomer.industry}
                  </p>
                  <p className="text-xs font-mono tabular-nums text-slate-500 mt-1">
                    {activeCustomer.tier} · {activeCustomer.slaHours}h SLA · $
                    {activeCustomer.monthlyValue.toLocaleString()}/mo
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onQuickEmail(activeCustomer.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] rounded-md"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Send Mail</span>
                </button>
                <button
                  type="button"
                  onClick={() => onQuickDial(activeCustomer.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
                >
                  <PhoneCall className="w-3.5 h-3.5 text-[#0F6CBD]" />
                  <span>Call</span>
                </button>
                <button
                  type="button"
                  onClick={() => onQuickVideoCall(activeCustomer.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
                >
                  <Video className="w-3.5 h-3.5 text-[#0F6CBD]" />
                  <span>Video</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteCustomer(activeCustomer.id)}
                  aria-label={`Delete ${activeCustomer.company}`}
                  className="p-1.5 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Contact Info Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-6 border-b border-slate-200 dark:border-slate-800 text-sm">
              <div>
                <p className="text-xs text-slate-500 mb-1">Email</p>
                <p className="font-mono text-xs text-slate-900 dark:text-slate-100">
                  {activeCustomer.email}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-1">Direct Phone</p>
                <p className="font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100">
                  {activeCustomer.phone}
                </p>
              </div>
            </div>

            {activeCustomer.notes && (
              <div className="space-y-1.5 pb-6 border-b border-slate-200 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Custom Solution Playbook
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {activeCustomer.notes}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Linked Workflows ({workflows.filter((w) => w.customerId === activeCustomer.id).length})
                </p>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {workflows
                    .filter((w) => w.customerId === activeCustomer.id)
                    .map((w) => (
                      <div key={w.id} className="py-2 flex items-center justify-between text-xs">
                        <span className="text-slate-800 dark:text-slate-200 truncate">{w.name}</span>
                        <span className="font-mono tabular-nums text-slate-500 shrink-0">
                          {w.runsCount} runs
                        </span>
                      </div>
                    ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Recent Communications ({communications.filter((c) => c.customerId === activeCustomer.id).length})
                </p>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {communications
                    .filter((c) => c.customerId === activeCustomer.id)
                    .slice(0, 4)
                    .map((c) => (
                      <div key={c.id} className="py-2 text-xs">
                        <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          {c.subject}
                        </p>
                        <p className="text-slate-500 capitalize">
                          {c.direction} {c.channel} · {c.status.replace(/_/g, ' ')}
                        </p>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
