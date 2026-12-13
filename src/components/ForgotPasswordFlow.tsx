import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, KeyRound, MessageSquare } from 'lucide-react';
import type { ProviderProfile, PublicUser } from '../../shared/types.ts';
import { apiRequest, setAuthToken } from '../lib/api.ts';

interface ForgotPasswordFlowProps {
  initialPhone?: string;
  inputClassName: string;
  onBackToSignIn: () => void;
  onSuccess: (user: PublicUser, providerProfile: ProviderProfile | null) => void;
}

interface RequestOtpResponse {
  ok: boolean;
  deliveryMode: 'sms' | 'preview';
  smsProvider?: string;
  previewOtp?: string;
  expiresInSeconds: number;
  maskedPhone: string;
}

interface ResetPasswordResponse {
  ok: boolean;
  token: string;
  user: PublicUser;
  providerProfile: ProviderProfile | null;
}

export function ForgotPasswordFlow({
  initialPhone = '',
  inputClassName,
  onBackToSignIn,
  onSuccess,
}: ForgotPasswordFlowProps) {
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [phone, setPhone] = useState(initialPhone);
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [maskedPhone, setMaskedPhone] = useState('');
  const [deliveryMode, setDeliveryMode] = useState<'sms' | 'preview'>('sms');
  const [smsProvider, setSmsProvider] = useState<string | undefined>(undefined);
  const [previewOtp, setPreviewOtp] = useState<string | undefined>(undefined);
  const [cooldownSec, setCooldownSec] = useState(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  async function requestOtp(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<RequestOtpResponse>('/api/auth/forgot-password/request-otp', {
        method: 'POST',
        body: JSON.stringify({ phone }),
      });
      setMaskedPhone(res.maskedPhone);
      setDeliveryMode(res.deliveryMode);
      setSmsProvider(res.smsProvider);
      setPreviewOtp(res.previewOtp);
      setCooldownSec(30);
      setStep('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send OTP');
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (otp.replace(/\D/g, '').length !== 6) {
      setError('Please enter the 6-digit OTP code');
      return;
    }
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<ResetPasswordResponse>('/api/auth/forgot-password/reset', {
        method: 'POST',
        body: JSON.stringify({ phone, otp, newPassword }),
      });
      setAuthToken(res.token);
      onSuccess(res.user, res.providerProfile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-[#65A30D] dark:text-[#A3E600] shrink-0" />
          <h2 className="font-display font-bold text-lg text-[#0A0A0A] dark:text-[#F5F5F7] tracking-tight">
            Reset password
          </h2>
        </div>
        <button
          type="button"
          onClick={onBackToSignIn}
          className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 dark:text-zinc-300 hover:text-[#0A0A0A] dark:hover:text-[#A3E600]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Sign In</span>
        </button>
      </div>

      <p className="text-xs text-neutral-500 dark:text-zinc-400 leading-relaxed">
        {step === 'request'
          ? 'Enter your registered mobile number to receive a 6-digit verification code and set a new password.'
          : `Enter the 6-digit code sent to ${maskedPhone || phone} along with your new password.`}
      </p>

      {error && (
        <div className="px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/20 rounded-xl">
          {error}
        </div>
      )}

      {step === 'request' ? (
        <form onSubmit={requestOtp} className="space-y-3">
          <div>
            <label className="block text-[11px] font-medium text-neutral-500 dark:text-zinc-400 mb-1">
              Registered mobile number
            </label>
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="077 123 4567"
              className={inputClassName}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[44px] py-2.5 px-4 text-sm font-bold text-[#050507] bg-[#A3E600] hover:bg-[#95D600] rounded-xl transition-colors disabled:opacity-60 flex items-center justify-center gap-2 shadow-[0_6px_22px_rgba(163,230,0,0.34)] dark:shadow-[0_6px_20px_rgba(163,230,0,0.16)]"
          >
            <span>{loading ? 'Sending OTP...' : 'Send OTP Code'}</span>
            {!loading && <ArrowRight className="w-4 h-4" />}
          </button>
        </form>
      ) : (
        <form onSubmit={handleResetPassword} className="space-y-3">
          {deliveryMode === 'sms' ? (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-neutral-50 dark:bg-[#18181D] border border-neutral-200 dark:border-white/[0.08] text-xs text-neutral-700 dark:text-zinc-300">
              <CheckCircle2 className="w-4 h-4 text-[#65A30D] dark:text-[#A3E600] shrink-0 mt-0.5" />
              <span>
                SMS sent to <span className="font-mono font-semibold">{maskedPhone}</span>
                {smsProvider ? ` via ${smsProvider}` : ''}. Valid for 10 minutes.
              </span>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-[#A3E600]/12 dark:bg-[#A3E600]/10 border border-[#65A30D]/40 dark:border-[#A3E600]/30 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#3F6212] dark:text-[#A3E600]">
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Verification OTP ({maskedPhone})</span>
                </span>
                {previewOtp && (
                  <button
                    type="button"
                    onClick={() => setOtp(previewOtp)}
                    className="px-2 py-0.5 text-[11px] font-bold rounded-md bg-[#0A0A0A] dark:bg-[#A3E600] text-[#A3E600] dark:text-[#050507]"
                  >
                    Fill {previewOtp}
                  </button>
                )}
              </div>
              {previewOtp && (
                <p className="font-mono text-lg font-bold tracking-[0.25em] text-[#0A0A0A] dark:text-[#F5F5F7]">
                  {previewOtp}
                </p>
              )}
              <p className="text-[11px] text-neutral-600 dark:text-zinc-400">
                Instant preview code active (add SMS gateway keys in environment secrets for live carrier SMS).
              </p>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-medium text-neutral-500 dark:text-zinc-400">
                6-digit OTP code
              </label>
              <button
                type="button"
                disabled={cooldownSec > 0 || loading}
                onClick={() => requestOtp()}
                className="text-[11px] font-semibold text-[#3F6212] dark:text-[#A3E600] disabled:opacity-50"
              >
                {cooldownSec > 0 ? `Resend in ${cooldownSec}s` : 'Resend OTP'}
              </button>
            </div>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              className={`${inputClassName} font-mono tracking-[0.25em] text-center font-bold`}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-neutral-500 dark:text-zinc-400 mb-1">
                New password
              </label>
              <input
                type="password"
                autoComplete="new-password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min. 6 chars"
                className={inputClassName}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-neutral-500 dark:text-zinc-400 mb-1">
                Confirm password
              </label>
              <input
                type="password"
                autoComplete="new-password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat password"
                className={inputClassName}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[44px] py-2.5 px-4 text-sm font-bold text-[#050507] bg-[#A3E600] hover:bg-[#95D600] rounded-xl transition-colors disabled:opacity-60 flex items-center justify-center gap-2 shadow-[0_6px_22px_rgba(163,230,0,0.34)] dark:shadow-[0_6px_20px_rgba(163,230,0,0.16)]"
          >
            <span>{loading ? 'Updating password...' : 'Reset Password & Sign In'}</span>
            {!loading && <ArrowRight className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              setStep('request');
              setError(null);
              setOtp('');
            }}
            className="w-full text-center text-[11px] font-medium text-neutral-500 dark:text-zinc-400 hover:text-[#0A0A0A] dark:hover:text-white py-1"
          >
            Use a different mobile number
          </button>
        </form>
      )}
    </div>
  );
}
