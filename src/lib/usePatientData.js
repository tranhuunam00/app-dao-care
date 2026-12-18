import { useCallback, useEffect, useState } from 'react';
import { apiService } from '../services/api';
import { currentHousehold } from './household';
import { toDateKey } from './format';

const ACTIVE_APPOINTMENT = ['BOOKED', 'CONFIRMED', 'CHECKED_IN'];
let branchesCache = null;

export function loadBranches() {
  if (!branchesCache) {
    branchesCache = apiService
      .getBranches()
      .then((list) => {
        const all = Array.isArray(list) ? list : [];
        const active = all.filter((b) => b.isActive !== false);
        return active.length ? active : all;
      })
      .catch((err) => {
        branchesCache = null;
        throw err;
      });
  }
  return branchesCache;
}

/** Lịch hẹn còn hiệu lực gần nhất (bỏ lịch đã khám xong / đã hủy / đã qua giờ). */
export function pickUpcoming(appointments, visits, branches) {
  const now = new Date();
  const today = toDateKey(now);
  const closed = new Set((visits || []).filter((v) => v.appointmentId && ['COMPLETED', 'CANCELLED'].includes(v.status)).map((v) => v.appointmentId));
  const byId = new Map((branches || []).map((b) => [b.id, b]));
  const list = (appointments || [])
    .filter((a) => ACTIVE_APPOINTMENT.includes(a.status) && !closed.has(a.id))
    .filter((a) => (a.status === 'CHECKED_IN' ? a.appointmentDate >= today : new Date(`${a.appointmentDate}T${a.endTime || a.startTime || '23:59'}:00`) >= now))
    .sort((a, b) => `${a.appointmentDate}${a.startTime}`.localeCompare(`${b.appointmentDate}${b.startTime}`));
  const next = list[0];
  return next ? { ...next, branch: next.branch || byId.get(next.branchId) || null } : null;
}

/** Lượt khám, lịch hẹn, chi nhánh của thành viên đang xem. */
export function usePatientData(patient) {
  const [state, setState] = useState({ loading: true, visits: [], appointments: [], branches: [], error: '' });

  const load = useCallback(async () => {
    if (!patient?.id) return;
    setState((s) => ({ ...s, loading: true }));
    const [visits, appointments, branches] = await Promise.all([
      apiService.getVisits(patient.id).catch(() => []),
      apiService.getAppointments(patient.id).catch(() => []),
      loadBranches().catch(() => []),
    ]);
    setState({ loading: false, visits: visits || [], appointments: appointments || [], branches: branches || [], error: '' });
  }, [patient?.id]);

  useEffect(() => {
    load();
  }, [load]);

  const upcoming = pickUpcoming(state.appointments, state.visits, state.branches);
  const hh = currentHousehold();
  // Nhóm chăm sóc: lượt khám gần nhất → lịch hẹn sắp tới → bác sĩ/chi nhánh đã chọn ở hộ gia đình
  const lastVisit = state.visits.find((v) => v.currentDoctor) || state.visits[0] || null;
  const careTeam = {
    doctor: lastVisit?.currentDoctor || upcoming?.doctor || hh?.primaryDoctor || null,
    nurse: state.visits.find((v) => v.currentNurse)?.currentNurse || hh?.primaryNurse || null,
    branch: lastVisit?.branch || upcoming?.branch || state.branches.find((b) => b.id === (lastVisit?.branchId || hh?.branchId)) || hh?.branch || null,
  };

  return { ...state, upcoming, careTeam, reload: load };
}
