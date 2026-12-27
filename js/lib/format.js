export const round2 = (value) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.round((number + Number.EPSILON) * 100) / 100;
};

const numberFormat = new Intl.NumberFormat('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function money(value, { currency = true } = {}) {
  const number = round2(value);
  const text = numberFormat.format(Math.abs(number));
  const sign = number < 0 ? '-' : '';
  return currency ? `${sign}PKR ${text}` : `${sign}${text}`;
}

export function formatDate(value) {
  if (!value) return '—';
  const raw = String(value).slice(0, 10);
  const date = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date);
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Karachi',
  }).format(date);
}

export function todayKarachi() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date());
}

const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function monthRange(periodCode) {
  const match = /^(\d{4})-(\d{2})$/.exec(periodCode || '');
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    period_code: periodCode,
    start_date: `${periodCode}-01`,
    end_date: `${periodCode}-${String(lastDay).padStart(2, '0')}`,
    name: `${monthNames[month - 1]} ${year}`,
  };
}

export function previousDay(value) {
  if (!value) return null;
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

const smallNumbers = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const tensNumbers = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function underHundred(number) {
  if (number < 20) return smallNumbers[number];
  const ten = Math.floor(number / 10);
  const one = number % 10;
  return one ? `${tensNumbers[ten]}-${smallNumbers[one]}` : tensNumbers[ten];
}

function underThousand(number) {
  const hundred = Math.floor(number / 100);
  const rest = number % 100;
  const parts = [];
  if (hundred) parts.push(`${smallNumbers[hundred]} Hundred`);
  if (rest) parts.push(underHundred(rest));
  return parts.join(' ');
}

export function amountToWords(value) {
  const rounded = round2(Math.abs(Number(value) || 0));
  const rupees = Math.floor(rounded);
  const paisa = Math.round((rounded - rupees) * 100);
  const parts = [];
  let rest = rupees;
  if (rest >= 10000000) {
    const crore = Math.floor(rest / 10000000);
    parts.push(`${underThousand(crore)} Crore`);
    rest %= 10000000;
  }
  if (rest >= 100000) {
    const lakh = Math.floor(rest / 100000);
    parts.push(`${underThousand(lakh)} Lakh`);
    rest %= 100000;
  }
  if (rest >= 1000) {
    const thousand = Math.floor(rest / 1000);
    parts.push(`${underThousand(thousand)} Thousand`);
    rest %= 1000;
  }
  if (rest > 0) parts.push(underThousand(rest));
  const rupeeWords = parts.length ? parts.join(' ') : 'Zero';
  const paisaWords = paisa > 0 ? ` and ${underHundred(paisa)} Paisa` : '';
  const sign = Number(value) < 0 ? 'Minus ' : '';
  return `${sign}Rupees ${rupeeWords}${paisaWords} Only`;
}

export function maskCnic(cnic) {
  if (!cnic) return '';
  const compact = String(cnic).replace(/\D/g, '');
  if (compact.length < 13) return '*****-*******-*';
  return `*****-*******-${compact.slice(-1)}`;
}

export function maskAccount(account) {
  if (!account) return '';
  const compact = String(account).trim();
  if (compact.length <= 4) return '****';
  return `****${compact.slice(-4)}`;
}

export function humanStatus(value) {
  if (!value) return '';
  const text = String(value).replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function roleLabel(code) {
  const labels = {
    ceo: 'CEO',
    super_admin: 'Super Admin',
    hr_officer: 'HR Officer',
    accounts_officer: 'Accounts Officer',
    manager: 'Manager',
    viewer: 'Viewer',
  };
  return labels[code] || humanStatus(code);
}

export function initials(name) {
  const pieces = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!pieces.length) return '?';
  return `${pieces[0][0]}${pieces.length > 1 ? pieces[pieces.length - 1][0] : ''}`.toUpperCase();
}

export function csvCell(value) {
  if (value === null || value === undefined) return '';
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toCsv(headers, rows) {
  const lines = [headers.map(csvCell).join(',')];
  for (const row of rows) lines.push(row.map(csvCell).join(','));
  return `\uFEFF${lines.join('\r\n')}`;
}

export function downloadCsv(filename, csvText) {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function errorMessage(error) {
  if (!error) return 'Something went wrong.';
  const message = error.message || String(error);
  if (error.code === '42501') return message.replace(/^Permission denied:\s*/i, 'Access denied: ');
  if (error.code === 'PGRST301' || /JWT|token/i.test(message)) return 'Your session has expired. Sign in again.';
  return message;
}
