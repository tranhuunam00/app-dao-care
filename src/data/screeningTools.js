/**
 * 10 công cụ tự sàng lọc (4 nhóm bệnh). Mỗi công cụ trả về mức nguy cơ và lời khuyên.
 * Kết quả chỉ để tham khảo, không thay thế chẩn đoán của bác sĩ.
 */
const YES_NO = [
  { label: 'Không', value: 0 },
  { label: 'Có', value: 1 },
];

const sexOf = (ctx) => ctx.sex || 'MALE';

export const TOOLS = [
  {
    id: '01',
    group: 'Béo phì',
    duration: '30 giây',
    title: 'BMI & vòng eo',
    shortTitle: 'BMI & vòng eo',
    desc: 'Chiều cao, cân nặng, vòng eo · chuẩn người châu Á',
    kind: 'bmi',
    booking: 'Đặt lịch tư vấn dinh dưỡng',
  },
  {
    id: '02',
    group: 'Rối loạn chuyển hóa',
    duration: '1 phút',
    title: 'Nguy cơ đái tháo đường típ 2',
    shortTitle: 'đái tháo đường típ 2',
    desc: 'Thang điểm FINDRISC · ước tính nguy cơ trong 10 năm',
    kind: 'quiz',
    questions: [
      { id: 'age', label: 'Tuổi', options: [{ label: 'Dưới 45', value: 0 }, { label: '45–54', value: 2 }, { label: '55–64', value: 3 }, { label: 'Trên 64', value: 4 }] },
      { id: 'bmi', label: 'Chỉ số BMI', options: [{ label: 'Dưới 25', value: 0 }, { label: '25–30', value: 1 }, { label: 'Trên 30', value: 3 }] },
      {
        id: 'waist',
        label: (ctx) => (sexOf(ctx) === 'FEMALE' ? 'Vòng eo (nữ)' : 'Vòng eo (nam)'),
        options: (ctx) =>
          sexOf(ctx) === 'FEMALE'
            ? [{ label: 'Dưới 80 cm', value: 0 }, { label: '80–88 cm', value: 3 }, { label: 'Trên 88 cm', value: 4 }]
            : [{ label: 'Dưới 94 cm', value: 0 }, { label: '94–102 cm', value: 3 }, { label: 'Trên 102 cm', value: 4 }],
      },
      { id: 'active', label: 'Vận động ít nhất 30 phút mỗi ngày?', options: [{ label: 'Có', value: 0 }, { label: 'Không', value: 2 }] },
      { id: 'veg', label: 'Ăn rau, quả mỗi ngày?', options: [{ label: 'Có', value: 0 }, { label: 'Không', value: 1 }] },
      { id: 'bpmed', label: 'Từng dùng thuốc hạ huyết áp?', options: [{ label: 'Không', value: 0 }, { label: 'Có', value: 2 }] },
      { id: 'hg', label: 'Từng được báo đường huyết cao?', options: [{ label: 'Không', value: 0 }, { label: 'Có', value: 5 }] },
      {
        id: 'family',
        label: 'Người thân mắc đái tháo đường?',
        options: [{ label: 'Không', value: 0 }, { label: 'Ông bà, cô chú, anh chị em họ', value: 3 }, { label: 'Bố mẹ, anh chị em ruột, con', value: 5 }],
      },
    ],
    evaluate: (answers) => {
      const score = Object.values(answers).reduce((s, v) => s + v, 0);
      if (score < 7) return { level: 'low', value: `${score} điểm`, label: 'Nguy cơ thấp', note: 'Khoảng 1/100 người mắc trong 10 năm.' };
      if (score <= 11) return { level: 'mid', value: `${score} điểm`, label: 'Hơi tăng', note: 'Khoảng 1/25 người mắc trong 10 năm. Duy trì vận động, ăn nhiều rau.' };
      if (score <= 14) return { level: 'mid', value: `${score} điểm`, label: 'Trung bình', note: 'Khoảng 1/6 người mắc trong 10 năm. Nên xét nghiệm đường huyết.' };
      if (score <= 20) return { level: 'high', value: `${score} điểm`, label: 'Cao', note: 'Khoảng 1/3 người mắc trong 10 năm. Nên đặt lịch xét nghiệm sớm.' };
      return { level: 'high', value: `${score} điểm`, label: 'Rất cao', note: 'Khoảng 1/2 người mắc trong 10 năm. Hãy khám bác sĩ sớm.' };
    },
    booking: 'Đặt lịch xét nghiệm đường huyết',
  },
  {
    id: '03',
    group: 'Rối loạn chuyển hóa',
    duration: '1 phút',
    title: 'Hội chứng chuyển hóa & mỡ máu',
    shortTitle: 'Hội chứng chuyển hóa',
    desc: 'Tiêu chí IDF cho người châu Á · cần kết quả xét nghiệm gần đây',
    kind: 'quiz',
    questions: [
      {
        id: 'waist',
        label: (ctx) => (sexOf(ctx) === 'FEMALE' ? 'Vòng eo từ 80 cm trở lên?' : 'Vòng eo từ 90 cm trở lên?'),
        options: YES_NO,
      },
      { id: 'tg', label: 'Triglycerid ≥ 1,7 mmol/L hoặc đang điều trị?', options: YES_NO },
      { id: 'hdl', label: (ctx) => `HDL-C thấp (${sexOf(ctx) === 'FEMALE' ? '< 1,29' : '< 1,03'} mmol/L) hoặc đang điều trị?`, options: YES_NO },
      { id: 'bp', label: 'Huyết áp ≥ 130/85 mmHg hoặc đang dùng thuốc?', options: YES_NO },
      { id: 'glu', label: 'Đường huyết lúc đói ≥ 5,6 mmol/L hoặc đã mắc đái tháo đường?', options: YES_NO },
    ],
    evaluate: (a) => {
      const others = ['tg', 'hdl', 'bp', 'glu'].filter((k) => a[k] === 1).length;
      if (a.waist === 1 && others >= 2) return { level: 'high', value: 'Có dấu hiệu', label: 'Phù hợp tiêu chí', note: 'Có béo bụng kèm từ 2 yếu tố trở lên. Nên khám để kiểm soát sớm.' };
      if (a.waist === 1 || others >= 2) return { level: 'mid', value: `${others + (a.waist === 1 ? 1 : 0)}/5 yếu tố`, label: 'Cần theo dõi', note: 'Chưa đủ tiêu chí nhưng đã có yếu tố nguy cơ.' };
      return { level: 'low', value: `${others}/5 yếu tố`, label: 'Chưa phát hiện', note: 'Tiếp tục duy trì lối sống lành mạnh.' };
    },
    booking: 'Đặt lịch xét nghiệm mỡ máu',
  },
  {
    id: '04',
    group: 'Tim mạch',
    duration: '30 giây',
    title: 'Phân loại huyết áp tự đo',
    shortTitle: 'Phân loại huyết áp tự đo',
    desc: 'Huyết áp đo tại nhà · trung bình các lần đo',
    kind: 'bp',
    booking: 'Đặt lịch khám tim mạch',
  },
  {
    id: '05',
    group: 'Tim mạch',
    duration: '1 phút',
    title: 'Nguy cơ tim mạch 10 năm',
    shortTitle: 'Nguy cơ tim mạch 10 năm',
    desc: 'Ước lượng sơ bộ theo số yếu tố nguy cơ chính',
    kind: 'quiz',
    questions: [
      { id: 'age', label: (ctx) => (sexOf(ctx) === 'FEMALE' ? 'Từ 55 tuổi trở lên?' : 'Từ 45 tuổi trở lên?'), options: YES_NO },
      { id: 'smoke', label: 'Đang hút thuốc lá?', options: YES_NO },
      { id: 'htn', label: 'Tăng huyết áp?', options: YES_NO },
      { id: 'dm', label: 'Đái tháo đường?', options: YES_NO },
      { id: 'lipid', label: 'Mỡ máu cao (LDL-C hoặc cholesterol)?', options: YES_NO },
      { id: 'family', label: 'Bố/anh em trai bệnh tim trước 55 tuổi, mẹ/chị em gái trước 65 tuổi?', options: YES_NO },
    ],
    evaluate: (a) => {
      const n = Object.values(a).filter((v) => v === 1).length;
      if (n >= 3) return { level: 'high', value: `${n} yếu tố`, label: 'Nguy cơ cao', note: 'Nên khám để đánh giá bằng thang điểm đầy đủ và xét nghiệm.' };
      if (n === 2) return { level: 'mid', value: `${n} yếu tố`, label: 'Trung bình', note: 'Nên kiểm tra mỡ máu, đường huyết và huyết áp định kỳ.' };
      return { level: 'low', value: `${n} yếu tố`, label: 'Nguy cơ thấp', note: 'Duy trì vận động và ăn uống lành mạnh.' };
    },
    booking: 'Đặt lịch khám tim mạch',
  },
  {
    id: '06',
    group: 'Ung bướu',
    duration: '1 phút',
    title: 'Nguy cơ ung thư vú',
    shortTitle: 'Nguy cơ ung thư vú',
    desc: 'Tuổi, tiền sử gia đình, nội tiết',
    kind: 'quiz',
    questions: [
      { id: 'age', label: 'Tuổi', options: [{ label: 'Dưới 40', value: 0 }, { label: '40–74', value: 1 }, { label: 'Trên 74', value: 2 }] },
      { id: 'family', label: 'Mẹ, chị em gái hoặc con gái từng bị ung thư vú/buồng trứng?', options: YES_NO },
      { id: 'gene', label: 'Mang đột biến gen BRCA hoặc từng xạ trị vùng ngực trước 30 tuổi?', options: YES_NO },
      { id: 'sign', label: 'Sờ thấy khối u, tiết dịch hoặc thay đổi da núm vú?', options: YES_NO },
    ],
    evaluate: (a) => {
      if (a.sign === 1) return { level: 'high', value: 'Cần khám', label: 'Có dấu hiệu bất thường', note: 'Hãy đặt lịch khám sớm, không chờ đến kỳ tầm soát.' };
      if (a.family === 1 || a.gene === 1) return { level: 'high', value: 'Nguy cơ cao', label: 'Cần tư vấn riêng', note: 'Bác sĩ sẽ tư vấn tầm soát sớm hơn và có thể kèm chụp cộng hưởng từ.' };
      if (a.age === 1) return { level: 'mid', value: '2 năm/lần', label: 'Trong độ tuổi tầm soát', note: 'Phụ nữ 40–74 tuổi nguy cơ trung bình: chụp nhũ ảnh 2 năm/lần.' };
      return { level: 'low', value: 'Theo dõi', label: 'Nguy cơ trung bình', note: 'Tự khám vú hằng tháng và khám định kỳ cùng bác sĩ.' };
    },
    sexOnly: 'FEMALE',
    booking: 'Đặt lịch tầm soát ung thư vú',
  },
  {
    id: '07',
    group: 'Ung bướu',
    duration: '1 phút',
    title: 'Nguy cơ ung thư phổi',
    shortTitle: 'Nguy cơ ung thư phổi',
    desc: 'Tuổi và tiền sử hút thuốc',
    kind: 'quiz',
    questions: [
      { id: 'age', label: 'Từ 50 đến 80 tuổi?', options: YES_NO },
      { id: 'pack', label: 'Hút thuốc từ 20 bao-năm trở lên? (số bao/ngày × số năm hút)', options: YES_NO },
      { id: 'recent', label: 'Đang hút hoặc bỏ thuốc chưa đến 15 năm?', options: YES_NO },
      { id: 'sign', label: 'Ho kéo dài trên 3 tuần, ho ra máu hoặc sụt cân không rõ lý do?', options: YES_NO },
    ],
    evaluate: (a) => {
      if (a.sign === 1) return { level: 'high', value: 'Cần khám', label: 'Có triệu chứng', note: 'Hãy đặt lịch khám sớm.' };
      if (a.age === 1 && a.pack === 1 && a.recent === 1) return { level: 'high', value: 'Hằng năm', label: 'Nên chụp CT liều thấp', note: 'Bạn thuộc nhóm nên tầm soát ung thư phổi hằng năm.' };
      return { level: 'low', value: 'Chưa cần', label: 'Chưa thuộc nhóm tầm soát', note: 'Không hút thuốc là cách phòng ung thư phổi tốt nhất.' };
    },
    booking: 'Đặt lịch khám hô hấp',
  },
  {
    id: '08',
    group: 'Ung bướu',
    duration: '1 phút',
    title: 'Nguy cơ ung thư đại trực tràng',
    shortTitle: 'Nguy cơ ung thư đại trực tràng',
    desc: 'Tuổi, tiền sử gia đình, dấu hiệu báo động',
    kind: 'quiz',
    questions: [
      { id: 'age', label: 'Từ 45 đến 75 tuổi?', options: YES_NO },
      { id: 'family', label: 'Bố mẹ, anh chị em ruột từng bị ung thư đại trực tràng hoặc polyp?', options: YES_NO },
      { id: 'sign', label: 'Đi ngoài ra máu, thay đổi thói quen đại tiện kéo dài hoặc sụt cân?', options: YES_NO },
    ],
    evaluate: (a) => {
      if (a.sign === 1) return { level: 'high', value: 'Cần khám', label: 'Có dấu hiệu báo động', note: 'Hãy đặt lịch khám tiêu hóa sớm.' };
      if (a.family === 1) return { level: 'high', value: 'Tầm soát sớm', label: 'Nguy cơ cao', note: 'Thường nên nội soi sớm hơn 45 tuổi, bác sĩ sẽ tư vấn.' };
      if (a.age === 1) return { level: 'mid', value: 'Định kỳ', label: 'Trong độ tuổi tầm soát', note: 'Xét nghiệm máu ẩn trong phân hằng năm hoặc nội soi 10 năm/lần.' };
      return { level: 'low', value: 'Chưa cần', label: 'Nguy cơ thấp', note: 'Ăn nhiều chất xơ, hạn chế thịt đỏ và đồ chế biến sẵn.' };
    },
    booking: 'Đặt lịch khám tiêu hóa',
  },
  {
    id: '09',
    group: 'Ung bướu',
    duration: '1 phút',
    title: 'Nguy cơ ung thư gan',
    shortTitle: 'Nguy cơ ung thư gan',
    desc: 'Viêm gan virus, xơ gan, rượu bia',
    kind: 'quiz',
    questions: [
      { id: 'hbv', label: 'Viêm gan B hoặc C mạn tính?', options: YES_NO },
      { id: 'cirrhosis', label: 'Đã được chẩn đoán xơ gan?', options: YES_NO },
      { id: 'alcohol', label: 'Uống rượu bia nhiều, thường xuyên?', options: YES_NO },
      { id: 'family', label: 'Người thân trực hệ từng bị ung thư gan?', options: YES_NO },
    ],
    evaluate: (a) => {
      if (a.hbv === 1 || a.cirrhosis === 1) return { level: 'high', value: '6 tháng/lần', label: 'Nguy cơ cao', note: 'Nên siêu âm gan và xét nghiệm AFP mỗi 6 tháng.' };
      if (a.alcohol === 1 || a.family === 1) return { level: 'mid', value: 'Kiểm tra', label: 'Cần theo dõi', note: 'Nên xét nghiệm viêm gan B, C và chức năng gan.' };
      return { level: 'low', value: 'Thấp', label: 'Nguy cơ thấp', note: 'Tiêm vắc xin viêm gan B nếu chưa có miễn dịch.' };
    },
    booking: 'Đặt lịch khám gan mật',
  },
  {
    id: '10',
    group: 'Ung bướu',
    duration: '1 phút',
    title: 'Nguy cơ ung thư dạ dày',
    shortTitle: 'Nguy cơ ung thư dạ dày',
    desc: 'Vi khuẩn HP, tiền sử gia đình, dấu hiệu báo động',
    kind: 'quiz',
    questions: [
      { id: 'age', label: 'Từ 40 tuổi trở lên?', options: YES_NO },
      { id: 'hp', label: 'Từng nhiễm vi khuẩn HP hoặc viêm teo dạ dày?', options: YES_NO },
      { id: 'family', label: 'Người thân trực hệ từng bị ung thư dạ dày?', options: YES_NO },
      { id: 'sign', label: 'Đau thượng vị kéo dài, nôn ra máu, phân đen hoặc sụt cân?', options: YES_NO },
    ],
    evaluate: (a) => {
      if (a.sign === 1) return { level: 'high', value: 'Cần khám', label: 'Có dấu hiệu báo động', note: 'Hãy đặt lịch khám tiêu hóa sớm.' };
      const n = ['age', 'hp', 'family'].filter((k) => a[k] === 1).length;
      if (n >= 2) return { level: 'high', value: 'Nội soi', label: 'Nguy cơ cao', note: 'Bác sĩ sẽ cân nhắc nội soi dạ dày.' };
      if (n === 1) return { level: 'mid', value: 'Theo dõi', label: 'Cần theo dõi', note: 'Điều trị HP nếu có, hạn chế đồ muối, hun khói.' };
      return { level: 'low', value: 'Thấp', label: 'Nguy cơ thấp', note: 'Duy trì ăn uống lành mạnh.' };
    },
    booking: 'Đặt lịch khám tiêu hóa',
  },
];

