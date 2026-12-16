import React, { useState } from 'react';
import { MapPin, QrCode } from 'lucide-react';
import { apiService } from '../services/api';
import { Sheet, Tag } from './ui';
import { hhmm, parseDateKey, shortDay } from '../lib/format';

const CANCEL_REASONS = ['Bận việc đột xuất', 'Đã đỡ, không cần khám', 'Muốn đổi ngày khác', 'Lý do khác'];
// Khớp PATIENT_CANCEL_CUTOFF_MINUTES ở backend
const CANCEL_CUTOFF_MINUTES = 60;

const STATUS = {
  BOOKED: { label: 'Chờ xác nhận', tone: 'amber' },
  CONFIRMED: { label: 'Đã xác nhận', tone: 'green' },
  CHECKED_IN: { label: 'Đã check-in', tone: 'green' },
};

/** Vé điện tử + hủy lịch (trước giờ hẹn tối thiểu 60 phút). */
export default function AppointmentSheet({ appointment, onClose, onChanged }) {
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const a = appointment;
  const date = parseDateKey(a.appointmentDate);
  const minutesLeft = (new Date(`${a.appointmentDate}T${hhmm(a.startTime)}:00`) - Date.now()) / 60000;
  const canCancel = a.status !== 'CHECKED_IN' && minutesLeft >= CANCEL_CUTOFF_MINUTES;
  const status = STATUS[a.status] || { label: a.status, tone: '' };

  const cancel = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await apiService.cancelAppointment(a.id, reason);
      onChanged?.();
      onClose();
    } catch (err) {
      setFeedback(err?.message || 'Không thể hủy lịch hẹn. Vui lòng gọi chi nhánh.');
      if (err?.status === 409) setConfirmCancel(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet title="Lịch hẹn của bạn" onClose={onClose}>
      <div className="ticket">
        <Tag tone={status.tone}>{status.label}</Tag>
        <QrCode className="ticket__qr" strokeWidth={1.2} />
        <div className="ticket__code">{a.appointmentCode}</div>
        <p className="hint">Đưa mã này cho lễ tân khi đến chi nhánh để tiếp đón nhanh.</p>
      </div>
      <div className="card summary-list">
        <div className="summary-row">
          <span>Thời gian</span>
          <b>
            {shortDay(date)} · {hhmm(a.startTime)}
          </b>
        </div>
        <div className="summary-row">
          <span>Chi nhánh</span>
          <b>{a.branch?.name || '—'}</b>
        </div>
        {a.branch?.addressDetail && (
          <div className="summary-row">
            <span>Địa chỉ</span>
            <b>
              {a.branch.googleMapUrl ? (
                <a href={a.branch.googleMapUrl} target="_blank" rel="noopener noreferrer" className="link">
                  <MapPin size={13} style={{ verticalAlign: -2 }} /> {[a.branch.addressDetail, a.branch.district, a.branch.province].filter(Boolean).join(', ')}
                </a>
              ) : (
                [a.branch.addressDetail, a.branch.district, a.branch.province].filter(Boolean).join(', ')
              )}
            </b>
          </div>
        )}
        <div className="summary-row">
          <span>Bác sĩ</span>
          <b>{a.doctor?.fullName || 'Lễ tân xếp khi bạn đến'}</b>
        </div>
        {a.service?.name && (
          <div className="summary-row">
            <span>Dịch vụ</span>
            <b>{a.service.name}</b>
          </div>
        )}
        {a.notes && (
          <div className="summary-row">
            <span>Ghi chú</span>
            <b>{a.notes}</b>
          </div>
        )}
      </div>

      {feedback && <div className="alert alert--error">{feedback}</div>}

      {confirmCancel ? (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <b>Lý do hủy (không bắt buộc)</b>
          <div className="pill-chips">
            {CANCEL_REASONS.map((r) => (
              <button key={r} type="button" className={`pill-chip${reason === r ? ' is-selected' : ''}`} onClick={() => setReason(reason === r ? '' : r)}>
                {r}
              </button>
            ))}
          </div>
          <div className="action-duo">
            <button type="button" className="btn btn--outline" onClick={() => setConfirmCancel(false)} disabled={busy}>
              Giữ lịch
            </button>
            <button type="button" className="btn btn--danger" onClick={cancel} disabled={busy}>
              {busy ? 'Đang hủy...' : 'Xác nhận hủy'}
            </button>
          </div>
        </div>
      ) : canCancel ? (
        <button type="button" className="btn btn--outline btn--block" onClick={() => setConfirmCancel(true)}>
          Hủy lịch hẹn
        </button>
      ) : (
        a.status !== 'CHECKED_IN' && (
          <p className="hint">
            Giờ hẹn còn dưới {CANCEL_CUTOFF_MINUTES} phút nên không hủy được trên app. Gọi {a.branch?.hotline || 'chi nhánh'} nếu cần đổi lịch.
          </p>
        )
      )}
    </Sheet>
  );
}
