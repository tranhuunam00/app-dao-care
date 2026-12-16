import { vitalRanges } from '../utils/vitals';
import { toDateKey } from './format';
import { readPatientMap, updatePatientMap } from './localStore';

/** Ngưỡng báo "vượt ngưỡng" cho huyết áp tâm thu người lớn (mmHg). */
export const SYSTOLIC_ALERT = 140;
export const DIASTOLIC_ALERT = 90;

export function parseBp(value) {
  const m = /^\s*(\d{2,3})\s*\/\s*(\d{2,3})/.exec(String(value || ''));
  return m ? { sys: Number(m[1]), dia: Number(m[2]) } : null;
}

/** Trạng thái huyết áp theo tuổi: high (≥ ngưỡng báo động), elevated, low, ok. */
export function bpStatus(value, dob) {
  const bp = parseBp(value);
  if (!bp) return null;
  const r = vitalRanges(dob);
  const isAdult = r.sys[1] >= 130;
  if (isAdult ? bp.sys >= SYSTOLIC_ALERT || bp.dia >= DIASTOLIC_ALERT : bp.sys > r.sys[1] + 10 || bp.dia > r.dia[1] + 10) return 'high';
  if (bp.sys > r.sys[1] || bp.dia > r.dia[1]) return 'elevated';
  if (bp.sys < r.sys[0] || bp.dia < r.dia[0]) return 'low';
  return 'ok';
}

export function pulseStatus(value, dob) {
  const n = Number(value);
  if (!n) return null;
  const r = vitalRanges(dob);
  if (n > r.pulse[1]) return 'high';
  if (n < r.pulse[0]) return 'low';
  return 'ok';
}

export function spo2Status(value) {
  const n = Number(value);
  if (!n) return null;
  return n < 95 ? 'high' : 'ok';
}

export const STATUS_TAG = {
  high: { label: 'Cao', tone: 'red' },
  elevated: { label: 'Hơi cao', tone: 'amber' },
  low: { label: 'Thấp', tone: 'amber' },
  ok: { label: 'Ổn', tone: 'green' },
};

/** Lần đo có chỉ số (mới nhất trước). */
export const measuredVisits = (visits, pick) => (visits || []).filter((v) => pick(v) != null && pick(v) !== '');

/* ---------------- Thuốc hôm nay ---------------- */
const DOSE_TIMES = [
  { re: /sáng/i, time: '08:00' },
  { re: /trưa/i, time: '12:00' },
  { re: /chiều/i, time: '17:00' },
  { re: /tối/i, time: '20:00' },
];

/**
 * Lịch uống thuốc hôm nay từ đơn thuốc mới nhất còn hiệu lực.
 * Đọc buổi uống (sáng/trưa/chiều/tối) và số ngày ("· 30 ngày") trong lời dặn của bác sĩ.
 */
export function todayDoses(visits) {
  const withRx = (visits || []).find((v) => Array.isArray(v.prescriptions) && v.prescriptions.length);
  if (!withRx) return [];
  const start = new Date(withRx.createdAt);
  start.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dayIndex = Math.round((today - start) / 86400000);
  const doses = [];
  withRx.prescriptions.forEach((med, mi) => {
    const instruction = String(med.instruction || '');
    const daysMatch = /(\d+)\s*ngày/i.exec(instruction);
    const days = daysMatch ? Number(daysMatch[1]) : null;
    if (dayIndex < 0 || (days != null && dayIndex >= days)) return;
    const times = DOSE_TIMES.filter((t) => t.re.test(instruction)).map((t) => t.time);
    (times.length ? times : ['08:00']).forEach((time) => doses.push({ id: `${withRx.id}:${mi}:${time}`, time, name: med.name, instruction }));
  });
  return doses.sort((a, b) => a.time.localeCompare(b.time));
}

/** Buổi uống theo giờ trong lịch (khớp slot của máy chủ). */
export const slotOf = (time) => (time < '11:00' ? 'MORNING' : time < '15:00' ? 'NOON' : time < '19:00' ? 'EVENING' : 'NIGHT');

const TAKEN_KEY = 'doses-taken';
export const readTaken = (patientId) => readPatientMap(TAKEN_KEY, patientId, {})[toDateKey()] || [];
export function markTaken(patientId, doseIds) {
  return updatePatientMap(
    TAKEN_KEY,
    patientId,
    (byDay) => ({ [toDateKey()]: Array.from(new Set([...(byDay[toDateKey()] || []), ...doseIds])) }),
    {},
  )[toDateKey()];
}