export const LEVEL_TAG = {
  low: { tone: 'green' },
  mid: { tone: 'outline-amber' },
  high: { tone: 'red' },
};

/** BMI chuẩn người châu Á (WHO khu vực Tây Thái Bình Dương, 2000). */
export function classifyBmi(bmi) {
  if (bmi < 18.5) return { label: 'Thiếu cân', level: 'mid' };
  if (bmi < 23) return { label: 'Bình thường', level: 'low' };
  if (bmi < 25) return { label: 'Thừa cân', level: 'mid' };
  if (bmi < 30) return { label: 'Béo phì độ I', level: 'high' };
  return { label: 'Béo phì độ II', level: 'high' };
}

/** Huyết áp đo tại nhà: ngưỡng tăng huyết áp là 135/85 mmHg. */
export function classifyHomeBp(sys, dia) {
  if (sys >= 180 || dia >= 110) return { level: 'high', label: 'Rất cao', note: 'Nếu kèm đau ngực, khó thở, yếu liệt: gọi 115 ngay. Nếu không, đi khám trong hôm nay.' };
  if (sys >= 160 || dia >= 100) return { level: 'high', label: 'Tăng huyết áp mức vừa – nặng', note: 'Nên đặt lịch khám trong vài ngày tới.' };
  if (sys >= 135 || dia >= 85) return { level: 'high', label: 'Nghi tăng huyết áp', note: 'Huyết áp tại nhà từ 135/85 trở lên. Đo thêm 7 ngày và khám bác sĩ.' };
  if (sys >= 130 || dia >= 80) return { level: 'mid', label: 'Bình thường cao', note: 'Giảm muối, vận động đều, đo lại mỗi tuần.' };
  if (sys < 90 || dia < 60) return { level: 'mid', label: 'Huyết áp thấp', note: 'Nếu chóng mặt, mệt nhiều hãy hỏi bác sĩ.' };
  return { level: 'low', label: 'Bình thường', note: 'Tiếp tục đo định kỳ.' };
}
