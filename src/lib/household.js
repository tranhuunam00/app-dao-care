import { ageInYears } from '../utils/vitals';
import { apiService } from '../services/api';
import { givenName } from './format';
import { readLocal, writeLocal } from './localStore';

/** Quan hệ với chủ hộ: lưu ở hộ gia đình trên máy chủ (/care/households), giữ bản sao trên máy để mở app nhanh. */
export const RELATIONS = ['Chủ hộ', 'Bố', 'Mẹ', 'Vợ', 'Chồng', 'Con', 'Ông', 'Bà', 'Anh', 'Chị', 'Em', 'Cháu', 'Khác'];
const OWNER = 'Chủ hộ';
const RELATIONS_KEY = 'relations';

export const readRelations = () => readLocal(RELATIONS_KEY, {});

/* Ánh xạ nhãn trên app ↔ mã quan hệ của máy chủ (theo giới tính) */
const TO_API = {
  'Chủ hộ': 'OWNER',
  Bố: 'PARENT',
  Mẹ: 'PARENT',
  Vợ: 'SPOUSE',
  Chồng: 'SPOUSE',
  Con: 'CHILD',
  Ông: 'GRANDPARENT',
  Bà: 'GRANDPARENT',
  Anh: 'SIBLING',
  Chị: 'SIBLING',
  Em: 'SIBLING',
  Cháu: 'GRANDCHILD',
  Khác: 'OTHER',
};
function labelFromApi(relation, gender) {
  const female = gender === 'FEMALE';
  switch (relation) {
    case 'OWNER':
      return OWNER;
    case 'SPOUSE':
      return female ? 'Vợ' : 'Chồng';
    case 'PARENT':
      return female ? 'Mẹ' : 'Bố';
    case 'GRANDPARENT':
      return female ? 'Bà' : 'Ông';
    case 'CHILD':
      return 'Con';
    case 'GRANDCHILD':
      return 'Cháu';
    case 'SIBLING':
      return female ? 'Chị' : 'Anh';
    default:
      return 'Khác';
  }
}

let household = null;
let householdExisted = false;
export const currentHousehold = () => household;
/** Hộ đã có trên máy chủ từ trước lần đồng bộ này (không phải vừa tạo) → đã qua onboarding. */
export const householdWasConfirmed = () => householdExisted;

/**
 * Đồng bộ hộ gia đình với máy chủ: tạo hộ nếu chưa có (chủ hộ = hồ sơ chủ tài khoản),
 * thêm các hồ sơ của tài khoản chưa thuộc hộ, rồi lấy quan hệ từ máy chủ làm chuẩn.
 */
export async function syncHousehold(patients) {
  if (!patients?.length) return null;
  const local = readRelations();
  let hh = await apiService.getMyHousehold().catch(() => null);
  householdExisted = !!hh;
  if (!hh) hh = await apiService.createHousehold(findOwner(patients, local).id).catch(() => null);
  if (!hh) return null;
  const inHousehold = new Set(hh.members.map((m) => m.patientId).filter(Boolean));
  const missing = patients.filter((p) => !inHousehold.has(p.id));
  for (const p of missing) {
    const relation = TO_API[local[p.id]] && local[p.id] !== OWNER ? TO_API[local[p.id]] : 'OTHER';
    hh = (await apiService.addHouseholdMember(hh.id, { patientId: p.id, relation }).catch(() => null)) || hh;
  }
  household = hh;
  const map = {};
  hh.members.forEach((m) => {
    if (m.patientId) map[m.patientId] = labelFromApi(m.relation, m.patient?.gender);
  });
  writeLocal(RELATIONS_KEY, map);
  return map;
}

/** Lưu quan hệ lên máy chủ (đổi chủ hộ chỉ nhân viên phòng khám làm được). */
export async function saveRelationRemote(patientId, relation, access) {
  if (!household || (!TO_API[relation] && !access)) return household;
  const member = household.members.find((m) => m.patientId === patientId);
  if (member?.relation === 'OWNER' && !access) return household;
  const body = {};
  if (relation && relation !== OWNER && TO_API[relation] && member?.relation !== 'OWNER') {
    body.relation = TO_API[relation];
  }
  if (access && member?.relation !== 'OWNER') {
    body.access = access;
  }
  if (!Object.keys(body).length) return household;
  const updated = member
    ? await apiService.updateHouseholdMember(member.id, body)
    : await apiService.addHouseholdMember(household.id, { patientId, relation: body.relation || 'OTHER', access: access || 'VIEW' });
  if (updated?.members) {
    household = updated;
  } else {
    household = (await apiService.getMyHousehold().catch(() => null)) || household;
  }
  return household;
}

export function accessOf(patientId) {
  const member = household?.members?.find((m) => m.patientId === patientId);
  if (!member) return 'FULL';
  return member.access === 'VIEW' ? 'VIEW' : 'FULL';
}

export async function refreshHouseholdCache() {
  const hh = await apiService.getMyHousehold().catch(() => null);
  if (hh) household = hh;
  return household;
}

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

/** Ảnh đại diện thật nếu có, fallback minh họa theo giới tính và tuổi. */
export function avatarFor(patient) {
  if (patient?.avatarUrl) return patient.avatarUrl;
  const age = ageInYears(patient?.dob);
  if (patient?.gender === 'FEMALE') {
    if (age != null && age < 13) return '/illustrations/member-girl.png';
    if (age != null && age >= 60) return '/illustrations/member-grandma.png';
    return '/illustrations/member-woman.png';
  }
  return '/illustrations/member-man.png';
}
