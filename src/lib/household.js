import { ageInYears } from '../utils/vitals';
import { givenName } from './format';
import { readLocal, writeLocal } from './localStore';

/** Quan hệ với chủ hộ (lưu trên máy: backend chưa có trường quan hệ hộ gia đình). */
export const RELATIONS = ['Chủ hộ', 'Bố', 'Mẹ', 'Vợ', 'Chồng', 'Con', 'Ông', 'Bà', 'Anh', 'Chị', 'Em', 'Cháu', 'Khác'];
const OWNER = 'Chủ hộ';
const RELATIONS_KEY = 'relations';

export const readRelations = () => readLocal(RELATIONS_KEY, {});

export function saveRelation(patientId, relation) {
  const all = readRelations();
  if (relation === OWNER) {
    // Một hộ chỉ có một chủ hộ
    Object.keys(all).forEach((id) => {
      if (all[id] === OWNER) delete all[id];
    });
  }
  all[patientId] = relation;
  writeLocal(RELATIONS_KEY, all);
  return all;
}

/**
 * Chủ hộ: hồ sơ được đánh dấu "Chủ hộ"; nếu chưa đánh dấu thì là hồ sơ tạo sớm nhất
 * (thường là hồ sơ tạo lúc đăng ký tài khoản).
 */
export function findOwner(patients, relations = readRelations()) {
  if (!patients?.length) return null;
  const marked = patients.find((p) => relations[p.id] === OWNER);
  if (marked) return marked;
  return [...patients].sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0))[0];
}

export function relationOf(patient, owner, relations = readRelations()) {
  if (!patient) return '';
  if (relations[patient.id]) return relations[patient.id];
  return owner && patient.id === owner.id ? OWNER : '';
}

/** Nhãn ngắn trên chip thành viên: "Tôi", "Mẹ", hoặc "Bé Ngọc" cho trẻ nhỏ. */
export function chipLabel(patient, owner, relations) {
  const rel = relationOf(patient, owner, relations);
  if (rel === OWNER) return 'Tôi';
  const age = ageInYears(patient.dob);
  if ((rel === 'Con' || rel === 'Cháu' || !rel) && age != null && age < 12) return `Bé ${givenName(patient.fullName)}`;
  if (rel && rel !== 'Khác') return rel;
  return givenName(patient.fullName);
}

/** "Mẹ, 68 tuổi" — dùng ở phụ đề các màn. */
export function memberCaption(patient, owner, relations, age) {
  const rel = relationOf(patient, owner, relations);
  return [rel === OWNER ? 'Chủ hộ' : rel, age].filter(Boolean).join(', ');
}

/** Ảnh minh họa theo giới tính và tuổi (bộ hình trong bản thiết kế). */
export function avatarFor(patient) {
  const age = ageInYears(patient?.dob);
  if (patient?.gender === 'FEMALE') {
    if (age != null && age < 13) return '/illustrations/member-girl.png';
    if (age != null && age >= 60) return '/illustrations/member-grandma.png';
    return '/illustrations/member-woman.png';
  }
  return '/illustrations/member-man.png';
}
