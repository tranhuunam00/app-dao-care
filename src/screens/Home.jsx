import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Bell, BookOpen, CalendarDays, CalendarX, FileText, MessageSquare, Phone, PhoneMissed, House, Pill, Plus, Star, Syringe, Video, Activity } from 'lucide-react';
import { useApp } from '../AppContext';
import { Avatar, Sheet, Tag, ThemeToggle } from '../components/ui';
import AppointmentSheet from '../components/AppointmentSheet';
import SupportChatSheet from '../components/SupportChatSheet';
import { usePatientData } from '../lib/usePatientData';
import { chipLabel, memberCaption } from '../lib/household';
import { ageLabel, hhmm, initial, longDay, parseDateKey, relativeTime, shortDay, toDateKey } from '../lib/format';
import { mergeReadings, useHomeVitals } from '../lib/care';
import { bpStatus, parseBp, slotOf, todayDoses } from '../lib/health';
import { apiService } from '../services/api';
import { ageInYears } from '../utils/vitals';
import { unlockRingbackAudio } from '../lib/callTone';
import { markNoticesRead, readNotices, subscribeNotices } from '../lib/notices';
import { connectRealtimeSocket } from '../lib/realtime';
import { TOOLS } from '../data/screeningTools';

/** Đường xu hướng nhỏ cho huyết áp tâm thu. */
export function Sparkline({ values, color = 'var(--teal)' }) {
  if (values.length < 2) return <svg className="sparkline" viewBox="0 0 150 32" aria-hidden />;
  const min = Math.min(...values) - 5;
  const max = Math.max(...values) + 5;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 148 + 1},${30 - ((v - min) / (max - min)) * 28}`);
  return (
    <svg className="sparkline" viewBox="0 0 150 32" preserveAspectRatio="none" aria-hidden>
      <polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

const callHref = (phone) => (phone ? `tel:${String(phone).replace(/\s/g, '')}` : undefined);

function suggestTool(patient, bpState) {
  const age = ageInYears(patient.dob);
  if (bpState === 'high' || bpState === 'elevated') return TOOLS.find((t) => t.id === '04');
  if (age != null && age >= 35) return TOOLS.find((t) => t.id === '02');
  return TOOLS.find((t) => t.id === '01');
}

export default function Home() {
  const { patients, patient, owner, relations, selectPatient, go, toast } = useApp();
  const { visits, upcoming, careTeam, reload } = usePatientData(patient);
  const [intakes, setIntakes] = useState([]);
  const [showAppt, setShowAppt] = useState(false);
  const [showBell, setShowBell] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [chatConvId, setChatConvId] = useState(null);
  const [chatStaffId, setChatStaffId] = useState(null);
  const chatWith = (staffId) => {
    setChatStaffId(staffId || null);
    setShowChat(true);
  };
  const [notices, setNotices] = useState(readNotices);
  const [chatUnread, setChatUnread] = useState(0);
  const greetName = owner?.fullName || patient.fullName;
  const memberName = chipLabel(patient, owner, relations);

  // Huyết áp mới nhất: gồm số đo tại nhà (máy đo / tự nhập) và tại phòng khám
  const home = useHomeVitals(patient);
  const bpVisits = useMemo(() => mergeReadings(visits, home.readings).filter((v) => parseBp(v.bloodPressure)), [visits, home.readings]);
  const redAlert = home.alerts.find((a) => a.level === 'RED' && a.status === 'OPEN');
  const latestBp = bpVisits[0];
  const bpState = latestBp ? bpStatus(latestBp.bloodPressure, patient.dob) : null;
  const spark = bpVisits.slice(0, 7).reverse().map((v) => parseBp(v.bloodPressure).sys);

  const doses = useMemo(() => todayDoses(visits), [visits]);
  // Liều đã uống lưu trên máy chủ: bác sĩ gia đình thấy tỷ lệ tuân thủ thuốc
  const today = toDateKey();
  const loadIntakes = useCallback(
    () =>
      apiService
        .getIntakes(patient.id, today, today)
        .then((list) => setIntakes(list || []))
        .catch(() => setIntakes([])),
    [patient.id, today],
  );
  useEffect(() => {
    Promise.resolve().then(loadIntakes);
  }, [loadIntakes]);
  const takenSet = new Set(doses.filter((d) => intakes.some((i) => i.medicationName === d.name && i.slot === slotOf(d.time))).map((d) => d.id));
  const done = doses.filter((d) => takenSet.has(d.id)).length;
  const nextTime = doses.find((d) => !takenSet.has(d.id))?.time;
  const takeNext = async () => {
    const due = doses.filter((d) => d.time === nextTime);
    try {
      await Promise.all(due.map((d) => apiService.toggleIntake(patient.id, { medicationName: d.name, doseDate: today, slot: slotOf(d.time), taken: true })));
      await loadIntakes();
      toast(`Đã ghi nhận liều ${nextTime}.`);
    } catch (err) {
      toast(err.message);
    }
  };

  // Chuông: sự kiện realtime (bác sĩ gọi/nhắn) + số tin nhắn chưa đọc trên máy chủ
  useEffect(() => subscribeNotices(() => setNotices(readNotices())), []);
  const loadChatUnread = useCallback(() => {
    apiService
      .getConversations()
      .then((list) => setChatUnread((list || []).filter((c) => c.patientId === patient.id).reduce((sum, c) => sum + (c.unreadPatient || 0), 0)))
      .catch(() => {});
  }, [patient.id]);
  useEffect(() => {
    loadChatUnread();
    const sock = connectRealtimeSocket();
    const onNotif = (n) => n?.type === 'CARE_CHAT' && loadChatUnread();
    sock?.on('notification:new', onNotif);
    return () => sock?.off('notification:new', onNotif);
  }, [loadChatUnread]);
  const myNotices = notices.filter((n) => !n.patientId || n.patientId === patient.id).slice(0, 15);
  const unreadNotices = myNotices.filter((n) => !n.read).length;

  const tool = suggestTool(patient, bpState);
  const isRemote = upcoming && (upcoming.visitMode === 'REMOTE' || /\[Từ xa\]/.test(upcoming.notes || ''));
  const apptDate = upcoming ? parseDateKey(upcoming.appointmentDate) : null;
  const hotline = careTeam.branch?.hotline;

  const alerts = [
    upcoming && { key: 'appt', text: `Lịch hẹn ${shortDay(apptDate)} lúc ${hhmm(upcoming.startTime)}`, action: () => setShowAppt(true) },
    redAlert
      ? { key: 'red', text: `${redAlert.message.split(' · ')[0]} · điều dưỡng sẽ gọi lại trong 15 phút`, action: () => go('health') }
      : bpState === 'high' && { key: 'bp', text: `Huyết áp ${latestBp.bloodPressure} mmHg vượt ngưỡng`, action: () => go('health') },
    nextTime && { key: 'med', text: `Còn liều thuốc ${nextTime} chưa uống`, action: null },
  ].filter(Boolean);
  const bellCount = alerts.length + unreadNotices + (chatUnread > 0 && !myNotices.some((n) => n.kind === 'CHAT' && !n.read) ? 1 : 0);
  const openBell = () => {
    setShowBell(true);
    markNoticesRead();
  };
  const noticeAction = (n) => {
    if (n.kind === 'CHAT') return () => {
      setChatConvId(n.conversationId || null);
      setShowChat(true);
    };
    if (n.kind === 'CALL_MISSED' || n.kind === 'CALL_INCOMING') return () => { unlockRingbackAudio(); go('video'); };
    if (n.kind === 'RESULT') return () => go('records');
    // Nút "Đã uống" nằm ngay trên Trang chủ → chỉ cần đóng chuông
    if (n.kind === 'MED') return () => setShowBell(false);
    if (n.kind === 'SURVEY') return () => go('records', { visitId: n.visitId });
    if (n.kind === 'HOME_VISIT') return () => go('homeVisit');
    if (n.kind === 'APPOINTMENT' || n.kind === 'APPOINTMENT_CANCELLED') return () => go('booking');
    return null;
  };

  return (
    <div className="screen">
      <div className="home-head">
        <button type="button" onClick={() => go('profile')} aria-label="Tài khoản">
          <Avatar patient={owner || patient} size={46} />
        </button>
        <div className="home-head__hello">
          <small>Xin chào</small>
          <b>{greetName}</b>
        </div>
        <button type="button" className="icon-btn" onClick={openBell} aria-label={bellCount ? `Thông báo (${bellCount} mới)` : 'Thông báo'}>
          <Bell size={19} />
          {bellCount > 0 && <span className="icon-btn__count">{bellCount > 9 ? '9+' : bellCount}</span>}
        </button>
        <ThemeToggle />
      </div>

      <div className="chips" role="tablist" aria-label="Thành viên">
        {patients.map((p) => (
          <button key={p.id} type="button" role="tab" aria-selected={p.id === patient.id} className={`member-chip${p.id === patient.id ? ' is-active' : ''}`} onClick={() => selectPatient(p)}>
            <span className="member-chip__initial">{initial(p.fullName)}</span>
            {chipLabel(p, owner, relations)}
          </button>
        ))}
        <button type="button" className="member-chip member-chip--add" onClick={() => go('household')} aria-label="Thêm thành viên">
          <Plus size={18} />
        </button>
      </div>

      <div>
        <h1 className="home-title">Nhịp sống khỏe hôm nay</h1>
        <p className="home-sub">
          {longDay()} · {patient.fullName.toUpperCase()} · {memberCaption(patient, owner, relations, ageLabel(patient.dob))}
        </p>
      </div>

      <section className="care-team">
        <div className="care-team__head">
          <span className="eyebrow">Nhóm chăm sóc</span>
          <span>{careTeam.branch?.name || 'D-CARE'}</span>
        </div>
        {careTeam.doctor || careTeam.nurse ? (
          <div className="care-team__people">
            {careTeam.doctor && (
              <button type="button" className="person person--btn" onClick={() => chatWith(careTeam.doctor.id)} aria-label={`Nhắn tin cho ${careTeam.doctor.fullName}`}>
                <Avatar src={careTeam.doctor.avatarUrl || '/illustrations/doctor-female.png'} name={careTeam.doctor.fullName} size={38} />
                <div style={{ minWidth: 0 }}>
                  <b>{careTeam.doctor.fullName}</b>
                  <small>Bác sĩ GĐ · Nhắn tin</small>
                </div>
              </button>
            )}
            {careTeam.nurse && (
              <button type="button" className="person person--btn" onClick={() => chatWith(careTeam.nurse.id)} aria-label={`Nhắn tin cho ${careTeam.nurse.fullName}`}>
                <Avatar src={careTeam.nurse.avatarUrl || '/illustrations/nurse-female.png'} name={careTeam.nurse.fullName} size={38} />
                <div style={{ minWidth: 0 }}>
                  <b>{careTeam.nurse.fullName}</b>
                  <small>Điều phối · Nhắn tin</small>
                </div>
              </button>
            )}
          </div>
        ) : (
          <p style={{ color: 'var(--navy-muted)', fontSize: 14 }}>Bác sĩ gia đình sẽ được gắn sau lượt khám đầu tiên.</p>
        )}
        <div className="care-team__actions">
          <button type="button" className="care-btn care-btn--video" onClick={() => { unlockRingbackAudio(); go('video'); }}>
            <Video size={18} /> Video
          </button>
          <button type="button" className="care-btn" onClick={() => setShowChat(true)}>
            <MessageSquare size={17} /> Chat
          </button>
          <a className="care-btn" href={hotline ? callHref(hotline) : undefined} onClick={(e) => !hotline && (e.preventDefault(), toast('Chưa có số liên hệ của chi nhánh.'))}>
            <Phone size={17} /> Gọi
          </a>
        </div>
      </section>

      <div className="duo">
        <button type="button" className="metric-card" style={{ textAlign: 'left' }} onClick={() => go('health')}>
          <div className="metric-card__label">
            Huyết áp
            {bpState === 'high' ? <Tag tone="red">Vượt ngưỡng</Tag> : bpState ? <Tag tone="green">Ổn</Tag> : <Tag>Chưa đo</Tag>}
          </div>
          <div className={`metric-card__value${bpState === 'high' ? ' is-high' : ''}`}>{latestBp?.bloodPressure || '--/--'}</div>
          <div className="metric-card__meta">mmHg{latestBp ? ` · ${relativeTime(latestBp.createdAt)}` : ''}</div>
          <Sparkline values={spark} />
        </button>
        <div className="metric-card">
          <div className="metric-card__label">Uống thuốc hôm nay</div>
          <div className="metric-card__value">
            {done}/{doses.length} <small>liều</small>
          </div>
          <div className="dose-bar">
            <span style={{ width: doses.length ? `${(done / doses.length) * 100}%` : 0 }} />
          </div>
          {doses.length === 0 ? (
            <div className="metric-card__meta">Không có thuốc cần uống hôm nay.</div>
          ) : nextTime ? (
            <button type="button" className="btn btn--primary btn--sm" onClick={takeNext}>
              Đã uống liều {nextTime}
            </button>
          ) : (
            <Tag tone="green">Đã uống đủ hôm nay</Tag>
          )}
        </div>
      </div>

      {upcoming ? (
        <button type="button" className="appt-card" onClick={() => setShowAppt(true)}>
          <span className="date-block">
            <b>{apptDate.getDate()}</b>
            <small>TH{apptDate.getMonth() + 1}</small>
          </span>
          <span className="appt-card__main">
            <span className="appt-card__title" style={{ display: 'block' }}>
              {isRemote ? 'Khám từ xa với bác sĩ' : upcoming.service?.name || 'Khám tại phòng khám'}
            </span>
            <span className="appt-card__sub">
              {shortDay(apptDate)} · {hhmm(upcoming.startTime)} · {isRemote ? 'Video call' : upcoming.branch?.name || 'D-CARE'}
            </span>
          </span>
          <ArrowRight size={20} color="var(--teal)" />
        </button>
      ) : (
        <button type="button" className="appt-card" onClick={() => go('booking')}>
          <span className="date-block">
            <CalendarDays size={20} color="var(--teal)" />
          </span>
          <span className="appt-card__main">
            <span className="appt-card__title" style={{ display: 'block' }}>
              Chưa có lịch hẹn sắp tới
            </span>
            <span className="appt-card__sub">Đặt lịch khám tại phòng khám, tại nhà hoặc từ xa</span>
          </span>
          <ArrowRight size={20} color="var(--teal)" />
        </button>
      )}

      <button type="button" className="screen-card" onClick={() => go('screening', { tool: tool.id })}>
        <span className="screen-card__icon">
          <Activity size={20} />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <b style={{ display: 'block' }}>Tự sàng lọc trong 1 phút</b>
          <span className="appt-card__sub">
            Gợi ý cho {memberName}: {tool.title}
          </span>
        </span>
        <span className="screen-card__cta">Làm ngay</span>
      </button>

      <div className="quick-grid">
        <button type="button" className="quick-btn" onClick={() => go('booking')}>
          <CalendarDays size={21} /> Đặt lịch
        </button>
        <button type="button" className="quick-btn" onClick={() => go('records')}>
          <FileText size={21} /> Kết quả
        </button>
        <button type="button" className="quick-btn" onClick={() => go('prevention')}>
          <Syringe size={21} /> Tiêm chủng
        </button>
        <button type="button" className="quick-btn" onClick={() => go('library')}>
          <BookOpen size={21} /> Thư viện
        </button>
      </div>

      {showAppt && upcoming && <AppointmentSheet appointment={upcoming} onClose={() => setShowAppt(false)} onChanged={reload} />}
      {showChat && (
        <SupportChatSheet
          patient={patient}
          hotline={hotline}
          careTeam={careTeam}
          initialConversationId={chatConvId}
          initialStaffId={chatStaffId}
          onClose={() => {
            setShowChat(false);
            setChatConvId(null);
            setChatStaffId(null);
            loadChatUnread();
          }}
        />
      )}
      {showBell && (
        <Sheet title="Thông báo" onClose={() => setShowBell(false)}>
          {chatUnread > 0 && (
            <button
              type="button"
              className="list-row notice-row is-unread"
              onClick={() => {
                setShowBell(false);
                setShowChat(true);
              }}
            >
              <MessageSquare size={18} color="var(--teal)" />
              <span className="list-row__main">
                <b>{chatUnread} tin nhắn chưa đọc</b>
                <small>Bác sĩ / điều dưỡng đã trả lời bạn</small>
              </span>
            </button>
          )}
          {alerts.map((a) => (
            <button
              key={a.key}
              type="button"
              className="list-row notice-row"
              onClick={() => {
                setShowBell(false);
                a.action?.();
              }}
            >
              <Bell size={18} color="var(--teal)" />
              <span className="list-row__main">{a.text}</span>
            </button>
          ))}
          {myNotices.map((n) => {
            const act = noticeAction(n);
            const Icon =
              n.kind === 'CHAT' ? MessageSquare
                : n.kind === 'CALL_MISSED' ? PhoneMissed
                  : n.kind === 'RESULT' ? FileText
                  : n.kind === 'MED' ? Pill
                  : n.kind === 'SURVEY' ? Star
                  : n.kind === 'HOME_VISIT' ? House
                    : n.kind === 'APPOINTMENT_CANCELLED' ? CalendarX
                      : n.kind?.startsWith('APPOINTMENT') ? CalendarDays
                        : Video;
            const alert = n.kind === 'CALL_MISSED' || n.kind === 'APPOINTMENT_CANCELLED';
            return (
              <button
                key={n.id}
                type="button"
                className={`list-row notice-row${alert ? ' is-alert' : ''}`}
                onClick={() => {
                  setShowBell(false);
                  act?.();
                }}
              >
                <Icon size={18} color={alert ? 'var(--red)' : 'var(--teal)'} />
                <span className="list-row__main">
                  <b>{n.title}</b>
                  {n.body && <small>{n.body}</small>}
                  <small className="notice-row__time">{relativeTime(n.at)}</small>
                </span>
              </button>
            );
          })}
          {!alerts.length && !myNotices.length && chatUnread === 0 && <div className="empty">Không có thông báo mới.</div>}
          <button
            type="button"
            className="btn btn--outline btn--block"
            style={{ marginTop: 6 }}
            onClick={() => {
              setShowBell(false);
              go('notifications');
            }}
          >
            Xem tất cả thông báo & lịch sử
          </button>
        </Sheet>
      )}
    </div>
  );
}
