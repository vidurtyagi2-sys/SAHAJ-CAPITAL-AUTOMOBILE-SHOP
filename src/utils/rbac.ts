export const SUPER_ADMIN_EMAIL = 'vidurtyagi2@gmail.com';

export type AdminRole = 'super_admin' | 'executive';

export function isSuperAdminEmail(email?: string | null): boolean {
  if (typeof email !== 'string') return false;
  return email.trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

/**
 * Partially masks a customer phone number for Executive DLP views (e.g. 98******45).
 */
export function maskPhone(rawPhone?: string | null): string {
  const s = (rawPhone || '').trim();
  if (!s) return '';
  // Preserve already-masked values
  if (s.includes('****')) return s;
  const digits = s.replace(/\D/g, '');
  if (digits.length < 4) return '******';
  if (digits.length <= 6) {
    return `${digits.slice(0, 1)}****${digits.slice(-1)}`;
  }
  const visibleEnd = digits.slice(-2);
  const localTen = digits.length > 10 ? digits.slice(-10) : digits;
  const firstTwo = localTen.slice(0, 2);
  return `${firstTwo}${'*'.repeat(Math.max(4, localTen.length - 4))}${visibleEnd}`;
}

/**
 * Partially masks an email address for Executive DLP views (e.g. r****@gmail.com).
 */
export function maskEmail(rawEmail?: string | null): string {
  const s = (rawEmail || '').trim();
  if (!s) return '';
  if (s.includes('****@')) return s;
  const atIdx = s.indexOf('@');
  if (atIdx <= 0) return '****';
  const local = s.slice(0, atIdx);
  const domain = s.slice(atIdx + 1);
  const firstChar = local[0] || 'u';
  return `${firstChar}****@${domain}`;
}

/**
 * Masks either phone or email contact strings for Executive views.
 */
export function maskContact(rawContact?: string | null): string {
  const s = (rawContact || '').trim();
  if (!s) return '';
  if (s.includes('@')) return maskEmail(s);
  return maskPhone(s);
}

/**
 * Clipboard/selection blocker props applied ONLY to sensitive data containers during Executive sessions.
 */
export function getExecutiveTableDlpProps(isExecutive: boolean): {
  className: string;
  onCopy?: (e: React.ClipboardEvent) => void;
  onCut?: (e: React.ClipboardEvent) => void;
  onContextMenu?: (e: React.MouseEvent) => void;
} {
  if (!isExecutive) {
    return { className: '' };
  }
  return {
    className: 'select-none',
    onCopy: (e) => {
      e.preventDefault();
    },
    onCut: (e) => {
      e.preventDefault();
    },
    onContextMenu: (e) => {
      e.preventDefault();
    },
  };
}
