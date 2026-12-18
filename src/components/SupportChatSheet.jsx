import React, { useState } from 'react';
import { Phone, Send } from 'lucide-react';
import { useApp } from '../AppContext';
import { Sheet } from './ui';
import { isPlaceholderPhone } from '../lib/format';
import { apiService } from '../services/api';

/** Khung gửi tin nhắn / yêu cầu hỗ trợ nhanh cho điều dưỡng điều phối (lưu ticket D-CARE). */
export default function SupportChatSheet({ patient, hotline, defaultTopic = 'OTHER', title = 'Nhắn điều phối viên', onClose }) {
  const { toast } = useApp();
  const initialPhone = patient?.phone && !isPlaceholderPhone(patient.phone) ? patient.phone : '';
  const [phone, setPhone] = useState(initialPhone);
  const [content, setContent] = useState('');
  const [sending, setSending] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState('');

  const send = async (e) => {
    e.preventDefault();
    const digits = phone.replace(/\D/g, '');
    if (!/^0\d{9}$/.test(digits)) return setError('Vui lòng nhập số điện thoại 10 số để điều dưỡng liên hệ lại.');
    if (!content.trim()) return setError('Vui lòng nhập nội dung cần trao đổi.');
    setSending(true);
    setError('');
    try {
      const res = await apiService.createSupportRequest({
        fullName: patient?.fullName || 'Thành viên D-CARE',
        phone: digits,
        topic: defaultTopic,
        content: content.trim(),
      });
      setReceipt(res);
      toast?.('Đã gửi tin nhắn tới điều phối viên.');
    } catch (err) {
      setError(err.message || 'Không gửi được tin nhắn.');
    } finally {
      setSending(false);
    }
  };

  return (
    <Sheet title={title} onClose={onClose}>
      {receipt ? (
        <div className="ticket">
          <div className="ticket__code">{receipt.code}</div>
          <p className="hint">Điều dưỡng điều phối đã nhận tin nhắn và sẽ phản hồi qua số {phone} trong vài phút (giờ làm việc).</p>
          <button type="button" className="btn btn--primary btn--block" onClick={onClose}>
            Đóng
          </button>
        </div>
      ) : (
        <form className="auth-card" onSubmit={send} noValidate>
          <p className="hint">
            Tin nhắn gửi trực tiếp tới điều dưỡng điều phối phụ trách hồ sơ <b>{patient?.fullName}</b>.
          </p>
          <label className="field">
            <span className="field__label">Số điện thoại nhận phản hồi *</span>
            <input className="input" type="tel" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="09xxxxxxxx" />
          </label>
          <label className="field">
            <span className="field__label">Nội dung trao đổi *</span>
            <textarea
              className="textarea"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Ví dụ: Huyết áp sáng nay 155/95, nhờ điều dưỡng kiểm tra giúp..."
            />
          </label>
          {error && <div className="alert alert--error">{error}</div>}
          <button type="submit" className="btn btn--primary btn--block" disabled={sending}>
            <Send size={16} /> {sending ? 'Đang gửi...' : 'Gửi tới điều phối viên'}
          </button>
          {hotline && (
            <a className="btn btn--outline btn--block" href={`tel:${String(hotline).replace(/\s/g, '')}`}>
              <Phone size={16} /> Gọi trực tiếp {hotline}
            </a>
          )}
        </form>
      )}
    </Sheet>
  );
}
