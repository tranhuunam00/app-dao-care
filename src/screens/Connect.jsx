import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { ArrowRight, CheckCircle2, FileText, Link2, QrCode, Upload } from 'lucide-react';
import { useApp } from '../AppContext';
import { MemberSwitch, Sheet, Tag, TopBar } from '../components/ui';
import { useReferrals } from '../lib/care';
import { currentHousehold } from '../lib/household';
import { usePatientData } from '../lib/usePatientData';
import { dayMonth, fullDate } from '../lib/format';
import { apiService } from '../services/api';

const LOOP = [
  { title: 'Bác sĩ gia đình gửi phiếu', sub: 'Kèm tóm tắt bệnh sử, xét nghiệm đã làm' },
  { title: 'Khám chuyên khoa', sub: 'Bác sĩ tuyến trên quét mã QR, xác thực OTP' },
  { title: 'Hồi chuyển kết quả', sub: 'Kết quả quay về D-CARE' },
  { title: 'BSGĐ cập nhật phác đồ', sub: 'Theo dõi tiếp tại nhà và phòng khám' },
];
/** Bước đã xong theo trạng thái phiếu. */
const DONE_STEPS = { SENT: 1, VIEWED: 2, COUNTER_REFERRED: 3, REVIEWED: 4, CANCELLED: 0 };
const OPEN_STATUSES = ['SENT', 'VIEWED', 'COUNTER_REFERRED'];
const STATUS_TAG = {
  SENT: { tone: 'mint', label: 'Hiệu lực 72 giờ · OTP' },
  VIEWED: { tone: 'mint', label: 'Bác sĩ chuyên khoa đã mở' },
  COUNTER_REFERRED: { tone: 'amber', label: 'Đã hồi chuyển · chờ BSGĐ' },
  REVIEWED: { tone: 'green', label: 'Đã khép vòng' },
};
/** Địa chỉ cổng đối tác (trang web D-CARE). */
const PORTAL_BASE = import.meta.env.VITE_WEB_URL || 'https://dcare.home-care.vn';
const MAX_FILE_MB = 10;
const pad = (n) => String(n).padStart(2, '0');

function useCountdown(until) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [until]);
  if (!until) return null;
  const s = Math.max(0, Math.floor((new Date(until).getTime() - now) / 1000));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** Kết nối chuyên sâu — phiếu chuyển tuyến điện tử và vòng chuyển tuyến khép kín. */
