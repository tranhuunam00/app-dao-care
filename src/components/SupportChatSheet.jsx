import React, { useEffect, useRef, useState } from 'react';
import { Phone, Send } from 'lucide-react';
import { useApp } from '../AppContext';
import { Avatar, Sheet } from './ui';
import { apiService } from '../services/api';
import { connectRealtimeSocket } from '../lib/realtime';
import { hhmm } from '../lib/format';
import { ChatMessageContent } from './CallChat';

/** Người nhận tin: bác sĩ gia đình, điều dưỡng, hoặc điều phối chung (mọi nhân viên trực) */
function buildTargets(careTeam) {
  const list = [];
  if (careTeam?.doctor?.id) {
    list.push({ key: careTeam.doctor.id, staffId: careTeam.doctor.id, name: careTeam.doctor.fullName, role: 'Bác sĩ gia đình', avatar: careTeam.doctor.avatarUrl });
  }
  if (careTeam?.nurse?.id && careTeam.nurse.id !== careTeam?.doctor?.id) {
    list.push({ key: careTeam.nurse.id, staffId: careTeam.nurse.id, name: careTeam.nurse.fullName, role: 'Điều dưỡng điều phối', avatar: careTeam.nurse.avatarUrl });
  }
  list.push({ key: 'shared', staffId: null, name: 'Điều phối D-CARE', role: 'Nhân viên trực' });
  return list;
}

/**
 * Khung Chat trực tiếp với điều dưỡng / bác sĩ qua WebSocket realtime + lưu DB (`care_conversations`).
 */
