import React, { useEffect } from 'react';
import { ChevronDown, ChevronLeft, Moon, Sun, X, House, CalendarDays, Activity, Link2, Shield } from 'lucide-react';
import { useApp } from '../AppContext';
import { avatarFor, chipLabel, memberCaption } from '../lib/household';
import { ageLabel } from '../lib/format';

export function ThemeToggle() {
  const { theme, toggleTheme } = useApp();
  return (
    <button type="button" className="icon-btn" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'}>
      {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  );
}

export function BackButton({ onClick }) {
  const { back } = useApp();
  return (
    <button type="button" className="icon-btn" onClick={onClick || back} aria-label="Quay lại">
      <ChevronLeft size={21} />
    </button>
  );
}

/** "TRẦN THỊ LAN ▾ · Mẹ, 68 tuổi" — bấm để đổi thành viên. */
export function MemberSwitch({ prefix, suffix, relationOnly = false }) {
  const { patient, owner, relations, openMemberPicker } = useApp();
  if (!patient) return null;
  const caption = suffix ?? (relationOnly ? chipLabel(patient, owner, relations) : memberCaption(patient, owner, relations, ageLabel(patient.dob)));
  return (
    // Một dòng: tên dài thì cắt "…", phần "· Chủ hộ, 36 tuổi" luôn giữ nguyên trên cùng dòng
    <span className="member-line">
      <button type="button" className="member-switch" onClick={openMemberPicker} title={patient.fullName}>
        {prefix && <span style={{ textTransform: 'none' }}>{prefix}</span>}
        <b>{patient.fullName}</b>
        <ChevronDown size={14} />
      </button>
      {caption && <span className="member-line__caption">· {caption}</span>}
    </span>
  );
}

export function TopBar({ title, sub, back, onBack, right }) {
  return (
    <div className="topbar">
      {back && <BackButton onClick={onBack} />}
      <div className="topbar__titles">
        <h1 className="topbar__title">{title}</h1>
        {sub && <div className="topbar__sub">{sub}</div>}
      </div>
      {right}
      <ThemeToggle />
    </div>
  );
}

export function Tag({ tone, children }) {
  return <span className={`tag${tone ? ` tag--${tone}` : ''}`}>{children}</span>;
}

export function Avatar({ src, name, size = 40, patient }) {
  const image = src || (patient ? avatarFor(patient) : null);
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {image ? <img src={image} alt="" draggable={false} referrerPolicy="no-referrer" /> : String(name || '?').charAt(0)}
    </span>
  );
}

export function Sheet({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onClick={onClose} role="presentation">
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet__grip" />
        {title && (
          <div className="sheet__head">
            <h2 className="sheet__title">{title}</h2>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Đóng">
              <X size={18} />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

export function MemberPickerSheet({ onClose }) {
  const { patients, patient, owner, relations, selectPatient, go } = useApp();
  return (
    <Sheet title="Chọn thành viên" onClose={onClose}>
      {patients.map((p) => (
        <button
          key={p.id}
          type="button"
          className={`list-row${p.id === patient?.id ? ' is-selected' : ''}`}
          onClick={() => {
            selectPatient(p);
            onClose();
          }}
        >
          <Avatar patient={p} size={40} />
          <div className="list-row__main">
            <div className="list-row__title">{p.fullName}</div>
            <div className="list-row__sub">{[chipLabel(p, owner, relations), ageLabel(p.dob)].filter(Boolean).join(' · ')}</div>
          </div>
        </button>
      ))}
      <button
        type="button"
        className="dashed-btn"
        onClick={() => {
          onClose();
          go('household');
        }}
      >
        + Thêm thành viên
      </button>
    </Sheet>
  );
}

const NAV = [
  { key: 'home', label: 'Trang chủ', icon: House },
  { key: 'booking', label: 'Đặt lịch', icon: CalendarDays },
  { key: 'health', label: 'Hồ sơ', icon: Activity },
  { key: 'connect', label: 'Kết nối', icon: Link2 },
  { key: 'prevention', label: 'Dự phòng', icon: Shield },
];

export function BottomNav({ active, onChange }) {
  return (
    <nav className="bottom-nav" aria-label="Điều hướng chính">
      {NAV.map(({ key, label, icon: Icon }) => (
        <button key={key} type="button" className={`bottom-nav__btn${active === key ? ' is-active' : ''}`} onClick={() => onChange(key)} aria-current={active === key ? 'page' : undefined}>
          <span className="bottom-nav__icon">
            <Icon size={21} strokeWidth={active === key ? 2.2 : 1.8} />
          </span>
          {label}
        </button>
      ))}
    </nav>
  );
}

export function Toast({ message }) {
  if (!message) return null;
  return (
    <div className="toast" role="status">
      {message}
    </div>
  );
}