export default function Connect() {
  const { go, toast, patient } = useApp();
  const { items, loading, reload } = useReferrals(patient);
  const { visits, careTeam } = usePatientData(patient);
  const memberRecord = currentHousehold()?.members?.find((m) => m.patientId === patient.id);
  const dischargedAt = memberRecord?.dischargedAt || null;
  const adviceVisit = visits.find((v) => v.advice || v.diagnosis);
  const [uploading, setUploading] = useState(false);
  const [qrUrl, setQrUrl] = useState('');
  const [dischargeOpen, setDischargeOpen] = useState(false);
  const fileRef = useRef(null);
  const openList = items.filter((r) => OPEN_STATUSES.includes(r.status));
  const current = openList[0] || items[0] || null;
  const countdown = useCountdown(current?.otpCode ? current.accessExpiresAt : null);
  const done = current ? DONE_STEPS[current.status] ?? 0 : 0;
  const link = current?.accessToken ? `${PORTAL_BASE}/partner/referral/${current.accessToken}` : null;
  const canUpload = current && ['SENT', 'VIEWED'].includes(current.status);

  useEffect(() => {
    if (!link) return setQrUrl('');
    let cancelled = false;
    QRCode.toDataURL(link, { width: 200, margin: 1, color: { dark: '#0c3060', light: '#ffffff' } })
      .then((u) => !cancelled && setQrUrl(u))
      .catch(() => !cancelled && setQrUrl(''));
    return () => {
      cancelled = true;
    };
  }, [link]);

  const share = async () => {
    if (!link) return;
    const text = `Phiếu chuyển tuyến ${current.code} · mã OTP ${current.otpCode}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Phiếu chuyển tuyến D-CARE', text, url: link });
      else {
        await navigator.clipboard.writeText(`${text}\n${link}`);
        toast('Đã sao chép liên kết phiếu');
      }
    } catch {
      /* người dùng huỷ chia sẻ */
    }
  };

  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !current) return;
    if (file.size > MAX_FILE_MB * 1024 * 1024) return toast(`Tệp tối đa ${MAX_FILE_MB} MB`);
    setUploading(true);
    try {
      await apiService.uploadReferralResult(current.id, file);
      toast('Đã gửi kết quả về bác sĩ gia đình');
      reload();
    } catch (err) {
      toast(err.message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="screen">
      <TopBar title="Kết nối chuyên sâu" sub={<MemberSwitch suffix={`${openList.length} phiếu đang mở`} />} />

      <section className="referral">
        <div className="referral__head">
          <span>Phiếu chuyển tuyến điện tử</span>
          <span>{current?.code || '—'}</span>
        </div>
        <div className="referral__body">
          <div className={`referral__qr${current?.otpCode || qrUrl ? '' : ' is-empty'}`}>
            {qrUrl ? (
              <img src={qrUrl} alt={`QR phiếu ${current?.code || ''}`} style={{ width: 92, height: 92, display: 'block' }} />
            ) : current?.otpCode ? (
              <div style={{ textAlign: 'center' }}>
                <small style={{ display: 'block', fontSize: 11, color: 'var(--text-2)' }}>Mã OTP</small>
                <b style={{ fontSize: 22, letterSpacing: 3, color: 'var(--navy)' }}>{current.otpCode}</b>
              </div>
            ) : (
              <QrCode size={64} strokeWidth={1.2} />
            )}
          </div>
          <div>
            <div className="referral__title">{current ? current.specialty : loading ? 'Đang tải...' : 'Chưa có phiếu'}</div>
            <div className="referral__to">→ {current?.partnerName || 'Bệnh viện đối tác'}</div>
            <div style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <Tag tone={STATUS_TAG[current?.status]?.tone || 'mint'}>{STATUS_TAG[current?.status]?.label || 'Hiệu lực 72 giờ · OTP'}</Tag>
              {current?.otpCode && <Tag tone="amber">OTP {current.otpCode}</Tag>}
              {countdown && <Tag tone="amber">Còn {countdown}</Tag>}
            </div>
          </div>
        </div>
        <p className="referral__note">
          {current
            ? current.otpCode
              ? `Đưa mã OTP cho bác sĩ chuyên khoa khi đến khám (gửi ngày ${dayMonth(new Date(current.createdAt))}). Bác sĩ tuyến trên xem tóm tắt bệnh sử, không cần chỉ định lại xét nghiệm.`
              : current.status === 'REVIEWED'
                ? `Bác sĩ gia đình đã rà soát kết quả hồi chuyển ${current.reviewedAt ? `ngày ${dayMonth(new Date(current.reviewedAt))}` : ''}.`
                : 'Liên kết đã hết hạn. Bác sĩ gia đình có thể gia hạn khi bạn cần.'
            : 'Khi cần khám chuyên sâu, bác sĩ gia đình tạo phiếu kèm tóm tắt bệnh sử và xét nghiệm – bác sĩ tuyến trên không cần chỉ định lại.'}
        </p>
      </section>

      {current?.counterDiagnosis && (
        <section className="card">
          <h2 className="card__title" style={{ marginBottom: 8 }}>
            Kết quả hồi chuyển
          </h2>
          <p style={{ margin: 0 }}>
            <b>{current.counterDiagnosis}</b>
          </p>
          {current.counterTreatment && <p className="hint">Điều trị: {current.counterTreatment}</p>}
          {current.counterRecommendation && <p className="hint">Theo dõi: {current.counterRecommendation}</p>}
        </section>
      )}

      <section className="card">
        <h2 className="card__title" style={{ marginBottom: 12 }}>
          Vòng chuyển tuyến khép kín
        </h2>
        <div className="loop-steps">
          {LOOP.map((s, i) => (
            <div key={s.title} className={`loop-step ${i < done ? 'is-done' : i === done ? 'is-current' : 'is-todo'}`}>
              <span className="loop-dot" />
              <div>
                <b>{s.title}</b>
                <small>{s.sub}</small>
              </div>
            </div>
          ))}
        </div>
      </section>

      <input ref={fileRef} type="file" accept="application/pdf,image/*" hidden onChange={upload} />
      <div className="action-duo">
        <button type="button" className="action-tile action-tile--primary" disabled={!canUpload || uploading} onClick={() => fileRef.current?.click()}>
          <Upload size={20} /> {uploading ? 'Đang tải lên...' : 'Tải kết quả hồi chuyển'}
        </button>
        <button type="button" className="action-tile" disabled={!link || !current?.otpCode} onClick={share}>
          <Link2 size={20} /> Chia sẻ phiếu
        </button>
      </div>

      {items.length > 1 && (
        <section className="card">
          <h2 className="card__title" style={{ marginBottom: 8 }}>
            Phiếu trước đây
          </h2>
          {items
            .filter((r) => r.id !== current?.id)
            .map((r) => (
              <div key={r.id} className="timeline-row" style={{ cursor: 'default' }}>
                <span className="timeline-row__icon is-plain">
                  <FileText size={18} />
                </span>
                <span style={{ minWidth: 0 }}>
                  <b>
                    {r.code} · {r.specialty}
                  </b>
                  <small>
                    {dayMonth(new Date(r.createdAt))} · {STATUS_TAG[r.status]?.label || r.status}
                  </small>
                </span>
              </div>
            ))}
        </section>
      )}

      <button type="button" className="mint-row" onClick={() => setDischargeOpen(true)}>
        <FileText size={22} />
        <span style={{ flex: 1 }}>
          <b>Theo dõi sau ra viện</b>
          <small>
            {dischargedAt
              ? `Ra viện ${fullDate(dischargedAt)} · theo dõi cùng ${careTeam.doctor?.fullName || 'bác sĩ gia đình'}`
              : current?.counterRecommendation
                ? 'Đã có khuyến nghị theo dõi từ bác sĩ chuyên khoa'
                : 'Xem hướng dẫn & kế hoạch từ bác sĩ gia đình'}
          </small>
        </span>
        <ArrowRight size={20} color="var(--teal)" />
      </button>

      {dischargeOpen && (
        <Sheet title="Theo dõi sau ra viện" onClose={() => setDischargeOpen(false)}>
          {(dischargedAt || current?.counterRecommendation || current?.reviewedNote || adviceVisit?.advice) ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
              {dischargedAt && (
                <div className="card" style={{ padding: 12 }}>
                  <small className="hint" style={{ display: 'block' }}>Ngày ra viện ghi nhận</small>
                  <b>{fullDate(dischargedAt)}</b>
                  <p className="hint" style={{ margin: '4px 0 0' }}>
                    Nhóm chăm sóc ({[careTeam.doctor?.fullName, careTeam.nurse?.fullName].filter(Boolean).join(' · ') || 'D-CARE'}) đang theo dõi 30 ngày sau ra viện.
                  </p>
                </div>
              )}
              {current?.counterRecommendation && (
                <div className="card" style={{ padding: 12 }}>
                  <small className="hint" style={{ display: 'block' }}>Khuyến nghị sau khám chuyên khoa ({current.partnerName})</small>
                  <p style={{ margin: '4px 0 0' }}>{current.counterRecommendation}</p>
                </div>
              )}
              {current?.reviewedNote && (
                <div className="card" style={{ padding: 12 }}>
                  <small className="hint" style={{ display: 'block' }}>Bác sĩ gia đình rà soát hồi chuyển</small>
                  <p style={{ margin: '4px 0 0' }}>{current.reviewedNote}</p>
                </div>
              )}
              {adviceVisit?.advice && (
                <div className="card" style={{ padding: 12 }}>
                  <small className="hint" style={{ display: 'block' }}>Lời dặn từ lượt khám {fullDate(adviceVisit.createdAt)}</small>
                  <p style={{ margin: '4px 0 0' }}>{adviceVisit.advice}</p>
                </div>
              )}
            </div>
          ) : (
            <p className="hint" style={{ marginTop: 0 }}>
              Chưa có lộ trình theo dõi sau ra viện cho <b>{patient.fullName}</b>. Tải lên giấy ra viện sau khi đi khám chuyên khoa hoặc đặt lịch để bác sĩ gia đình lập kế hoạch theo dõi phù hợp.
            </p>
          )}
          <button
            type="button"
            className="btn btn--primary btn--block"
            onClick={() => {
              setDischargeOpen(false);
              go('booking', { need: 'Bệnh mạn tính', note: 'Theo dõi sau ra viện' });
            }}
          >
            <CheckCircle2 size={17} /> Đặt lịch bác sĩ lập kế hoạch theo dõi
          </button>
        </Sheet>
      )}
    </div>
  );
}
