const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

let onUnauthorizedCallback = null;
const PATIENT_TOKEN_KEY = 'patient_jwt_token';
const PATIENT_REFRESH_TOKEN_KEY = 'patient_refresh_token';
const PATIENT_PROFILES_KEY = 'patient_profiles';
const SELECTED_PATIENT_KEY = 'selected_patient';
const PATIENT_ACCOUNT_KEY = 'patient_account';

// Convert YYYY-MM-DD / ISO timestamp / Date to DD/MM/YYYY
export function formatDbDateToDisplay(dbDate) {
  if (!dbDate) return '';
  if (dbDate instanceof Date) {
    if (Number.isNaN(dbDate.getTime())) return '';
    const d = String(dbDate.getDate()).padStart(2, '0');
    const m = String(dbDate.getMonth() + 1).padStart(2, '0');
    return `${d}/${m}/${dbDate.getFullYear()}`;
  }
  const str = String(dbDate);
  if (/^\d{4}-\d{2}-\d{2}/.test(str) && !str.includes('T')) {
    const parts = str.split('-');
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    const d = String(parsed.getDate()).padStart(2, '0');
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    return `${d}/${m}/${parsed.getFullYear()}`;
  }
  return str;
}

// Convert DD/MM/YYYY to YYYY-MM-DD
export function formatDisplayDateToDb(displayDate) {
  if (!displayDate) return '';
  const parts = displayDate.split('/');
  if (parts.length === 3) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }
  return displayDate;
}


const PATIENT_ROLE = 'PATIENT';
const STAFF_ACCOUNT_MESSAGE = 'Đây là tài khoản nhân viên. Vui lòng đăng nhập ở trang quản lý phòng khám, không dùng ứng dụng bệnh nhân.';

