import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, MessageSquare, Mic, MicOff, Monitor, PhoneOff, Video, VideoOff } from 'lucide-react';
import { useApp } from '../AppContext';
import { Avatar, Sheet } from '../components/ui';
import SupportChatSheet from '../components/SupportChatSheet';
import { usePatientData } from '../lib/usePatientData';
import { bpStatus, pulseStatus, spo2Status } from '../lib/health';
import { dayMonth, hhmm, parseDateKey, shortDay } from '../lib/format';
import { apiService } from '../services/api';

/**
 * Phòng khám từ xa khớp UI Design:
 * - PiP camera người bệnh (preview thật qua getUserMedia nếu thiết bị hỗ trợ, fallback Avatar)
 * - Panel "ĐANG CHIA SẺ MÀN HÌNH": kết quả XN mới nhất (hoặc chỉ số khám gần nhất)
 * - HA gửi trước buổi khám & Ảnh triệu chứng từ lịch hẹn thực tế
 */
export default function VideoVisit() {
  const { patient, back, toast } = useApp();
  const { visits, appointments, upcoming, careTeam } = usePatientData(patient);
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [sharing, setSharing] = useState(true);
  const [labItems, setLabItems] = useState([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [previewImgs, setPreviewImgs] = useState(false);
  const videoRef = useRef(null);

  const remote = upcoming && /\[Từ xa\]/.test(upcoming.notes || '') ? upcoming : null;
  const latestVisit = visits.find((v) => v.bloodPressure || v.pulse || v.spo2) || visits[0];
  const latestBpVisit = visits.find((v) => v.bloodPressure);
  const doctorName = remote?.doctor?.fullName || careTeam.doctor?.fullName || 'Bác sĩ gia đình';
  const doctorAvatar = remote?.doctor?.avatarUrl || careTeam.doctor?.avatarUrl || '/illustrations/video-doctor.png';
  const status = remote ? `Lịch ${shortDay(parseDateKey(remote.appointmentDate))} · ${hhmm(remote.startTime)}` : 'Phòng tư vấn từ xa';
  const symptomImages = (upcoming?.symptomImages?.length ? upcoming.symptomImages : appointments?.find((a) => a.symptomImages?.length)?.symptomImages) || [];

  useEffect(() => {
    if (!latestVisit?.id) return;
    let cancelled = false;
    apiService
      .getVisitOrder(latestVisit.id)
      .then((o) => {
        if (cancelled) return;
        const doneLabs = (o?.items || []).filter((i) => i.status !== 'CANCELLED' && i.resultNotes);
        setLabItems(doneLabs.slice(0, 3));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [latestVisit?.id]);

  // Camera preview PiP (chế độ thiết bị thật, tự dọn khi tắt/rời phòng)
  useEffect(() => {
    let stream;
    let active = true;
    if (!cam || !navigator.mediaDevices?.getUserMedia) return undefined;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user' }, audio: false })
      .then((s) => {
        if (!active) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        if (videoRef.current) videoRef.current.srcObject = s;
      })
      .catch(() => {});
    return () => {
      active = false;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [cam]);

  const cells = labItems.length
    ? labItems.map((i) => ({
        label: i.service?.name || i.serviceName || 'Xét nghiệm',
        value: String(i.resultNotes).slice(0, 18),
        high: /cao|tăng|dương tính|vượt/i.test(String(i.resultNotes)),
      }))
    : latestVisit
      ? [
          { label: 'Huyết áp', value: latestVisit.bloodPressure || '--', high: bpStatus(latestVisit.bloodPressure, patient.dob) === 'high' },
          { label: 'Nhịp tim', value: latestVisit.pulse || '--', high: pulseStatus(latestVisit.pulse, patient.dob) === 'high' },
          { label: 'SpO2', value: latestVisit.spo2 ? `${latestVisit.spo2}%` : '--', high: spo2Status(latestVisit.spo2) === 'high' },
        ]
      : [];

  return (
    <div className="video">
      <div className="video__stage">
        <img src={doctorAvatar} alt="" draggable={false} referrerPolicy="no-referrer" />
        <div className="video__top">
          <button type="button" className="icon-btn" onClick={back} aria-label="Rời phòng">
            <ChevronLeft size={21} />
          </button>
          <div style={{ minWidth: 0 }}>
            <b>{doctorName}</b>
            <small>{status}</small>
          </div>
          <span className={`video__status${remote ? '' : ' is-waiting'}`}>{remote ? 'Đang khám' : 'Phòng chờ'}</span>
        </div>

        <div className="video__pip" aria-label="Camera của bạn">
          {cam ? (
            <video ref={videoRef} autoPlay playsInline muted poster={patient.avatarUrl || undefined} />
          ) : (
            <Avatar patient={patient} size={56} />
          )}
        </div>
      </div>

      <div className="video__sheet">
        <div className="sheet__grip" />
        {sharing && (
          <section className="card" style={{ padding: 14 }}>
            <div className="card__head" style={{ marginBottom: 4 }}>
              <span className="eyebrow" style={{ color: 'var(--teal)' }}>
                Đang chia sẻ màn hình
              </span>
              {latestVisit && <span className="hint">{dayMonth(new Date(latestVisit.createdAt))}</span>}
            </div>
            <b style={{ display: 'block', marginBottom: 8 }}>{labItems.length ? 'Kết quả cận lâm sàng gần nhất' : 'Chỉ số lần khám gần nhất'}</b>
            {cells.length ? (
              <div className="lab-grid">
                {cells.map((c) => (
                  <div key={c.label} className={`lab-cell${c.high ? ' is-high' : ''}`}>
                    <small>{c.label}</small>
                    <b>{c.value}</b>
                  </div>
                ))}
              </div>
            ) : (
              <p className="hint" style={{ margin: 0 }}>Chưa có chỉ số. Bác sĩ sẽ hỏi trực tiếp trong buổi tư vấn.</p>
            )}
          </section>
        )}

        <div className="video__meta-duo">
          <div className="card" style={{ padding: 12 }}>
            <small className="hint">HA gửi trước buổi khám</small>
            <b style={{ fontSize: 18, color: bpStatus(latestBpVisit?.bloodPressure, patient.dob) === 'high' ? 'var(--red)' : 'var(--text)' }}>
              {latestBpVisit?.bloodPressure || '--/--'}
            </b>
          </div>
          <button
            type="button"
            className="card"
            style={{ padding: 12, textAlign: 'left' }}
            onClick={() => (symptomImages.length ? setPreviewImgs(true) : toast('Chưa có ảnh triệu chứng gửi trước buổi khám.'))}
          >
            <small className="hint">Ảnh triệu chứng</small>
            <b style={{ fontSize: 18 }}>{symptomImages.length ? `${symptomImages.length} ảnh` : '0 ảnh'}</b>
          </button>
        </div>

        <p className="hint" style={{ textAlign: 'center', margin: 0 }}>
          Kết nối video WebRTC sẽ tự động kích hoạt khi phòng khám trực tuyến mở phiên. Điều phối viên luôn sẵn sàng hỗ trợ qua tin nhắn.
        </p>

        <div className="video__controls">
          <button type="button" className={`round-btn${mic ? '' : ' is-on'}`} onClick={() => setMic((m) => !m)} aria-label={mic ? 'Tắt mic' : 'Bật mic'}>
            {mic ? <Mic size={21} /> : <MicOff size={21} />}
          </button>
          <button type="button" className={`round-btn${cam ? '' : ' is-on'}`} onClick={() => setCam((c) => !c)} aria-label={cam ? 'Tắt camera' : 'Bật camera'}>
            {cam ? <Video size={21} /> : <VideoOff size={21} />}
          </button>
          <button type="button" className={`round-btn${sharing ? ' is-on' : ''}`} onClick={() => setSharing((s) => !s)} aria-label="Chia sẻ màn hình">
            <Monitor size={21} />
          </button>
          <button type="button" className="round-btn" onClick={() => setChatOpen(true)} aria-label="Nhắn tin">
            <MessageSquare size={21} />
          </button>
          <button type="button" className="round-btn round-btn--end" onClick={back} aria-label="Rời phòng">
            <PhoneOff size={21} />
          </button>
        </div>
      </div>

      {chatOpen && (
        <SupportChatSheet
          patient={patient}
          hotline={careTeam.branch?.hotline}
          title="Nhắn tin trong buổi khám"
          onClose={() => setChatOpen(false)}
        />
      )}

      {previewImgs && (
        <Sheet title={`Ảnh triệu chứng (${symptomImages.length})`} onClose={() => setPreviewImgs(false)}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
            {symptomImages.map((u, idx) => (
              <img key={u} src={u} alt={`Ảnh triệu chứng ${idx + 1}`} style={{ width: '100%', borderRadius: 12, objectFit: 'cover' }} />
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}
