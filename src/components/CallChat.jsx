import React, { useEffect, useRef, useState } from 'react';
import { FileText, Paperclip, Send, X } from 'lucide-react';
import { useApp } from '../AppContext';
import { Sheet } from './ui';
import { apiService } from '../services/api';
import { connectRealtimeSocket } from '../lib/realtime';
import { formatCallTimer, hhmm } from '../lib/format';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const IMAGE_RE = /\.(png|jpe?g|gif|webp|bmp|heic)(\?|$)/i;

const fileLabel = (m, url) => {
  const fromContent = /^📎\s*(.+)$/.exec(String(m?.content || '').split('\n')[0]);
  if (fromContent) return fromContent[1];
  return decodeURIComponent(String(url || '').split('/').pop() || 'Tệp đính kèm');
};

/** Nội dung tin nhắn: chữ + ảnh xem trước / liên kết mở tệp */
export function ChatMessageContent({ m }) {
  const atts = Array.isArray(m.attachments) ? m.attachments : [];
  const isFileOnly = atts.length > 0 && /^📎/.test(String(m.content || ''));
  return (
    <>
      {!isFileOnly && <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{m.content}</div>}
      {atts.map((url) =>
        IMAGE_RE.test(url) ? (
          <a key={url} href={url} target="_blank" rel="noreferrer" className="chat-att chat-att--img">
            <img src={url} alt={fileLabel(m, url)} />
          </a>
        ) : (
          <a key={url} href={url} target="_blank" rel="noreferrer" className="chat-att">
            <FileText size={16} /> <span>{fileLabel(m, url)}</span>
          </a>
        ),
      )}
    </>
  );
}

export function ChatBubbles({ messages, emptyText }) {
  const endRef = useRef(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);
  return (
    <div className="chat-thread">
      {messages.length === 0 ? (
        <p className="hint" style={{ textAlign: 'center', margin: '14px 0' }}>{emptyText}</p>
      ) : (
        messages.map((m) => {
          const mine = m.senderRole === 'PATIENT';
          return (
            <div key={m.id} className={`chat-bubble${mine ? ' is-mine' : ''}`}>
              {!mine && <small className="chat-bubble__sender">{m.senderName}</small>}
              <ChatMessageContent m={m} />
              <small className="chat-bubble__time">{m.createdAt ? hhmm(new Date(m.createdAt)) : ''}</small>
            </div>
          );
        })
      )}
      <div ref={endRef} />
    </div>
  );
}

/**
 * Chat + gửi ảnh/tệp ngay trên màn hình gọi video. Dùng hội thoại riêng với bác sĩ đang gọi
 * (doctorStaffId) để bác sĩ thấy ngay trong khung gọi; tin nhắn lưu vào lịch sử cuộc gọi.
 */
