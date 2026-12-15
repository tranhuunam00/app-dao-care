const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

let onUnauthorizedCallback = null;
const PATIENT_TOKEN_KEY = 'patient_jwt_token';
const PATIENT_REFRESH_TOKEN_KEY = 'patient_refresh_token';
const PATIENT_PROFILES_KEY = 'patient_profiles';
const SELECTED_PATIENT_KEY = 'selected_patient';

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


// Get auth token directly from localStorage
function getAuthToken() {
  return localStorage.getItem(PATIENT_TOKEN_KEY);
}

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
}

function clearPatientSession() {
  localStorage.removeItem(PATIENT_TOKEN_KEY);
  localStorage.removeItem(PATIENT_REFRESH_TOKEN_KEY);
  localStorage.removeItem(PATIENT_PROFILES_KEY);
  localStorage.removeItem(SELECTED_PATIENT_KEY);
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
    throw new Error(`API error: ${res.statusText} (${res.status})`);
  }

  if (res.status === 204) return null;

  return await res.json();
}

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
      throw new Error('Sai tài khoản hoặc mật khẩu.');
    }

    const data = await res.json();
    persistAuthSession(data);
    return data;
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

  getStoredPatientProfiles: () => {
    const raw = localStorage.getItem(PATIENT_PROFILES_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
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
    return await apiFetch(`/visits?patientId=${encodeURIComponent(patientId)}`);
  }
};
