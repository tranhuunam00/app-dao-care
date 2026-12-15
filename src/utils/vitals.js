// Khoảng sinh hiệu tham khảo theo tuổi (lúc nghỉ, thức). Trẻ em mạch nhanh và huyết áp thấp hơn người lớn,
// nên dùng chung ngưỡng người lớn sẽ báo "Nhanh" sai cho trẻ và hiện khoảng bình thường sai trên màn Kết quả.
const BANDS = [
  { maxAge: 1, pulse: [100, 160], sys: [70, 100], dia: [45, 65] },
  { maxAge: 6, pulse: [80, 130], sys: [80, 110], dia: [50, 70] },
  { maxAge: 13, pulse: [70, 110], sys: [90, 120], dia: [55, 80] },
  { maxAge: Infinity, pulse: [60, 90], sys: [90, 130], dia: [60, 80] },
];

/** Tuổi tròn năm tại ngày `at` (mặc định hôm nay); null nếu không có ngày sinh. */
export function ageInYears(dob, at = new Date()) {
  if (!dob) return null;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return null;
  let age = at.getFullYear() - birth.getFullYear();
  const m = at.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && at.getDate() < birth.getDate())) age--;
  return Math.max(age, 0);
}

/** Khoảng tham khảo cho bệnh nhân; không rõ tuổi thì dùng ngưỡng người lớn. */
export function vitalRanges(dob, at) {
  const age = ageInYears(dob, at);
  const band = BANDS.find((b) => (age ?? 99) < b.maxAge);
  return {
    ...band,
    pulseLabel: `${band.pulse[0]} - ${band.pulse[1]}`,
    bpLabel: `${band.sys[0]}/${band.dia[0]} - ${band.sys[1]}/${band.dia[1]}`,
  };
}
