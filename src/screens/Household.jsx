import React, { useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useApp } from '../AppContext';
import { apiService } from '../services/api';
import { Avatar, Sheet, Tag, ThemeToggle } from '../components/ui';
import { RELATIONS, findOwner, relationOf, saveRelation, saveRelationRemote } from '../lib/household';
import { ageLabel } from '../lib/format';

const EMPTY = { fullName: '', dob: '', gender: 'FEMALE', relation: 'Mẹ' };

/** Bước 1/4 · Thành viên — tạo hộ gia đình (mỗi người một mã định danh toàn hệ thống). */
export default function Household({ onboarding = false }) {
  const { patients, patientsError, relations, setRelations, refreshPatients, selectPatient, finishHousehold, back, logout, toast } = useApp();
  const [retrying, setRetrying] = useState(false);
  const retryLoad = async () => {
    setRetrying(true);
    await refreshPatients().catch((err) => toast?.(err?.message || 'Không tải được hồ sơ gia đình.'));
    setRetrying(false);
  };
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const account = apiService.getStoredAccount();
  const owner = findOwner(patients, relations);
  const mustAddFirst = patients.length === 0;

  const handleAdd = async (e) => {
    e.preventDefault();
    const phone = account.phone;
    if (!form.fullName.trim()) return setError('Vui lòng nhập họ tên thành viên.');
    if (!form.dob) return setError('Vui lòng nhập ngày sinh để phân biệt các thành viên.');
    if (!phone && !/^0\d{9}$/.test(form.phone || '')) return setError('Số điện thoại gồm 10 chữ số, bắt đầu bằng 0.');
    setSaving(true);
    setError('');
    try {
      const created = await apiService.createPatient({
        fullName: form.fullName.trim(),
        dob: form.dob,
        gender: form.gender,
        phone: phone || form.phone,
        email: phone ? undefined : account.email || undefined,
      });
      setRelations(saveRelation(created.id, mustAddFirst ? 'Chủ hộ' : form.relation));
      await saveRelationRemote(created.id, form.relation).catch(() => {});
      await refreshPatients();
      setAdding(false);
      setForm(EMPTY);
    } catch (err) {
      setError(err.message || 'Không tạo được hồ sơ thành viên.');
    } finally {
      setSaving(false);
    }
  };

  const handleContinue = () => {
    if (!patients.length) return setAdding(true);
    if (onboarding) {
      selectPatient(owner || patients[0]);
      finishHousehold();
    } else {
      back();
    }
  };

  return (
    <div className="screen screen--sticky-cta">
      <div className="progress-head">
        <button type="button" className="icon-btn" onClick={onboarding ? logout : back} aria-label={onboarding ? 'Đăng xuất' : 'Quay lại'}>
          <ChevronLeft size={21} />
        </button>
        <div className="progress-head__mid">
          <div className="progress-head__label">Bước 1/4 · Thành viên</div>
          <div className="progress">
            <span style={{ width: '25%' }} />
          </div>
        </div>
        <ThemeToggle />
      </div>

      <h1 className="page-title">Tạo hộ gia đình</h1>
      <p className="page-desc">Thêm người thân để một bác sĩ theo dõi cả nhà. Mỗi người có một mã định danh duy nhất toàn hệ thống.</p>

      {patients.map((p) => {
        const rel = relationOf(p, owner, relations);
        return (
          <button key={p.id} type="button" className="member-row" onClick={() => setEditing(p)}>
            <Avatar patient={p} size={44} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="member-row__name">{p.fullName}</div>
              <div className="member-row__sub">{[rel || 'Chưa chọn quan hệ', ageLabel(p.dob)].filter(Boolean).join(' · ')}</div>
            </div>
            <Tag tone="green">Toàn quyền</Tag>
          </button>
        );
      })}

      {patientsError && (
        <div className="alert alert--error" role="alert">
          {patientsError}{' '}
          <button type="button" className="link-btn" onClick={retryLoad} disabled={retrying}>
            {retrying ? 'Đang tải...' : 'Thử lại'}
          </button>
        </div>
      )}

      {mustAddFirst && !patientsError && <div className="alert alert--info">Tài khoản chưa có hồ sơ. Hãy tạo hồ sơ chủ hộ trước.</div>}

      <button type="button" className="dashed-btn" onClick={() => setAdding(true)}>
        + Thêm thành viên
      </button>

      <div className="sticky-cta">
        <button type="button" className="btn btn--primary btn--block" onClick={handleContinue}>
          Tiếp tục
        </button>
      </div>

      {adding && (
        <Sheet title={mustAddFirst ? 'Hồ sơ chủ hộ' : 'Thêm thành viên'} onClose={() => !saving && setAdding(false)}>
          <form className="auth-card" onSubmit={handleAdd} noValidate>
            <label className="field">
              <span className="field__label">Họ và tên *</span>
              <input className="input" value={form.fullName} placeholder="Trần Thị Lan" onChange={(e) => setForm({ ...form, fullName: e.target.value })} disabled={saving} />
            </label>
            <div className="form-grid">
              <label className="field">
                <span className="field__label">Ngày sinh *</span>
                <input className="input" type="date" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} disabled={saving} />
              </label>
              <label className="field">
                <span className="field__label">Giới tính</span>
                <select className="select" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} disabled={saving}>
                  <option value="MALE">Nam</option>
                  <option value="FEMALE">Nữ</option>
                  <option value="OTHER">Khác</option>
                </select>
              </label>
            </div>
            {!mustAddFirst && (
              <label className="field">
                <span className="field__label">Quan hệ với chủ hộ</span>
                <select className="select" value={form.relation} onChange={(e) => setForm({ ...form, relation: e.target.value })} disabled={saving}>
                  {RELATIONS.filter((r) => r !== 'Chủ hộ').map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
            )}
            {account.phone ? (
              <p className="hint">Dùng chung số điện thoại {account.phone} của tài khoản.</p>
            ) : (
              <label className="field">
                <span className="field__label">Số điện thoại liên hệ *</span>
                <input className="input" type="tel" maxLength={10} value={form.phone || ''} placeholder="09xxxxxxxx" onChange={(e) => setForm({ ...form, phone: e.target.value })} disabled={saving} />
              </label>
            )}
            {error && <div className="alert alert--error">{error}</div>}
            <button type="submit" className="btn btn--primary btn--block" disabled={saving}>
              {saving ? 'Đang lưu...' : 'Lưu thành viên'}
            </button>
          </form>
        </Sheet>
      )}

      {editing && (
        <Sheet title={editing.fullName} onClose={() => setEditing(null)}>
          <p className="hint">Mã bệnh nhân {editing.patientCode} · dùng chung tại mọi chi nhánh D-CARE.</p>
          <div className="pill-chips">
            {RELATIONS.map((r) => (
              <button
                key={r}
                type="button"
                className={`pill-chip${relationOf(editing, owner, relations) === r ? ' is-selected' : ''}`}
                onClick={() => {
                  setRelations(saveRelation(editing.id, r));
                  saveRelationRemote(editing.id, r).catch((err) => toast(err.message));
                  setEditing(null);
                }}
              >
                {r}
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}
