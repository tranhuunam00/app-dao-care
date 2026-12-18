import React from 'react';
import { Phone, PhoneOff, Video } from 'lucide-react';

/**
 * Màn hình "Bác sĩ đang gọi" toàn màn hình (giống cuộc gọi đến của điện thoại).
 * Hiện khi bác sĩ mở phòng khám từ xa cho người bệnh mà người bệnh chưa ở trong phòng.
 */
export default function IncomingCall({ call, onAccept, onDecline }) {
  if (!call) return null;
  return (
    <div className="incoming" role="alertdialog" aria-modal="true" aria-label="Cuộc gọi khám từ xa đến">
      <div className="incoming__body">
        <span className="incoming__eyebrow">
          <Video size={15} /> Cuộc gọi khám từ xa
        </span>
        <div className="incoming__avatar" aria-hidden="true">
          <span>{(call.doctorName || 'B').trim().charAt(0).toUpperCase()}</span>
        </div>
        <b className="incoming__name">{call.doctorName || 'Bác sĩ'}</b>
        <small className="incoming__sub">
          đang gọi video{call.patientName ? ` cho ${call.patientName}` : ''}
        </small>
      </div>
      <div className="incoming__actions">
        <button type="button" className="incoming__btn incoming__btn--decline" onClick={onDecline} aria-label="Từ chối">
          <PhoneOff size={26} />
          <span>Từ chối</span>
        </button>
        <button type="button" className="incoming__btn incoming__btn--accept" onClick={onAccept} aria-label="Nghe máy">
          <Phone size={26} />
          <span>Nghe máy</span>
        </button>
      </div>
    </div>
  );
}
