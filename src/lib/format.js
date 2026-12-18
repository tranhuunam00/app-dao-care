import { ageInYears } from '../utils/vitals';

export const WEEKDAY_LONG = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
export const WEEKDAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

const pad = (n) => String(n).padStart(2, '0');

/** Ngày giờ địa phương dạng YYYY-MM-DD. */
export const toDateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Đọc 'YYYY-MM-DD' thành Date theo giờ địa phương (tránh lệch múi giờ của new Date('YYYY-MM-DD')). */
export function parseDateKey(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(key || ''));
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(key);
}

/** 14/12 */
export const dayMonth = (d) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;

/** dd/mm/yyyy */
export const fullDate = (value) => {
  if (!value) return '';
  const d = value instanceof Date ? value : /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? parseDateKey(value) : new Date(value);
  return Number.isNaN(d.getTime()) ? '' : `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};

/** Thứ Hai, 14/12 */
export const longDay = (d = new Date()) => `${WEEKDAY_LONG[d.getDay()]}, ${dayMonth(d)}`;

/** T4 16/12 */
export const shortDay = (d) => `${WEEKDAY_SHORT[d.getDay()]} ${dayMonth(d)}`;

/** 07:10 sáng nay / hôm qua / 12/12 */
export function relativeTime(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const hhmm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const today = toDateKey();
  const key = toDateKey(d);
  if (key === today) {
    const part = d.getHours() < 11 ? 'sáng' : d.getHours() < 14 ? 'trưa' : d.getHours() < 18 ? 'chiều' : 'tối';
    return `${hhmm} ${part} nay`;
  }
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (key === toDateKey(y)) return `${hhmm} hôm qua`;
  return `${hhmm} · ${dayMonth(d)}`;
}

export function hhmm(t) {
  if (!t) return '';
  if (typeof t === 'string' && /^\d{2}:\d{2}(:\d{2})?$/.test(t.trim())) {
    return t.trim().slice(0, 5);
  }
  const d = t instanceof Date ? t : new Date(t);
  if (Number.isNaN(d.getTime())) return String(t).slice(0, 5);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatCallTimer(totalSeconds = 0) {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
}

export function ageLabel(dob) {
  const age = ageInYears(dob);
  if (age == null) return '';
  if (age === 0) {
    const birth = new Date(dob);
    const now = new Date();
    const months = (now.getFullYear() - birth.getFullYear()) * 12 + now.getMonth() - birth.getMonth();
    return `${Math.max(months, 0)} tháng`;
  }
  return `${age} tuổi`;
}

export const genderLabel = (g) => (g === 'MALE' ? 'Nam' : g === 'FEMALE' ? 'Nữ' : g === 'OTHER' ? 'Khác' : '');

/** Chữ cái đầu của tên gọi (từ cuối của họ tên). */
export const givenName = (fullName) => String(fullName || '').trim().split(/\s+/).pop() || '';
export const initial = (fullName) => givenName(fullName).charAt(0).toUpperCase() || '?';

export const vnd = (n) => `${Number(n || 0).toLocaleString('vi-VN')}đ`;

/** SĐT tạm sinh từ đăng nhập Google/Email (chưa xác thực SĐT thật). */
export const isPlaceholderPhone = (phone) => /^(GOOGLE|EMAIL)-/.test(String(phone || ''));
