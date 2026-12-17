import React, { useState } from 'react';
import { LogOut, Users } from 'lucide-react';
import { useApp } from '../AppContext';
import { apiService } from '../services/api';
import { Avatar, MemberSwitch, TopBar } from '../components/ui';
import { isPlaceholderPhone } from '../lib/format';

const fromPatient = (p) => ({
  fullName: p.fullName || '',
  dob: p.dob && p.dob !== '1900-01-01' ? String(p.dob).slice(0, 10) : '',
  gender: p.gender || 'MALE',
  phone: p.phone && !isPlaceholderPhone(p.phone) ? p.phone : '',
  email: p.email || '',
  cccd: p.cccd || '',
  address: p.address || '',
  guardianName: p.guardianName || '',
  guardianPhone: p.guardianPhone || '',
  guardianRelation: p.guardianRelation || '',
});

/** Thông tin cá nhân của thành viên đang xem + tài khoản. */
export default function Profile() {
  const { patient, refreshPatients, selectPatient, go, logout, toast } = useApp();
  const [form, setForm] = useState(() => fromPatient(patient));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [prevId, setPrevId] = useState(patient.id);
  if (prevId !== patient.id) {
    setPrevId(patient.id);
    setForm(fromPatient(patient));
  }
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const incomplete = isPlaceholderPhone(patient.phone) || patient.dob === '1900-01-01';

  const save = async (e) => {
    e.preventDefault();
    if (!form.fullName.trim() || !form.dob || !form.phone.trim()) return setError('Vui lòng nhập họ tên, ngày sinh và số điện thoại.');
    setSaving(true);
    setError('');
    try {
      const updated = await apiService.updatePatient(patient.id, {
        fullName: form.fullName.trim().toUpperCase(),
        dob: form.dob,
        gender: form.gender,
        phone: form.phone.trim(),
        email: form.email.trim() || null,
        cccd: form.cccd.trim() || null,
        address: form.address.trim() || null,
        guardianName: form.guardianName.trim() || null,
        guardianPhone: form.guardianPhone.trim() || null,
        guardianRelation: form.guardianRelation.trim() || null,
      });
      selectPatient(updated);
      await refreshPatients().catch(() => {});
      toast('Đã cập nhật hồ sơ.');
    } catch (err) {
      setError(err.message || 'Không cập nhật được hồ sơ.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="screen">
      <TopBar back title="Thông tin cá nhân" sub={<MemberSwitch />} />

      <div className="list-row">
        <Avatar patient={patient} size={52} />
        <div className="list-row__main">
          <div className="list-row__title">{patient.fullName}</div>
          <div className="list-row__sub">Mã bệnh nhân {patient.patientCode} · dùng tại mọi chi nhánh</div>
        </div>
      </div>

      {incomplete && <div className="alert alert--info">Hồ sơ còn thiếu ngày sinh hoặc số điện thoại. Hãy bổ sung để đặt lịch.</div>}

      <form className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }} onSubmit={save} noValidate>
        <label className="field">
          <span className="field__label">Họ và tên *</span>
          <input className="input" value={form.fullName} onChange={set('fullName')} />
        </label>
        <div className="form-grid">
          <label className="field">
            <span className="field__label">Ngày sinh *</span>
            <input className="input" type="date" value={form.dob} onChange={set('dob')} />
          </label>
          <label className="field">
            <span className="field__label">Giới tính</span>
            <select className="select" value={form.gender} onChange={set('gender')}>
              <option value="MALE">Nam</option>
              <option value="FEMALE">Nữ</option>
              <option value="OTHER">Khác</option>
            </select>
          </label>
        </div>
        <label className="field">
          <span className="field__label">Số điện thoại *</span>
          <input className="input" type="tel" value={form.phone} onChange={set('phone')} />
        </label>
        <label className="field">
          <span className="field__label">Email</span>
          <input className="input" type="email" value={form.email} onChange={set('email')} />
        </label>
        <label className="field">
          <span className="field__label">CCCD</span>
          <input className="input" inputMode="numeric" maxLength={12} value={form.cccd} onChange={set('cccd')} />
        </label>
        <label className="field">
          <span className="field__label">Địa chỉ</span>
          <input className="input" value={form.address} onChange={set('address')} />
        </label>
        <span className="section-label" style={{ marginTop: 4 }}>
          Người giám hộ (trẻ em, người cao tuổi)
        </span>
        <div className="form-grid">
          <label className="field">
            <span className="field__label">Họ tên</span>
            <input className="input" value={form.guardianName} onChange={set('guardianName')} />
          </label>
          <label className="field">
            <span className="field__label">Quan hệ</span>
            <input className="input" value={form.guardianRelation} onChange={set('guardianRelation')} placeholder="Con trai" />
          </label>
        </div>
        <label className="field">
          <span className="field__label">SĐT người giám hộ</span>
          <input className="input" type="tel" value={form.guardianPhone} onChange={set('guardianPhone')} />
        </label>
        {error && <div className="alert alert--error">{error}</div>}
        <button type="submit" className="btn btn--primary btn--block" disabled={saving}>
          {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
        </button>
      </form>

      <button type="button" className="list-row" onClick={() => go('household')}>
        <Users size={20} color="var(--teal)" />
        <span className="list-row__main list-row__title">Quản lý hộ gia đình</span>
      </button>
      <button type="button" className="list-row" onClick={logout}>
        <LogOut size={20} color="var(--red)" />
        <span className="list-row__main list-row__title" style={{ color: 'var(--red)' }}>
          Đăng xuất
        </span>
      </button>
    </div>
  );
}
