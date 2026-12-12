import React, { useState } from 'react';
import { CheckCircle2, Mail, MapPin, Phone } from 'lucide-react';
import type { PublicUser } from '../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';

interface SupportAboutViewProps {
  currentUser: PublicUser | null;
  onRequireAuth: () => void;
  onExplore: () => void;
}

export function SupportAboutView({
  currentUser,
  onRequireAuth,
  onExplore,
}: SupportAboutViewProps) {
  const [subject, setSubject] = useState('');
  const [details, setDetails] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmitSupport(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setError(null);
    try {
      await apiRequest('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'platform',
          targetId: 'support',
          targetName: 'tasco. Customer Support',
          reason: subject,
          details,
        }),
      });
      setSent(true);
      setSubject('');
      setDetails('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send support request');
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-12">
      <section className="border-b border-neutral-200 dark:border-white/[0.08] pb-10">
        <p className="text-xs font-semibold text-[#3F6212] dark:text-[#A3E600]">About tasco.</p>
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#0A0A0A] dark:text-[#F5F5F7] tracking-tight mt-2">
          Find the right person. Get it done.
        </h1>
        <p className="text-base text-neutral-600 dark:text-zinc-300 mt-4 leading-relaxed max-w-2xl">
          tasco. is built for Sri Lanka so households, students, families, and businesses can discover dependable service professionals in one place—without digging through scattered social media posts or guessing who is available nearby.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onExplore}
            className="px-5 py-2.5 text-xs font-semibold text-[#0A0A0A] bg-[#A3E600] hover:bg-[#95D600] rounded-xl transition-colors"
          >
            Browse Professionals
          </button>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-6 space-y-4">
          <h2 className="font-display font-bold text-lg text-[#0A0A0A] dark:text-[#F5F5F7]">Help & Support</h2>
          <p className="text-xs text-neutral-600 dark:text-zinc-300 leading-relaxed">
            Need help with a booking, quotation dispute, provider verification, or account settings? Reach our Sri Lanka support desk directly.
          </p>
          <div className="space-y-2.5 text-xs text-[#0A0A0A] dark:text-neutral-200 pt-2">
            <p className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-neutral-400" />
              <span>support@tasco.lk</span>
            </p>
            <p className="flex items-center gap-2 font-mono tabular-nums">
              <Phone className="w-4 h-4 text-neutral-400" />
              <span>+94 11 234 5678</span>
            </p>
            <p className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-neutral-400" />
              <span>Level 4, Galle Road, Colombo 03, Sri Lanka</span>
            </p>
          </div>
          <div className="pt-4 border-t border-neutral-100 dark:border-white/[0.08] space-y-2 text-xs text-neutral-600 dark:text-neutral-400">
            <p className="flex items-center gap-1.5 text-[#0A0A0A] dark:text-[#F5F5F7] font-medium">
              <CheckCircle2 className="w-4 h-4 text-[#65A30D] dark:text-[#A3E600]" />
              <span>Trust & Safety commitments</span>
            </p>
            <p>· Verification badges appear only after administrator review.</p>
            <p>· Customer reviews are strictly limited to completed service bookings.</p>
            <p>· Report or block any listing directly from its profile page.</p>
          </div>
        </div>

        <form
          onSubmit={handleSubmitSupport}
          className="bg-white dark:bg-[#111114] border border-neutral-200 dark:border-white/[0.08] rounded-2xl p-6 space-y-4"
        >
          <h2 className="font-display font-bold text-lg text-[#0A0A0A] dark:text-[#F5F5F7]">Contact Support Desk</h2>
          {sent && (
            <p className="text-xs font-medium text-[#3F6212] dark:text-[#A3E600] bg-[#A3E600]/20 border border-[#A3E600] rounded-lg px-3 py-2">
              Ticket logged. Our support team will review your request shortly.
            </p>
          )}
          {error && (
            <p className="text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg px-3 py-2">
              {error}
            </p>
          )}
          <div>
            <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Subject</label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g., Question about booking confirmation"
              className="w-full px-3.5 py-2 text-sm border border-neutral-200 dark:border-white/[0.1] bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 dark:text-zinc-300 mb-1">Message</label>
            <textarea
              required
              rows={4}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Describe how we can assist you..."
              className="w-full px-3.5 py-2 text-sm border border-neutral-200 dark:border-white/[0.1] bg-white dark:bg-[#18181D] text-[#0A0A0A] dark:text-[#F5F5F7] rounded-lg"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 px-4 text-xs font-semibold text-white dark:text-[#0A0A0A] bg-[#0A0A0A] dark:bg-[#A3E600] hover:bg-neutral-800 dark:hover:bg-[#95D600] rounded-xl transition-colors"
          >
            {currentUser ? 'Send Support Enquiry' : 'Sign In to Contact Support'}
          </button>
        </form>
      </section>
    </div>
  );
}
