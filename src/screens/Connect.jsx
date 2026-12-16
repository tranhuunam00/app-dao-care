import React from 'react';
import { ArrowRight, FileText, Link2, QrCode, Upload } from 'lucide-react';
import { useApp } from '../AppContext';
import { MemberSwitch, Tag, TopBar } from '../components/ui';

const LOOP = [
  { title: 'Bác sĩ gia đình gửi phiếu', sub: 'Kèm tóm tắt bệnh sử, xét nghiệm đã làm' },
  { title: 'Khám chuyên khoa', sub: 'Bác sĩ tuyến trên quét mã QR, xác thực OTP' },
  { title: 'Hồi chuyển kết quả', sub: 'Kết quả quay về D-CARE' },
  { title: 'BSGĐ cập nhật phác đồ', sub: 'Theo dõi tiếp tại nhà và phòng khám' },
];

/**
 * Kết nối chuyên sâu — phiếu chuyển tuyến điện tử và vòng chuyển tuyến khép kín.
 * Backend chưa có phiếu chuyển tuyến cho bệnh nhân: hiện trạng thái trống và quy trình.
 */
export default function Connect() {
  const { go, toast } = useApp();
  const referrals = [];
  const open = referrals.length;

  return (
    <div className="screen">
      <TopBar title="Kết nối chuyên sâu" sub={<MemberSwitch suffix={`${open} phiếu đang mở`} />} />

      <section className="referral">
        <div className="referral__head">
          <span>Phiếu chuyển tuyến điện tử</span>
          <span>{open ? '' : 'Chưa có phiếu'}</span>
        </div>
        <div className="referral__body">
          <div className="referral__qr is-empty">
            <QrCode size={64} strokeWidth={1.2} />
          </div>
          <div>
            <div className="referral__title">Chưa có phiếu đang mở</div>
            <div className="referral__to">→ Bệnh viện đối tác</div>
            <div style={{ marginTop: 6 }}>
              <Tag tone="mint">Hiệu lực 72 giờ · OTP</Tag>
            </div>
          </div>
        </div>
        <p className="referral__note">Khi cần khám chuyên sâu, bác sĩ gia đình tạo phiếu kèm tóm tắt bệnh sử và xét nghiệm – bác sĩ tuyến trên không cần chỉ định lại.</p>
      </section>

      <section className="card">
        <h2 className="card__title" style={{ marginBottom: 12 }}>
          Vòng chuyển tuyến khép kín
        </h2>
        <div className="loop-steps">
          {LOOP.map((s) => (
            <div key={s.title} className="loop-step is-todo">
              <span className="loop-dot" />
              <div>
                <b>{s.title}</b>
                <small>{s.sub}</small>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="action-duo">
        <button type="button" className="action-tile action-tile--primary" disabled={!open} onClick={() => toast('Chưa có phiếu để tải kết quả hồi chuyển.')}>
          <Upload size={20} /> Tải kết quả hồi chuyển
        </button>
        <button type="button" className="action-tile" disabled={!open}>
          <Link2 size={20} /> Chia sẻ phiếu
        </button>
      </div>

      <button type="button" className="mint-row" onClick={() => go('booking', { need: 'Bệnh mạn tính', note: 'Theo dõi sau ra viện' })}>
        <FileText size={22} />
        <span style={{ flex: 1 }}>
          <b>Theo dõi sau ra viện</b>
          <small>Đặt lịch để bác sĩ gia đình lập lộ trình theo dõi</small>
        </span>
        <ArrowRight size={20} color="var(--teal)" />
      </button>
    </div>
  );
}