export default function SupportChatSheet({
  patient,
  hotline,
  careTeam,
  initialStaffId,
  initialConversationId,
  title,
  onClose,
}) {
  const targets = buildTargets(careTeam);
  const [targetKey, setTargetKey] = useState(() => {
    if (initialStaffId && targets.some((t) => t.staffId === initialStaffId)) return initialStaffId;
    return targets[0].key;
  });
  const target = targets.find((t) => t.key === targetKey) || targets[0];
  const [unreadBy, setUnreadBy] = useState({});
  const { toast } = useApp();
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [online, setOnline] = useState(false);
  const [content, setContent] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef(null);

  useEffect(() => {
    if (!patient?.id) {
      setLoading(false);
      return;
    }
    let mounted = true;
    let socket;
    let onConnect;
    let onDisconnect;
    let onChatMessage;
    const init = async () => {
      try {
        setLoading(true);
        setMessages([]);
        const conv = await apiService.openConversation({
          patientId: patient.id,
          householdId: patient.householdId || undefined,
          branchId: patient.branchId || undefined,
          assignedStaffId: target.staffId || undefined,
        });
        if (!mounted) return;
        setConversation(conv);
        setUnreadBy((u) => ({ ...u, [target.key]: 0 }));
        const history = await apiService.getConversationMessages(conv.id);
        if (!mounted) return;
        setMessages(Array.isArray(history) ? history : []);
        apiService.markConversationRead(conv.id).catch(() => {});

        socket = connectRealtimeSocket();
        if (socket) {
          onConnect = () => {
            if (!mounted) return;
            setOnline(true);
            socket.emit('chat:join', { conversationId: conv.id });
          };
          onDisconnect = () => {
            if (mounted) setOnline(false);
          };
          onChatMessage = (payload) => {
            const msg = payload?.message || payload;
            if (!mounted || !msg || msg.conversationId !== conv.id) return;
            setMessages((prev) => (prev.some((x) => x.id === msg.id) ? prev : [...prev, msg]));
            if (msg.senderRole !== 'PATIENT') {
              apiService.markConversationRead(conv.id).catch(() => {});
            }
          };
          if (socket.connected) onConnect();
          socket.on('connect', onConnect);
          socket.on('disconnect', onDisconnect);
          socket.on('chat:message', onChatMessage);
        }
      } catch (err) {
        if (mounted) setError(err.message || 'Không kết nối được phòng chat.');
      } finally {
        if (mounted) setLoading(false);
      }
    };
    init();

    return () => {
      mounted = false;
      if (socket) {
        if (onConnect) socket.off('connect', onConnect);
        if (onDisconnect) socket.off('disconnect', onDisconnect);
        if (onChatMessage) socket.off('chat:message', onChatMessage);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patient?.id, patient?.householdId, patient?.branchId, target.key]);

  // Mở từ thông báo một hội thoại cụ thể → chọn đúng người nhận
  useEffect(() => {
    if (!initialConversationId) return;
    apiService
      .getConversations()
      .then((list) => {
        const c = (list || []).find((x) => x.id === initialConversationId);
        if (c) setTargetKey(c.assignedStaffId || 'shared');
      })
      .catch(() => {});
  }, [initialConversationId]);

  // Số tin chưa đọc theo từng người nhận
  useEffect(() => {
    apiService
      .getConversations()
      .then((list) => {
        const map = {};
        (list || [])
          .filter((c) => c.patientId === patient?.id)
          .forEach((c) => {
            const k = c.assignedStaffId || 'shared';
            map[k] = (map[k] || 0) + (c.unreadPatient || 0);
          });
        setUnreadBy(map);
      })
      .catch(() => {});
  }, [patient?.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const send = async (e) => {
    e.preventDefault();
    const text = content.trim();
    if (!text || !conversation?.id) return;
    setSending(true);
    setError('');
    try {
      const socket = connectRealtimeSocket();
      if (socket?.connected) {
        await new Promise((resolve, reject) => {
          socket.emit('chat:send', { conversationId: conversation.id, content: text }, (ack) => {
            if (ack?.id) {
              setMessages((prev) => (prev.some((x) => x.id === ack.id) ? prev : [...prev, ack]));
              resolve(ack);
            } else {
              reject(new Error('WS fallback'));
            }
          });
        }).catch(async () => {
          const msg = await apiService.sendConversationMessage(conversation.id, { content: text });
          setMessages((prev) => (prev.some((x) => x.id === msg.id) ? prev : [...prev, msg]));
        });
      } else {
        const msg = await apiService.sendConversationMessage(conversation.id, { content: text });
        setMessages((prev) => (prev.some((x) => x.id === msg.id) ? prev : [...prev, msg]));
      }
      setContent('');
    } catch (err) {
      setError(err.message || 'Không gửi được tin nhắn.');
      toast?.('Gửi tin nhắn thất bại.');
    } finally {
      setSending(false);
    }
  };

  return (
    <Sheet title={title || `Chat với ${target.role === 'Nhân viên trực' ? 'điều phối viên' : target.name}`} onClose={onClose}>
      {targets.length > 1 && (
        <div className="chat-targets" role="tablist" aria-label="Chọn người nhận tin">
          {targets.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={t.key === target.key}
              className={`chat-target${t.key === target.key ? ' is-active' : ''}`}
              onClick={() => setTargetKey(t.key)}
            >
              <Avatar src={t.avatar} name={t.name} size={34} />
              <span className="chat-target__text">
                <b>{t.name}</b>
                <small>{t.role}</small>
              </span>
              {unreadBy[t.key] > 0 && t.key !== target.key && <span className="chat-target__badge">{unreadBy[t.key]}</span>}
            </button>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <span className="hint" style={{ fontSize: 12.5 }}>
          Hồ sơ: <b>{patient?.fullName}</b>
        </span>
        <span className={`pill pill--${online ? 'green' : 'amber'}`} style={{ fontSize: 11.5 }}>
          {online ? '● Trực tuyến' : '○ Đồng bộ'}
        </span>
      </div>

      <div className="chat-thread">
        {loading ? (
          <p className="hint" style={{ textAlign: 'center', margin: '18px 0' }}>Đang tải hội thoại...</p>
        ) : messages.length === 0 ? (
          <p className="hint" style={{ textAlign: 'center', margin: '18px 0' }}>
            {target.staffId
              ? `Tin nhắn chỉ gửi tới ${target.name}. Trường hợp khẩn cấp hãy gọi hotline.`
              : 'Tin nhắn gửi tới nhân viên điều phối đang trực của D-CARE.'}
          </p>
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

      {error && <div className="alert alert--error" style={{ marginTop: 8 }}>{error}</div>}

      <form onSubmit={send} style={{ display: 'flex', gap: 8, marginTop: 10 }}>
        <input
          className="input"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={conversation?.id ? `Nhắn cho ${target.name}...` : 'Đang kết nối...'}
          maxLength={2000}
        />
        <button type="submit" className="btn btn--primary" disabled={sending || !conversation?.id || !content.trim()} aria-label="Gửi">
          <Send size={17} />
        </button>
      </form>

      {hotline && (
        <a className="btn btn--outline btn--block" style={{ marginTop: 8 }} href={`tel:${String(hotline).replace(/\s/g, '')}`}>
          <Phone size={16} /> Gọi hotline {hotline}
        </a>
      )}
    </Sheet>
  );
}
