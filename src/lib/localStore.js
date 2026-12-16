/**
 * Dữ liệu chỉ lưu trên máy (chưa có API backend): quan hệ trong hộ, liều thuốc đã uống,
 * mũi tiêm tự khai báo, kết quả tự sàng lọc, bài viết đã lưu, giao diện sáng/tối.
 * Gói theo tài khoản đăng nhập để người khác dùng chung máy không thấy.
 */
const PREFIX = 'dcare:';
const ACCOUNT_KEY = 'patient_account';

function accountScope() {
  try {
    const acc = JSON.parse(localStorage.getItem(ACCOUNT_KEY) || 'null');
    return acc?.username || acc?.email || 'guest';
  } catch {
    return 'guest';
  }
}

const keyOf = (name, scoped) => `${PREFIX}${scoped ? `${accountScope()}:` : ''}${name}`;

export function readLocal(name, fallback, { scoped = true } = {}) {
  try {
    const raw = localStorage.getItem(keyOf(name, scoped));
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeLocal(name, value, { scoped = true } = {}) {
  localStorage.setItem(keyOf(name, scoped), JSON.stringify(value));
}

/** Cập nhật một mục theo id bệnh nhân trong một bảng { [patientId]: value }. */
export function updatePatientMap(name, patientId, updater, fallback) {
  const all = readLocal(name, {});
  all[patientId] = updater(all[patientId] ?? fallback);
  writeLocal(name, all);
  return all[patientId];
}

export const readPatientMap = (name, patientId, fallback) => readLocal(name, {})[patientId] ?? fallback;