/** App chỉ dành cho người bệnh: chặn tài khoản nhân viên trước khi lưu phiên. */
async function assertPatientAccount(accessToken) {
  const res = await fetch(`${BASE_URL}/auth/me`, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new Error('Đăng nhập thành công nhưng không tải được thông tin tài khoản. Vui lòng thử lại.');
  const me = await res.json();
  if (me?.roleName !== PATIENT_ROLE) throw new Error(STAFF_ACCOUNT_MESSAGE);
}

// Get auth token directly from localStorage
export function getAuthToken() {
  return localStorage.getItem(PATIENT_TOKEN_KEY);
}

export const API_ORIGIN = BASE_URL.replace(/\/api\/v1\/?$/, '');

function persistAuthSession(data) {
  if (data?.accessToken) {
    localStorage.setItem(PATIENT_TOKEN_KEY, data.accessToken);
  }
  if (data?.refreshToken) {
    localStorage.setItem(PATIENT_REFRESH_TOKEN_KEY, data.refreshToken);
  }
  if (Array.isArray(data?.patients)) {
    localStorage.setItem(PATIENT_PROFILES_KEY, JSON.stringify(data.patients));
  }
  if (data?.user) {
    localStorage.setItem(
      PATIENT_ACCOUNT_KEY,
      JSON.stringify({ username: data.user.username || null, email: data.user.email || null }),
    );
  }
}

function clearPatientSession() {
  localStorage.removeItem(PATIENT_TOKEN_KEY);
  localStorage.removeItem(PATIENT_REFRESH_TOKEN_KEY);
  localStorage.removeItem(PATIENT_PROFILES_KEY);
  localStorage.removeItem(SELECTED_PATIENT_KEY);
  localStorage.removeItem(PATIENT_ACCOUNT_KEY);
}

const ACCOUNT_PHONE_PATTERN = /^0\d{9}$/;

/** Tài khoản đang đăng nhập: SĐT (nếu đăng ký bằng SĐT) và email đăng nhập. */
function getStoredAccount() {
  try {
    const account = JSON.parse(localStorage.getItem(PATIENT_ACCOUNT_KEY) || 'null') || {};
    const fromEmail = (account.email || '').match(/^(0\d{9})@hisdaocare\.com$/);
    const phone = ACCOUNT_PHONE_PATTERN.test(account.username || '') ? account.username : fromEmail?.[1] || null;
    return { phone, email: account.email || null };
  } catch {
    return { phone: null, email: null };
  }
}

// Common fetch helper with JWT auth header
async function apiFetch(endpoint, options = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const res = await fetch(`${BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    // Unauthorized - clear credentials and notify app
    clearPatientSession();
    if (onUnauthorizedCallback) {
      onUnauthorizedCallback();
    }
    throw new Error('Unauthorized');
  }

  if (!res.ok) {
    // Hiển thị thông báo nghiệp vụ của BE (tiếng Việt) thay vì mã HTTP thô
    let message = '';
    try {
      const body = await res.json();
      const raw = body?.message ?? body?.error?.message;
      message = Array.isArray(raw) ? raw.join(', ') : raw || '';
    } catch {
      // body không phải JSON
    }
    const error = new Error(message || `Lỗi hệ thống (${res.status}). Vui lòng thử lại sau.`);
    error.status = res.status;
    throw error;
  }

  if (res.status === 204) return null;

  return await res.json();
}

const visitsInFlight = new Map();

export const apiService = {
  registerOnUnauthorized: (cb) => {
    onUnauthorizedCallback = cb;
  },

  // Login explicitly with backend
  login: async (email, password) => {
    const res = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    });

    if (!res.ok) {
      if (res.status === 401) {
        const detail = await res.json().catch(() => null);
        // Giữ lời máy chủ khi có lý do riêng (bị khóa, tài khoản nhân viên dùng email)
        throw new Error(
          /vô hiệu hóa|khóa|nhân viên/i.test(detail?.message || '')
            ? detail.message
            : 'Sai thông tin đăng nhập hoặc mật khẩu.',
        );
      }
      if (res.status === 429) throw new Error('Bạn thử quá nhiều lần. Vui lòng đợi 1 phút rồi thử lại.');
      throw new Error('Không đăng nhập được. Vui lòng thử lại sau.');
    }

    const data = await res.json();
    await assertPatientAccount(data.accessToken);
    persistAuthSession(data);
    return data;
  },

  // Bệnh nhân tự đăng ký tài khoản bằng email + mã xác thực 6 số (tạm ẩn SĐT khi chưa có OTP SMS)
  registerPatientAccount: async ({ fullName, phone, email, emailCode, password, dob, gender }) => {
    const res = await fetch(`${BASE_URL}/auth/patient-register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName,
        phone: phone || undefined,
        email,
        emailCode,
        password,
        dob: dob || undefined,
        gender: gender || undefined,
      }),
    });
    if (!res.ok) {
      const detail = await res.json().catch(() => null);
      const raw = detail?.message;
      if (res.status === 429) throw new Error('Bạn thử quá nhiều lần. Vui lòng đợi 1 phút rồi thử lại.');
      throw new Error((Array.isArray(raw) ? raw.join(', ') : raw) || 'Không đăng ký được. Vui lòng thử lại sau.');
    }
    const data = await res.json();
    persistAuthSession(data);
    return data;
  },

  // Gửi mã 6 số qua email: purpose 'REGISTER' (đăng ký) hoặc 'RESET_PASSWORD' (quên mật khẩu)
  requestEmailCode: async (email, purpose) => {
    const res = await fetch(`${BASE_URL}/auth/email-codes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, purpose }),
    });
    const detail = await res.json().catch(() => null);
    if (!res.ok) {
      const raw = detail?.message;
      throw new Error((Array.isArray(raw) ? raw.join(', ') : raw) || 'Không gửi được mã. Vui lòng thử lại sau.');
    }
    return detail;
  },

  // Đặt lại mật khẩu bằng mã 6 số nhận qua email
  resetPasswordWithCode: async ({ email, code, newPassword }) => {
    const res = await fetch(`${BASE_URL}/auth/forgot-password/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code, newPassword }),
    });
    const detail = await res.json().catch(() => null);
    if (!res.ok) {
      const raw = detail?.message;
      if (res.status === 429) throw new Error('Bạn thử quá nhiều lần. Vui lòng đợi 1 phút rồi thử lại.');
      throw new Error((Array.isArray(raw) ? raw.join(', ') : raw) || 'Không đặt lại được mật khẩu.');
    }
    return detail;
  },

  loginWithGoogle: async (idToken, profile = {}) => {
    const res = await fetch(`${BASE_URL}/auth/google`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        idToken,
        ...profile,
      }),
    });

    if (!res.ok) {
      const detail = await res.json().catch(() => null);
      throw new Error(detail?.message || 'Không thể đăng nhập bằng Google.');
    }

    const data = await res.json();
    persistAuthSession(data);
    return data;
  },

  getStoredAccount,

  getStoredPatientProfiles: () => {
    const raw = localStorage.getItem(PATIENT_PROFILES_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  clearPatientSession,

  // Get current user profile (staff/user account)
  getMe: async () => {
    return await apiFetch('/auth/me');
  },

  // Branches
  getBranches: async () => {
    return await apiFetch('/branches');
  },

  // Khung giờ đã có người đặt của bác sĩ trong ngày (API công khai, không có thông tin bệnh nhân)
  getDoctorBusySlots: async (doctorId, date, branchId) => {
    const q = new URLSearchParams({ doctorId, date, ...(branchId ? { branchId } : {}) });
    const list = await apiFetch(`/appointments/busy-slots?${q}`);
    return Array.isArray(list) ? list : [];
  },

  // Specialties
  getSpecialties: async () => {
    return await apiFetch('/specialties');
  },

  // Services
  getServices: async () => {
    return await apiFetch('/services');
  },

  // Doctors / Staff
  getDoctors: async (specialtyId = '', branchId = '') => {
    let url = '/staff?title=DOCTOR';
    if (specialtyId) url += `&specialtyId=${specialtyId}`;
    if (branchId) url += `&branchId=${branchId}`;
    return await apiFetch(url);
  },

  // Patients - get a specific patient profile
  getPatientsList: async () => {
    return await apiFetch('/patients');
  },

  // Search a patient by phone
  getPatientProfile: async (phone) => {
    if (!phone) return null;
    const list = await apiFetch(`/patients?search=${encodeURIComponent(phone)}`);
    return list && list.length > 0 ? list[0] : null;
  },

  // Appointments list for a patient
  getAppointments: async (patientId) => {
    return await apiFetch(`/appointments?patientId=${encodeURIComponent(patientId)}`);
  },

  // Create appointment
  createAppointment: async (appointmentDto) => {
    return await apiFetch('/appointments', {
      method: 'POST',
      body: JSON.stringify(appointmentDto),
    });
  },

  // Update appointment (e.g. patient cancels BOOKED/CONFIRMED appointment)
  updateAppointment: async (id, appointmentDto) => {
    return await apiFetch(`/appointments/${id}`, {
      method: 'PUT',
      body: JSON.stringify(appointmentDto),
    });
  },

  // Hủy lịch hẹn (bệnh nhân chỉ hủy được lịch của mình, trước giờ hẹn tối thiểu 60 phút)
  cancelAppointment: async (id, reason) => {
    return await apiFetch(`/appointments/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason: reason || undefined }),
    });
  },

  // Create patient
  createPatient: async (patientDto) => {
    return await apiFetch('/patients', {
      method: 'POST',
      body: JSON.stringify(patientDto),
    });
  },

  // Update patient profile
  updatePatient: async (patientId, patientDto) => {
    return await apiFetch(`/patients/${patientId}`, {
      method: 'PUT',
      body: JSON.stringify(patientDto),
    });
  },

  // Visits / Medical history list
  getVisits: async (patientId) => {
    // Trang chủ, Kết quả, Sổ tay cùng tải lượt khám khi mở app → dùng chung một request đang chạy (giữ 3 giây)
    const key = String(patientId);
    const cached = visitsInFlight.get(key);
    if (cached && Date.now() - cached.at < 3000) return cached.promise;
    const promise = apiFetch(`/visits?patientId=${encodeURIComponent(patientId)}`)
      // Lượt khám mới nhất lên đầu (Trang chủ / Sổ sức khỏe lấy phần tử đầu làm "chỉ số mới nhất")
      .then((list) => (Array.isArray(list) ? list : []).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)))
      .catch((err) => {
        visitsInFlight.delete(key);
        throw err;
      });
    visitsInFlight.set(key, { at: Date.now(), promise });
    return promise;
  },

  // Link tạm (5 phút) xem phiếu kết quả PDF của 1 dịch vụ; máy chủ kiểm lượt khám thuộc bệnh nhân.
  // Không lưu/cache link: mỗi lần mở xin link mới.
  /** Link tạm tới tệp kết quả (PDF/ảnh) nhân viên đính kèm vào dịch vụ */
  getResultFileLink: (visitId, itemId, fileId) =>
    apiFetch(
      `/visits/${encodeURIComponent(visitId)}/services/${encodeURIComponent(itemId)}/files/${encodeURIComponent(fileId)}`,
    ),

  getReportPdfLink: (visitId, itemId) =>
    apiFetch(`/visits/${encodeURIComponent(visitId)}/services/${encodeURIComponent(itemId)}/report-pdf`),

  // Dịch vụ & kết quả của một lượt khám. Dùng API dành cho bệnh nhân (/visits/:id/services, kiểm tra quyền sở hữu);
  // /orders/by-visit là API nội bộ của nhân viên → tài khoản bệnh nhân bị 403 và kết quả CLS không hiện.
  getVisitOrder: async (visitId) => {
    try {
      const res = await apiFetch(`/visits/${encodeURIComponent(visitId)}/services`);
      return {
        ...res,
        items: (res?.items || []).map((i) => ({
          ...i,
          service: { name: i.serviceName, code: i.serviceCode, category: i.category },
        })),
      };
    } catch {
      return null;
    }
  },

  /* ---------- Chăm sóc hộ gia đình (module care) ---------- */
  getMyHousehold: async () => apiFetch('/care/households/mine'),
  createHousehold: async (ownerPatientId) =>
    apiFetch('/care/households', { method: 'POST', body: JSON.stringify({ ownerPatientId }) }),
  updateHousehold: async (householdId, body) =>
    apiFetch(`/care/households/${householdId}`, { method: 'PATCH', body: JSON.stringify(body) }),
  addHouseholdMember: async (householdId, body) =>
    apiFetch(`/care/households/${householdId}/members`, { method: 'POST', body: JSON.stringify(body) }),
  updateHouseholdMember: async (memberId, body) =>
    apiFetch(`/care/household-members/${memberId}`, { method: 'PATCH', body: JSON.stringify(body) }),

  uploadSymptomImage: async (file) => {
    const form = new FormData();
    form.append('file', file);
    const token = getAuthToken();
    const res = await fetch(`${BASE_URL}/website/symptom-uploads`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
    if (!res.ok) throw new Error('Không tải được ảnh lên. Vui lòng thử lại.');
    return res.json();
  },

  getWebsiteCatalog: async () => apiFetch('/website/packages'),
  getWebsiteContents: async (params = {}) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== ''));
    return apiFetch(`/website/contents?${q}`);
  },
  getPublicDoctors: async () => apiFetch('/website/doctors'),
  createPackageRegistration: async (body) =>
    apiFetch('/website/registrations', { method: 'POST', body: JSON.stringify(body) }),
  createSupportRequest: async (body) =>
    apiFetch('/website/support-requests', { method: 'POST', body: JSON.stringify(body) }),

  getHomeVitals: async (patientId, days = 90) => apiFetch(`/care/patients/${patientId}/vitals?days=${days}`),
  recordVital: async (patientId, body) =>
    apiFetch(`/care/patients/${patientId}/vitals`, { method: 'POST', body: JSON.stringify(body) }),
  getCareAlerts: async (patientId) => apiFetch(`/care/patients/${patientId}/alerts`),

  getReferrals: async (patientId) => apiFetch(`/care/patients/${patientId}/referrals`),
  uploadReferralResult: async (referralId, file) => {
    const form = new FormData();
    form.append('file', file);
    const token = getAuthToken();
    const res = await fetch(`${BASE_URL}/upload`, { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: form });
    if (!res.ok) throw new Error('Không tải được tệp lên. Vui lòng thử lại.');
    const { url } = await res.json();
    return apiFetch(`/care/referrals/${referralId}/patient-upload`, { method: 'POST', body: JSON.stringify({ attachmentUrl: url }) });
  },

  getVaccinations: async (patientId) => apiFetch(`/care/patients/${patientId}/vaccinations`),
  addVaccination: async (patientId, body) =>
    apiFetch(`/care/patients/${patientId}/vaccinations`, { method: 'POST', body: JSON.stringify(body) }),
  deleteVaccination: async (id) => apiFetch(`/care/vaccinations/${id}`, { method: 'DELETE' }),

  getScreenings: async (patientId) => apiFetch(`/care/patients/${patientId}/screenings`),
  addScreening: async (patientId, body) =>
    apiFetch(`/care/patients/${patientId}/screenings`, { method: 'POST', body: JSON.stringify(body) }),

  getIntakes: async (patientId, from, to) => apiFetch(`/care/patients/${patientId}/intakes?from=${from}&to=${to}`),
  toggleIntake: async (patientId, body) =>
    apiFetch(`/care/patients/${patientId}/intakes`, { method: 'POST', body: JSON.stringify(body) }),

  // Realtime Chat, WebRTC Telehealth & Push
  getConversations: async () => apiFetch('/realtime/conversations'),
  openConversation: async (body) =>
    apiFetch('/realtime/conversations', { method: 'POST', body: JSON.stringify(body) }),
  getConversationMessages: async (id) => apiFetch(`/realtime/conversations/${id}/messages`),
  sendConversationMessage: async (id, body) =>
    apiFetch(`/realtime/conversations/${id}/messages`, { method: 'POST', body: JSON.stringify(body) }),
  markConversationRead: async (id) =>
    apiFetch(`/realtime/conversations/${id}/read`, { method: 'POST' }),
  getHomeVisitOptions: async () => apiFetch('/home-visits/patient/options'),
  getMyHomeVisits: async (patientId) => apiFetch(`/home-visits/patient/mine?patientId=${encodeURIComponent(patientId)}`),
  createHomeVisit: async (body) => apiFetch('/home-visits/patient', { method: 'POST', body: JSON.stringify(body) }),
  cancelHomeVisit: async (id, reason) =>
    apiFetch(`/home-visits/patient/${id}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) }),
  getTelehealthTerms: async () => apiFetch('/realtime/telehealth/terms'),
  getTelehealthConsentStatus: async (patientId) =>
    apiFetch(`/realtime/telehealth/consents/status?patientId=${encodeURIComponent(patientId)}`),
  createTelehealthConsent: async (body) =>
    apiFetch('/realtime/telehealth/consents', { method: 'POST', body: JSON.stringify(body) }),
  getOrOpenTelehealthSession: async (patientId) =>
    apiFetch(`/realtime/telehealth/patient/${patientId}`),
  endTelehealthSession: async (id, body = {}) =>
    apiFetch(`/realtime/telehealth/sessions/${id}/end`, { method: 'PATCH', body: JSON.stringify(body) }),
  getCallTranscript: async (sessionId) => apiFetch(`/realtime/telehealth/sessions/${sessionId}/transcript`),
  /** Tải tệp lên máy chủ (ảnh, PDF...) → URL dùng làm đính kèm tin nhắn. Tối đa 5MB. */
  uploadFile: async (file) => {
    const form = new FormData();
    form.append('file', file);
    const token = getAuthToken();
    const res = await fetch(`${BASE_URL}/upload`, { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: form });
    if (res.status === 413) throw new Error('Tệp lớn hơn 5MB.');
    if (!res.ok) throw new Error('Không tải được tệp lên. Vui lòng thử lại.');
    const { url } = await res.json();
    return url;
  },
  getPatientActivity: async (patientId) => apiFetch(`/realtime/patients/${patientId}/activity`),
  getIceServers: async () => apiFetch('/realtime/ice-servers'),
  getVisitRating: async (patientId, visitId) =>
    apiFetch(`/realtime/ratings/visit/${visitId}?patientId=${encodeURIComponent(patientId)}`),
  rateConsultation: async (body) =>
    apiFetch('/realtime/ratings', { method: 'POST', body: JSON.stringify(body) }),
  registerPushToken: async (platform, token) =>
    apiFetch('/realtime/push-tokens', { method: 'POST', body: JSON.stringify({ platform, token }) }),
};
