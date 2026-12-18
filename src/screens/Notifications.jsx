import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, FileText, MessageSquare, PhoneMissed, RefreshCw, Video } from 'lucide-react';
import { useApp } from '../AppContext';
import { MemberSwitch, TopBar } from '../components/ui';
import SupportChatSheet from '../components/SupportChatSheet';
import { CallTranscriptSheet } from '../components/CallChat';
import { apiService } from '../services/api';
import { connectRealtimeSocket } from '../lib/realtime';
import { markNoticesRead } from '../lib/notices';
import { relativeTime } from '../lib/format';
import { usePatientData } from '../lib/usePatientData';

const FILTERS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'RESULT', label: 'Kết quả' },
  { key: 'APPOINTMENT', label: 'Lịch khám' },
  { key: 'CALL', label: 'Cuộc gọi' },
  { key: 'CHAT', label: 'Tin nhắn' },
];

function iconFor(item) {
  if (item.kind === 'RESULT') return <FileText size={18} color="var(--teal)" />;
  if (item.kind === 'APPOINTMENT') return <CalendarDays size={18} color={item.status === 'CANCELLED' ? 'var(--red)' : 'var(--teal)'} />;
  if (item.kind === 'CHAT') return <MessageSquare size={18} color="var(--teal)" />;
  if (item.status === 'MISSED') return <PhoneMissed size={18} color="var(--red)" />;
  return <Video size={18} color="var(--teal)" />;
}

/**
 * Thông báo & lịch sử của người bệnh: xem lại mọi việc liên quan tới mình
 * (kết quả đã trả, lịch khám đặt/đổi/hủy, cuộc gọi khám từ xa, tin nhắn bác sĩ).
 */
export default function Notifications() {
  const { patient, go } = useApp();
  const { careTeam } = usePatientData(patient);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [chatOpen, setChatOpen] = useState(false);
  const [chatConvId, setChatConvId] = useState(null);
  const [transcriptId, setTranscriptId] = useState(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const list = await apiService.getPatientActivity(patient.id);
      setItems(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err.message || 'Không tải được lịch sử.');
    } finally {
      setLoading(false);
    }
  }, [patient.id]);

  useEffect(() => {
    markNoticesRead();
    Promise.resolve().then(load);
    // Có thông báo mới khi đang mở màn này → tải lại
    const sock = connectRealtimeSocket();
    const onAny = () => load();
    sock?.on('notification:new', onAny);
    sock?.on('telehealth:ended', onAny);
    return () => {
      sock?.off('notification:new', onAny);
      sock?.off('telehealth:ended', onAny);
    };
  }, [load]);

  const shown = useMemo(() => (filter === 'ALL' ? items : items.filter((i) => i.kind === filter)), [items, filter]);

  const open = (item) => {
    if (item.kind === 'CHAT') {
      setChatConvId(item.ref?.conversationId || null);
      return setChatOpen(true);
    }
    if (item.kind === 'RESULT') return go('records');
    if (item.kind === 'APPOINTMENT') return go('booking');
    if (item.kind === 'CALL' && item.status === 'MISSED') return go('video');
    if (item.kind === 'CALL' && item.ref?.sessionId) return setTranscriptId(item.ref.sessionId);
    return null;
  };

  return (
    <div className="screen">
      <TopBar
        back
        title="Thông báo & lịch sử"
        sub={<MemberSwitch />}
        right={
          <button type="button" className="icon-btn" onClick={load} aria-label="Tải lại">
            <RefreshCw size={18} />
          </button>
        }
      />

      <div className="chips" role="tablist" aria-label="Lọc thông báo">
        {FILTERS.map((f) => {
          const count = f.key === 'ALL' ? items.length : items.filter((i) => i.kind === f.key).length;
          return (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={filter === f.key}
              className={`pill-chip${filter === f.key ? ' is-selected' : ''}`}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
              {count > 0 ? ` (${count})` : ''}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="empty">Đang tải...</div>
      ) : error ? (
        <div className="alert alert--error">{error}</div>
      ) : shown.length === 0 ? (
        <div className="empty">Chưa có mục nào.</div>
      ) : (
        <div className="activity-list">
          {shown.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`list-row notice-row${item.status === 'UNREAD' ? ' is-unread' : ''}${item.status === 'MISSED' || item.status === 'CANCELLED' ? ' is-alert' : ''}`}
              onClick={() => open(item)}
            >
              {iconFor(item)}
              <span className="list-row__main">
                <b>{item.title}</b>
                {item.body && <small>{item.body}</small>}
                <small className="notice-row__time">{relativeTime(item.at)}</small>
              </span>
            </button>
          ))}
        </div>
      )}

      {transcriptId && <CallTranscriptSheet sessionId={transcriptId} onClose={() => setTranscriptId(null)} />}

      {chatOpen && (
        <SupportChatSheet
          patient={patient}
          hotline={careTeam.branch?.hotline}
          careTeam={careTeam}
          initialConversationId={chatConvId}
          onClose={() => {
            setChatOpen(false);
            load();
          }}
        />
      )}
    </div>
  );
}
