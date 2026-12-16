/** Nội dung Thư viện sức khỏe (tĩnh, dùng chung với website D-CARE). */
export const LIBRARY_TYPES = [
  { key: 'article', label: 'Bài viết' },
  { key: 'guide', label: 'Cẩm nang' },
  { key: 'infographic', label: 'Infographic' },
  { key: 'screening', label: 'Sàng lọc' },
];

export const LIBRARY_TOPICS = ['Tất cả', 'Bệnh mạn tính', 'Nhi khoa', 'Người cao tuổi', 'Dinh dưỡng'];

const AUTHOR = 'Đội ngũ y khoa D-CARE';

export const ARTICLES = [
  {
    id: 'bp-home',
    type: 'article',
    topic: 'Bệnh mạn tính',
    minutes: 6,
    featured: true,
    title: 'Tăng huyết áp: vì sao cần đo tại nhà và theo dõi cùng bác sĩ gia đình?',
    author: AUTHOR,
    body: [
      'Huyết áp thay đổi theo giờ trong ngày, theo cảm xúc và cả lúc ngồi trước bác sĩ. Một lần đo ở phòng khám có thể cao hơn hoặc thấp hơn huyết áp thật của bạn.',
      'Đo tại nhà đều đặn giúp bác sĩ thấy được xu hướng: thuốc có đủ liều không, chế độ ăn giảm muối có hiệu quả không, có cần điều chỉnh sớm không.',
      { list: ['Đo vào cùng giờ mỗi sáng và tối trong 7 ngày trước buổi tái khám.', 'Mỗi lần đo 2 lần, cách nhau 1 phút, ghi cả hai kết quả.', 'Huyết áp đo tại nhà từ 135/85 mmHg trở lên được xem là cao, nên báo bác sĩ.'] },
      'Nếu huyết áp từ 180/110 mmHg trở lên kèm đau ngực, khó thở, yếu liệt hay nói khó, hãy gọi cấp cứu 115 ngay.',
    ],
  },
  {
    id: 'low-salt',
    type: 'article',
    topic: 'Dinh dưỡng',
    minutes: 5,
    title: 'Bữa ăn giảm muối cho cả nhà mà vẫn ngon miệng',
    author: AUTHOR,
    body: [
      'Tổ chức Y tế Thế giới khuyến nghị người lớn ăn dưới 5 g muối mỗi ngày (khoảng một thìa cà phê), tính cả muối trong nước mắm, bột canh và thực phẩm chế biến sẵn.',
      { list: ['Nêm sau cùng và nếm trước khi thêm.', 'Dùng chanh, tỏi, gừng, rau thơm để tăng vị thay cho muối.', 'Pha loãng nước chấm, hạn chế chấm thêm khi đã nêm.', 'Hạn chế dưa muối, xúc xích, mì gói, đồ hộp.'] },
      'Vị giác quen dần với ít muối sau khoảng 2–3 tuần. Giảm từ từ để cả nhà dễ thích nghi.',
    ],
  },
  {
    id: 'child-vaccine',
    type: 'article',
    topic: 'Nhi khoa',
    minutes: 4,
    title: 'Lịch tiêm chủng cho trẻ dưới 6 tuổi cần nhớ',
    author: AUTHOR,
    body: [
      'Chương trình Tiêm chủng mở rộng của Bộ Y tế cung cấp miễn phí các vắc xin cơ bản cho trẻ. Tiêm đúng lịch giúp trẻ có miễn dịch trước độ tuổi dễ mắc bệnh.',
      { list: ['Sơ sinh: Lao (BCG), Viêm gan B mũi sơ sinh trong 24 giờ đầu.', '2, 3, 4 tháng: vắc xin 5 trong 1 và bại liệt uống.', '9 tháng: Sởi mũi 1.', '12 tháng trở đi: Viêm não Nhật Bản 2 mũi cách 1–2 tuần, mũi 3 sau 1 năm.', '18 tháng: Sởi – Rubella và nhắc Bạch hầu – Ho gà – Uốn ván.'] },
      'Lịch có thể khác nếu trẻ tiêm dịch vụ. Mang sổ tiêm chủng khi đi khám để bác sĩ tư vấn mũi tiếp theo.',
    ],
  },
  {
    id: 'fall-prevention',
    type: 'article',
    topic: 'Người cao tuổi',
    minutes: 5,
    title: 'Phòng ngã cho người cao tuổi trong nhà',
    author: AUTHOR,
    body: [
      'Ngã là nguyên nhân hàng đầu gây gãy xương hông ở người cao tuổi. Phần lớn các cú ngã xảy ra ngay trong nhà và có thể phòng tránh.',
      { list: ['Đủ ánh sáng ở hành lang, cầu thang, nhà vệ sinh; có đèn ngủ ban đêm.', 'Lắp tay vịn trong nhà tắm, dùng thảm chống trơn.', 'Dọn dây điện, thảm mép quăn trên lối đi.', 'Đi dép vừa chân, đế chống trơn.', 'Rà soát thuốc gây chóng mặt cùng bác sĩ gia đình.'] },
      'Tập thăng bằng và sức cơ chân đều đặn giảm rõ nguy cơ ngã. Hỏi bác sĩ về bài tập phù hợp.',
    ],
  },
  {
    id: 'season-respiratory',
    type: 'guide',
    topic: 'Nhi khoa',
    minutes: 4,
    title: 'Phòng bệnh hô hấp cho trẻ khi giao mùa',
    author: 'Cẩm nang mùa đông',
    body: [
      'Thời tiết giao mùa làm tăng các bệnh viêm đường hô hấp, cúm và viêm phổi ở trẻ.',
      { list: ['Rửa tay bằng xà phòng trước khi ăn và sau khi ra ngoài.', 'Giữ ấm cổ, ngực, bàn chân khi trời lạnh.', 'Tiêm cúm hằng năm cho trẻ từ 6 tháng tuổi.', 'Cho trẻ nghỉ học khi sốt, ho nhiều để tránh lây.'] },
      'Đưa trẻ đi khám ngay khi thở nhanh, rút lõm lồng ngực, bỏ bú, li bì hoặc sốt cao không hạ.',
    ],
  },
  {
    id: 'bp-steps',
    type: 'infographic',
    topic: 'Bệnh mạn tính',
    minutes: 3,
    title: 'Đo huyết áp tại nhà đúng cách trong 5 bước',
    author: 'Hướng dẫn tại nhà · 5 bước',
    body: [
      { list: ['Không uống cà phê, hút thuốc, vận động mạnh 30 phút trước khi đo.', 'Ngồi tựa lưng, nghỉ 5 phút, hai chân chạm sàn, không bắt chéo.', 'Quấn băng đo ngang mức tim, sát da, trên khuỷu tay 2–3 cm.', 'Không nói chuyện khi đo; đo 2 lần cách nhau 1 phút.', 'Ghi lại kết quả và giờ đo, mang theo khi tái khám.'] },
    ],
  },
];
