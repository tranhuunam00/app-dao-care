/**
 * Lịch tiêm chủng và khuyến nghị tầm soát tham khảo.
 * Trẻ em: Chương trình Tiêm chủng mở rộng (Bộ Y tế). Người lớn và tầm soát: khuyến nghị phổ biến (WHO, USPSTF).
 * Chỉ để nhắc lịch; bác sĩ gia đình quyết định chỉ định cụ thể.
 */

/** ageMonths: tháng tuổi nên tiêm; repeatYears: nhắc lại định kỳ; minAge/maxAge tính theo năm. */
export const VACCINES = [
  { id: 'bcg', name: 'Lao (BCG)', dose: 'sơ sinh', ageMonths: 0, child: true },
  { id: 'hepb0', name: 'Viêm gan B', dose: 'mũi sơ sinh', ageMonths: 0, child: true },
  { id: '5in1-1', name: 'Vắc xin 5 trong 1', dose: 'mũi 1', ageMonths: 2, child: true },
  { id: 'opv-1', name: 'Bại liệt uống', dose: 'lần 1', ageMonths: 2, child: true },
  { id: '5in1-2', name: 'Vắc xin 5 trong 1', dose: 'mũi 2', ageMonths: 3, child: true },
  { id: 'opv-2', name: 'Bại liệt uống', dose: 'lần 2', ageMonths: 3, child: true },
  { id: '5in1-3', name: 'Vắc xin 5 trong 1', dose: 'mũi 3', ageMonths: 4, child: true },
  { id: 'opv-3', name: 'Bại liệt uống', dose: 'lần 3', ageMonths: 4, child: true },
  { id: 'ipv-1', name: 'Bại liệt tiêm (IPV)', dose: 'mũi 1', ageMonths: 5, child: true },
  { id: 'measles-1', name: 'Sởi', dose: 'mũi 1', ageMonths: 9, child: true },
  { id: 'ipv-2', name: 'Bại liệt tiêm (IPV)', dose: 'mũi 2', ageMonths: 9, child: true },
  { id: 'je-1', name: 'Viêm não Nhật Bản', dose: 'mũi 1', ageMonths: 12, child: true },
  { id: 'je-2', name: 'Viêm não Nhật Bản', dose: 'mũi 2', ageMonths: 12.5, child: true },
  { id: 'mr', name: 'Sởi – Rubella', dose: 'mũi nhắc', ageMonths: 18, child: true },
  { id: 'dpt-b', name: 'Bạch hầu – Ho gà – Uốn ván', dose: 'mũi nhắc', ageMonths: 18, child: true },
  { id: 'je-3', name: 'Viêm não Nhật Bản', dose: 'mũi 3', ageMonths: 24, child: true },
  { id: 'flu', name: 'Cúm mùa', dose: 'hằng năm', repeatYears: 1, minAgeMonths: 6 },
  { id: 'hpv', name: 'HPV (phòng ung thư cổ tử cung)', dose: '2–3 mũi', minAge: 9, maxAge: 45 },
  { id: 'covid', name: 'COVID-19', dose: 'nhắc định kỳ', repeatYears: 1, minAge: 6 },
  { id: 'td', name: 'Uốn ván – Bạch hầu (Td)', dose: 'nhắc 10 năm/lần', repeatYears: 10, minAge: 18 },
  { id: 'zoster', name: 'Zona thần kinh', dose: '2 mũi', minAge: 50 },
  { id: 'pneumo', name: 'Phế cầu', dose: 'người cao tuổi', minAge: 65 },
];

/** Khuyến nghị tầm soát theo tuổi, giới. tool: mã công cụ tự sàng lọc liên quan. */
export const SCREENINGS = [
  { id: 'bp', name: 'Đo huyết áp', note: 'Ít nhất mỗi năm một lần', minAge: 18, tool: '04' },
  { id: 'bmi', name: 'BMI & vòng eo', note: 'Mỗi lần khám định kỳ', minAge: 18, tool: '01' },
  { id: 'dm', name: 'Đường huyết (đái tháo đường típ 2)', note: '3 năm/lần nếu thừa cân', minAge: 35, maxAge: 70, tool: '02' },
  { id: 'lipid', name: 'Mỡ máu', note: '5 năm/lần, sớm hơn nếu có nguy cơ', minAge: 40, tool: '05' },
  { id: 'cervix', name: 'Ung thư cổ tử cung', note: 'Tế bào học 3 năm/lần hoặc HPV 5 năm/lần', minAge: 21, maxAge: 65, sex: 'FEMALE' },
  { id: 'breast', name: 'Ung thư vú', note: 'Chụp nhũ ảnh 2 năm/lần', minAge: 40, maxAge: 74, sex: 'FEMALE', tool: '06' },
  { id: 'colon', name: 'Ung thư đại trực tràng', note: 'Xét nghiệm phân hằng năm hoặc nội soi 10 năm/lần', minAge: 45, maxAge: 75, tool: '08' },
  { id: 'lung', name: 'Ung thư phổi', note: 'Chụp CT liều thấp hằng năm nếu hút thuốc nhiều', minAge: 50, maxAge: 80, tool: '07' },
  { id: 'child-growth', name: 'Theo dõi tăng trưởng', note: 'Cân, đo chiều cao mỗi 3–6 tháng', maxAge: 15 },
];
