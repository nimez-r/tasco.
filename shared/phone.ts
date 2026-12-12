export function normalizePhoneNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';

  // Sri Lankan local formats: 0771234567 (10 digits) or 771234567 (9 digits) -> 94771234567
  if (digits.length === 10 && digits.startsWith('0')) {
    return `94${digits.slice(1)}`;
  }
  if (digits.length === 9 && digits.startsWith('7')) {
    return `94${digits}`;
  }
  return digits;
}

export function isValidMobileNumber(raw: string): boolean {
  const normalized = normalizePhoneNumber(raw);
  return normalized.length >= 9 && normalized.length <= 15;
}

export function formatMobileNumber(raw: string): string {
  const normalized = normalizePhoneNumber(raw);
  if (normalized.length === 11 && normalized.startsWith('94')) {
    const local = normalized.slice(2);
    return `+94 ${local.slice(0, 2)} ${local.slice(2, 5)} ${local.slice(5)}`;
  }
  const trimmed = raw.trim();
  return trimmed.startsWith('+') ? trimmed : `+${normalized}`;
}