export function CallChatPanel({ patient, doctorStaffId, doctorName, onClose }) {
  const { toast } = useApp();
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    if (!patient?.id) return undefined;
    let mounted = true;
    let socket;
    let onConnect;
    let onMsg;
    (async () => {
      try {
        const conv = await apiService.openConversation({
          patientId: patient.id,
          householdId: patient.householdId || undefined,
          branchId: patient.branchId || undefined,
          assignedStaffId: doctorStaffId || undefined,
        });
        if (!mounted) return;
        setConversation(conv);
        const history = await apiService.getConversationMessages(conv.id);
        if (!mounted) return;
        setMessages(Array.isArray(history) ? history : []);
        apiService.markConversationRead(conv.id).catch(() => {});
        socket = connectRealtimeSocket();
        if (!socket) return;
        onConnect = () => socket.emit('chat:join', { conversationId: conv.id });
        onMsg = (payload) => {
          const msg = payload?.message || payload;
          if (!mounted || !msg || msg.conversationId !== conv.id) return;
          setMessages((prev) => (prev.some((x) => x.id === msg.id) ? prev : [...prev, msg]));
          if (msg.senderRole !== 'PATIENT') apiService.markConversationRead(conv.id).catch(() => {});
        };
        if (socket.connected) onConnect();
        socket.on('connect', onConnect);
        socket.on('chat:message', onMsg);
      } catch (err) {
        if (mounted) toast(err.message || 'Không mở được khung chat.');
      }
    })();
    return () => {
      mounted = false;
      if (socket) {
        if (onConnect) socket.off('connect', onConnect);
        if (onMsg) socket.off('chat:message', onMsg);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patient?.id, doctorStaffId]);

  const push = (msg) => setMessages((prev) => (prev.some((x) => x.id === msg.id) ? prev : [...prev, msg]));

  const sendPayload = async (payload) => {
    const socket = connectRealtimeSocket();
    if (socket?.connected) {
      try {
        const ack = await new Promise((resolve, reject) => {
          socket.emit('chat:send', { conversationId: conversation.id, ...payload }, (res) =>
            res?.id ? resolve(res) : reject(new Error('fallback')),
          );
        });
        push(ack);
        return;
      } catch {
        /* chuyển sang REST */
      }
    }
    push(await apiService.sendConversationMessage(conversation.id, payload));
  };

  const sendText = async (e) => {
    e.preventDefault();
    const content = text.trim();
    if (!content || !conversation?.id || busy) return;
    setBusy(true);
    try {
      await sendPayload({ content });
      setText('');
    } catch {
      toast('Gửi tin nhắn thất bại.');
    } finally {
      setBusy(false);
    }
  };

  const pickFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !conversation?.id) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      toast('Tệp lớn hơn 5MB, vui lòng chọn tệp nhỏ hơn.');
      return;
    }
    setBusy(true);
    try {
      const url = await apiService.uploadFile(file);
      await sendPayload({ content: `📎 ${file.name}`, kind: file.type.startsWith('image/') ? 'IMAGE' : 'FILE', attachments: [url] });
    } catch (err) {
      toast(err.message || 'Không gửi được tệp.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="call-chat">
      <div className="call-chat__head">
        <b>Nhắn tin với {doctorName || 'bác sĩ'}</b>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Đóng khung chat">
          <X size={18} />
        </button>
      </div>
      <ChatBubbles messages={messages} emptyText="Gửi tin nhắn, ảnh triệu chứng hoặc kết quả xét nghiệm cho bác sĩ ngay trong cuộc gọi." />
      <form onSubmit={sendText} className="call-chat__form">
        <input ref={fileRef} type="file" accept="image/*,application/pdf" hidden onChange={pickFile} />
        <button
          type="button"
          className="btn btn--outline call-chat__attach"
          disabled={busy || !conversation?.id}
          onClick={() => fileRef.current?.click()}
          aria-label="Gửi ảnh / tệp"
        >
          <Paperclip size={18} />
        </button>
        <input
          className="input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={conversation?.id ? 'Nhắn cho bác sĩ...' : 'Đang mở khung chat...'}
          maxLength={2000}
        />
        <button type="submit" className="btn btn--primary" disabled={busy || !conversation?.id || !text.trim()} aria-label="Gửi">
          <Send size={17} />
        </button>
      </form>
    </section>
  );
}

/** Xem lại một cuộc gọi: thời lượng, tóm tắt của bác sĩ, tin nhắn & tệp đã gửi trong lúc gọi */
export function CallTranscriptSheet({ sessionId, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    apiService
      .getCallTranscript(sessionId)
      .then((res) => alive && setData(res))
      .catch((err) => alive && setError(err.message || 'Không tải được lịch sử cuộc gọi.'));
    return () => {
      alive = false;
    };
  }, [sessionId]);
  const s = data?.session;
  return (
    <Sheet title="Lịch sử cuộc gọi khám từ xa" onClose={onClose}>
      {error ? (
        <div className="alert alert--error">{error}</div>
      ) : !data ? (
        <p className="hint" style={{ textAlign: 'center' }}>Đang tải...</p>
      ) : (
        <>
          <p className="hint" style={{ margin: '0 0 8px' }}>
            {s.doctorName ? `${s.doctorName} · ` : ''}
            {s.createdAt ? `${hhmm(new Date(s.createdAt))} ${new Date(s.createdAt).toLocaleDateString('vi-VN')}` : ''}
            {s.durationSeconds ? ` · ${formatCallTimer(s.durationSeconds)}` : ''}
          </p>
          {s.callSummary && (
            <div className="card" style={{ padding: 12, marginBottom: 8 }}>
              <b>Tóm tắt của bác sĩ</b>
              <div style={{ marginTop: 4 }}>{s.callSummary}</div>
            </div>
          )}
          <ChatBubbles messages={data.messages || []} emptyText="Không có tin nhắn hay tệp nào trong cuộc gọi này." />
        </>
      )}
    </Sheet>
  );
}
