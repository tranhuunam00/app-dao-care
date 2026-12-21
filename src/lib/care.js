import { useCallback, useEffect, useState } from 'react';
import { apiService } from '../services/api';

const HOME_VITAL_DAYS = 90;

/** Chuyển 1 chỉ số đo tại nhà sang dạng "lượt đo" như lượt khám (để vẽ chung biểu đồ). */
function toReading(v) {
  const base = { id: `home-${v.id}`, createdAt: v.measuredAt, source: v.source, isHome: true, isAbnormal: v.isAbnormal };
  switch (v.type) {
    case 'BLOOD_PRESSURE':
      return { ...base, bloodPressure: `${v.systolic}/${v.diastolic}` };
    case 'GLUCOSE':
      return { ...base, glucose: String(v.value) };
    case 'PULSE':
      return { ...base, pulse: v.value };
    case 'SPO2':
      return { ...base, spo2: v.value };
    case 'WEIGHT':
      return { ...base, weight: v.value };
    default:
      return base;
  }
}

/** Chỉ số tại nhà + cảnh báo của thành viên đang xem. */
export function useHomeVitals(patient) {
  const [state, setState] = useState({ readings: [], alerts: [], loading: true });

  const load = useCallback(async () => {
    if (!patient?.id) return;
    const [vitals, alerts] = await Promise.all([
      apiService.getHomeVitals(patient.id, HOME_VITAL_DAYS).catch(() => []),
      apiService.getCareAlerts(patient.id).catch(() => []),
    ]);
    setState({ readings: (vitals || []).map(toReading), alerts: alerts || [], loading: false });
  }, [patient?.id]);

  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);

  const record = useCallback(
    async (body) => {
      const res = await apiService.recordVital(patient.id, body);
      await load();
      return res;
    },
    [patient?.id, load],
  );

  return { ...state, reload: load, record };
}

/** Gộp lượt khám (đo tại phòng khám) với chỉ số tại nhà, mới nhất trước. */
export const mergeReadings = (visits, home) =>
  [...(visits || []), ...(home || [])].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

/** Phiếu chuyển tuyến của thành viên (kèm OTP khi còn hiệu lực). */
export function useReferrals(patient) {
  const [state, setState] = useState({ items: [], loading: true });
  const load = useCallback(async () => {
    if (!patient?.id) return;
    const items = await apiService.getReferrals(patient.id).catch(() => []);
    setState({ items: items || [], loading: false });
  }, [patient?.id]);
  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);
  return { ...state, reload: load };
}

/* ---------- Tiêm chủng & tự sàng lọc (máy chủ) ---------- */
/** Mã vắc xin của máy chủ (do phòng khám nhập) → mã mũi trong lịch tiêm của app. */
const SERVER_VACCINE_ALIAS = {
  BCG: () => 'bcg',
  HEPB: () => 'hepb0',
  '5IN1': (dose) => `5in1-${dose}`,
  OPV: (dose) => `opv-${dose}`,
  IPV: (dose) => `ipv-${dose}`,
  JE: (dose) => `je-${dose}`,
  MR: () => 'mr',
  MEASLES: () => 'measles-1',
  FLU: () => 'flu',
  TD: () => 'td',
  PCV: () => 'pneumo',
  ZOSTER: () => 'zoster',
  HPV: () => 'hpv',
  COVID: () => 'covid',
};
export const vaccineKey = (v) => SERVER_VACCINE_ALIAS[String(v.vaccineCode).toUpperCase()]?.(v.doseNo) || v.vaccineCode;

/** { mã mũi: [ngày tiêm] } từ sổ tiêm trên máy chủ. */
export const declaredFromServer = (list) =>
  (list || []).reduce((acc, v) => {
    const key = vaccineKey(v);
    acc[key] = [...(acc[key] || []), v.administeredAt];
    return acc;
  }, {});

const LEVEL_FROM_API = { LOW: 'low', MEDIUM: 'mid', HIGH: 'high' };
export const LEVEL_TO_API = { low: 'LOW', mid: 'MEDIUM', high: 'HIGH' };

/** Kết quả tự sàng lọc mới nhất theo công cụ: { [toolId]: { level, label, at } }. */
export const screeningResultsFromServer = (list) =>
  (list || []).reduce((acc, r) => {
    if (!acc[r.toolId] || new Date(r.createdAt) > new Date(acc[r.toolId].at)) {
      acc[r.toolId] = { level: LEVEL_FROM_API[r.level] || 'low', label: r.summary, at: r.createdAt };
    }
    return acc;
  }, {});
