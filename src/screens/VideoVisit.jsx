import React, { useState } from 'react';
import { ChevronLeft, MessageSquare, Mic, MicOff, Monitor, PhoneOff, Video, VideoOff } from 'lucide-react';
import { useApp } from '../AppContext';
import { usePatientData } from '../lib/usePatientData';
import { bpStatus, pulseStatus, spo2Status } from '../lib/health';
import { dayMonth, hhmm, parseDateKey, shortDay } from '../lib/format';

/**
 * Phòng khám từ xa. Hạ tầng gọi video chưa được kết nối: màn hiển thị phòng chờ,
 * dữ liệu sẽ chia sẻ với bác sĩ và các nút điều khiển cuộc gọi.
 */
export default function VideoVisit() {
  const { patient, back, toast } = useApp();
  const { visits, upcoming, careTeam } = usePatientData(patient);
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const remote = upcoming && /\[Từ xa\]/.test(upcoming.notes || '') ? upcoming : null;
  const latest = visits.find((v) => v.bloodPressure || v.pulse || v.spo2);
  const doctorName = remote?.doctor?.fullName || careTeam.doctor?.fullName || 'Bác sĩ gia đình';
  const status = remote ? `Lịch ${shortDay(parseDateKey(remote.appointmentDate))} · ${hhmm(remote.startTime)}` : 'Chưa có lịch khám từ xa';

  const cells = latest
    ? [
        { label: 'Huyết áp', value: latest.bloodPressure || '--', high: bpStatus(latest.bloodPressure, patient.dob) === 'high' },
        { label: 'Nhịp tim', value: latest.pulse || '--', high: pulseStatus(latest.pulse, patient.dob) === 'high' },
        { label: 'SpO2', value: latest.spo2 ? `${latest.spo2}%` : '--', high: spo2Status(latest.spo2) === 'high' },
      ]
    : [];

  return (
    <div className="video">
      <div className="video__stage">
        <img src="/illustrations/video-doctor.png" alt="" draggable={false} />
        <div className="video__top">
          <button type="button" className="icon-btn" onClick={back} aria-label="Rời phòng">
            <ChevronLeft size={21} />
          </button>
          <div style={{ minWidth: 0 }}>
            <b>{doctorName}</b>
            <small>{status}</small>
          </div>
          <span className="video__status is-waiting">Phòng chờ</span>
        </div>
      </div>

      <div className="video__sheet">
        <div className="sheet__grip" />
        <section className="card" style={{ padding: 14 }}>
          <div className="card__head" style={{ marginBottom: 6 }}>
            <span className="eyebrow" style={{ color: 'var(--teal)' }}>
              Chia sẻ với bác sĩ
            </span>
            {latest && <span className="hint">{dayMonth(new Date(latest.createdAt))}</span>}
          </div>
          <b style={{ display: 'block', marginBottom: 8 }}>Chỉ số lần khám gần nhất</b>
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
            <p className="hint">Chưa có chỉ số. Bác sĩ sẽ hỏi trực tiếp khi vào phòng.</p>
          )}
        </section>
        <p className="hint" style={{ textAlign: 'center' }}>
          Kết nối video đang được triển khai. Khi đến giờ hẹn, điều phối viên sẽ gọi cho bạn.
        </p>
        <div className="video__controls">
          <button type="button" className={`round-btn${mic ? '' : ' is-on'}`} onClick={() => setMic((m) => !m)} aria-label={mic ? 'Tắt mic' : 'Bật mic'}>
            {mic ? <Mic size={21} /> : <MicOff size={21} />}
          </button>
          <button type="button" className={`round-btn${cam ? '' : ' is-on'}`} onClick={() => setCam((c) => !c)} aria-label={cam ? 'Tắt camera' : 'Bật camera'}>
            {cam ? <Video size={21} /> : <VideoOff size={21} />}
          </button>
          <button type="button" className="round-btn is-on" onClick={() => toast('Chia sẻ màn hình khả dụng khi bác sĩ vào phòng.')} aria-label="Chia sẻ màn hình">
            <Monitor size={21} />
          </button>
          <a className="round-btn" href={careTeam.branch?.hotline ? `sms:${careTeam.branch.hotline}` : undefined} aria-label="Nhắn tin">
            <MessageSquare size={21} />
          </a>
          <button type="button" className="round-btn round-btn--end" onClick={back} aria-label="Rời phòng">
            <PhoneOff size={21} />
          </button>
        </div>
      </div>
    </div>
  );
}
