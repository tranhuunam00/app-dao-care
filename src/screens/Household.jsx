import React, { useEffect, useState } from 'react';
import { Check, ChevronLeft, MapPin, ShieldCheck } from 'lucide-react';
import { useApp } from '../AppContext';
import { apiService } from '../services/api';
import { Avatar, Sheet, Tag, ThemeToggle } from '../components/ui';
import {
  RELATIONS,
  accessOf,
  currentHousehold,
  findOwner,
  refreshHouseholdCache,
  relationOf,
  saveRelation,
  saveRelationRemote,
} from '../lib/household';
import { ageLabel, isPlaceholderPhone, vnd } from '../lib/format';
import { loadBranches } from '../lib/usePatientData';

const EMPTY = { fullName: '', dob: '', gender: 'FEMALE', relation: 'Mẹ', access: 'VIEW' };
const ENV_CHIPS = ['Nhà nhiều tầng', 'Có người cao tuổi', 'Có trẻ nhỏ', 'Theo dõi bệnh mạn tính', 'Cần hỗ trợ lấy mẫu tại nhà'];
const PAY_METHODS = [
  { key: 'VNPAY', label: 'VNPay' },
  { key: 'MOMO', label: 'MoMo' },
  { key: 'CARD', label: 'Thẻ quốc tế' },
];
const STEP_LABELS = [
  'Bước 1/4 · Thành viên',
  'Bước 2/4 · Chi nhánh & Bác sĩ gia đình',
  'Bước 3/4 · Thông tin sức khỏe hộ',
  'Bước 4/4 · Chọn gói thành viên',
];

/** Onboarding 4 bước: tạo hộ, phân quyền Toàn quyền/Chỉ xem, chọn BSGĐ, môi trường & gói thành viên. */
export default function Household({ onboarding = false }) {
  const { patients, patientsError, relations, setRelations, refreshPatients, selectPatient, finishHousehold, back, logout, toast } = useApp();
  const [step, setStep] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Step 2: Chi nhánh & BSGĐ
  const [branches, setBranches] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [branchId, setBranchId] = useState(() => currentHousehold()?.branchId || '');
  const [doctorId, setDoctorId] = useState(() => currentHousehold()?.primaryDoctorId || '');

  // Step 3: Môi trường & thói quen
  const [envTags, setEnvTags] = useState([]);
  const [envNote, setEnvNote] = useState(() => currentHousehold()?.environmentNote || '');

  // Step 4: Chọn gói thành viên
  const [packages, setPackages] = useState([]);
  const [pkgId, setPkgId] = useState('');
  const [payMethod, setPayMethod] = useState('VNPAY');
  const [regPhone, setRegPhone] = useState('');

  const account = apiService.getStoredAccount();
  const owner = findOwner(patients, relations);
  const mustAddFirst = patients.length === 0;

  useEffect(() => {
    if (!onboarding) return;
    loadBranches()
      .then((list) => {
        setBranches(list);
        setBranchId((prev) => prev || currentHousehold()?.branchId || list[0]?.id || '');
      })
      .catch(() => {});
    apiService
      .getPublicDoctors()
      .then((list) => setDoctors((list || []).filter((d) => d.acceptingFamilies !== false)))
      .catch(() => {});
    apiService
      .getWebsiteCatalog()
      .then((cat) => {
        const list = cat?.packages || [];
        setPackages(list);
        const feat = list.find((p) => p.isFeatured) || list[0];
        if (feat) setPkgId(feat.id);
      })
      .catch(() => {});
  }, [onboarding]);

  useEffect(() => {
    const p = owner?.phone || account?.phone || '';
    if (p && !isPlaceholderPhone(p) && !regPhone) setRegPhone(p);
  }, [owner?.phone, account?.phone, regPhone]);

  const retryLoad = async () => {
    setRetrying(true);
    await refreshPatients().catch((err) => toast?.(err?.message || 'Không tải được hồ sơ gia đình.'));
    setRetrying(false);
  };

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
      await saveRelationRemote(created.id, mustAddFirst ? 'Chủ hộ' : form.relation, form.access).catch(() => {});
      await refreshPatients();
      setAdding(false);
      setForm(EMPTY);
    } catch (err) {
      setError(err.message || 'Không tạo được hồ sơ thành viên.');
    } finally {
      setSaving(false);
    }
  };

  const handleContinue = async () => {
    if (step === 0) {
      if (!patients.length) return setAdding(true);
      if (!onboarding) return back();
      setStep(1);
      return;
    }

    const hh = currentHousehold() || (await refreshHouseholdCache());
    if (step === 1) {
      if (hh?.id && (branchId || doctorId)) {
        setSaving(true);
        try {
          await apiService.updateHousehold(hh.id, {
            branchId: branchId || null,
            primaryDoctorId: doctorId || null,
          });
          await refreshHouseholdCache();
        } catch (err) {
          toast?.(err.message || 'Không lưu được chi nhánh / bác sĩ.');
        } finally {
          setSaving(false);
        }
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      const combined = [...envTags, envNote.trim()].filter(Boolean).join(' · ');
      if (hh?.id && combined) {
        setSaving(true);
        try {
          await apiService.updateHousehold(hh.id, { environmentNote: combined });
          await refreshHouseholdCache();
        } catch {
          /* không chặn bước cuối */
        } finally {
          setSaving(false);
        }
      }
      setStep(3);
      return;
    }

    // Bước 4/4: đăng ký gói (nếu chọn) rồi vào trang chủ
    if (pkgId && pkgId !== 'skip') {
      const phone = regPhone.replace(/\D/g, '');
      if (!/^0\d{9}$/.test(phone)) {
        return toast?.('Nhập số điện thoại 10 số để điều dưỡng xác nhận gói thành viên.');
      }
      setSaving(true);
      try {
        const pickedPkg = packages.find((p) => p.id === pkgId);
        const cap = pickedPkg?.maxMembers || 1;
        await apiService.createPackageRegistration({
          packageId: pkgId,
          doctorId: doctorId || undefined,
          branchId: branchId || undefined,
          householdId: hh?.id || undefined,
          paymentMethod: payMethod,
          memberCount: Math.min(cap, Math.max(1, patients.length)),
          fullName: owner?.fullName || patients[0]?.fullName || 'Chủ hộ D-CARE',
          phone,
          note: `Đăng ký từ Onboarding app (${payMethod})`,
        });
        toast?.('Đã ghi nhận đăng ký gói. Điều dưỡng sẽ liên hệ xác nhận.');
      } catch (err) {
        toast?.(err.message || 'Chưa gửi được đăng ký gói, bạn có thể đăng ký lại sau.');
      } finally {
        setSaving(false);
      }
    }
    selectPatient(owner || patients[0]);
    finishHousehold();
  };

  const filteredDoctors = branchId
    ? doctors.filter((d) => d.assignments?.some((a) => a.branchId === branchId))
    : doctors;
  const doctorOptions = filteredDoctors.length ? filteredDoctors : doctors;
  const progressPct = `${((step + 1) / 4) * 100}%`;

  const goPrev = () => {
    if (step > 0) setStep((s) => s - 1);
    else if (onboarding) logout();
    else back();
  };

  return (
    <div className="screen screen--sticky-cta">
      <div className="progress-head">
        <button type="button" className="icon-btn" onClick={goPrev} aria-label={step === 0 && onboarding ? 'Đăng xuất' : 'Quay lại'}>
          <ChevronLeft size={21} />
        </button>
        <div className="progress-head__mid">
          <div className="progress-head__label">{onboarding ? STEP_LABELS[step] : 'Thành viên hộ gia đình'}</div>
          <div className="progress">
            <span style={{ width: onboarding ? progressPct : '100%' }} />
          </div>
        </div>
        <ThemeToggle />
      </div>

      {step === 0 && (
        <>
          <h1 className="page-title">Tạo hộ gia đình</h1>
          <p className="page-desc">Thêm người thân để một bác sĩ theo dõi cả nhà. Mỗi người có một mã định danh duy nhất toàn hệ thống.</p>

          {patients.map((p) => {
            const rel = relationOf(p, owner, relations);
            const acc = accessOf(p.id);
            const isFull = acc === 'FULL' || rel === 'Chủ hộ';
            return (
              <button key={p.id} type="button" className="member-row" onClick={() => setEditing(p)}>
                <Avatar patient={p} size={44} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="member-row__name">{p.fullName}</div>
                  <div className="member-row__sub">{[rel || 'Chưa chọn quan hệ', ageLabel(p.dob)].filter(Boolean).join(' · ')}</div>
                </div>
                <Tag tone={isFull ? 'green' : ''}>{isFull ? 'Toàn quyền' : 'Chỉ xem'}</Tag>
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
        </>
      )}

      {step === 1 && (
        <>
          <h1 className="page-title">Chọn bác sĩ đồng hành</h1>
          <p className="page-desc">Bác sĩ gia đình nắm bệnh sử toàn hộ và điều phối điều dưỡng chăm sóc tại chi nhánh gần bạn.</p>

          <span className="section-label">Chi nhánh thuận tiện</span>
          {branches.map((b) => (
            <button key={b.id} type="button" className={`list-row${b.id === branchId ? ' is-selected' : ''}`} onClick={() => setBranchId(b.id)}>
              <MapPin size={19} color="var(--teal)" />
              <span className="list-row__main">
                <b className="list-row__title" style={{ display: 'block' }}>{b.name}</b>
                <small className="list-row__sub">{[b.district, b.province].filter(Boolean).join(', ') || 'Đang cập nhật'}</small>
              </span>
            </button>
          ))}

          <span className="section-label">Bác sĩ gia đình phụ trách</span>
          <button type="button" className={`list-row${!doctorId ? ' is-selected' : ''}`} onClick={() => setDoctorId('')}>
            <Avatar name="?" size={40} />
            <span className="list-row__main">
              <b className="list-row__title" style={{ display: 'block' }}>Điều dưỡng tư vấn bác sĩ phù hợp</b>
              <small className="list-row__sub">D-CARE ghép bác sĩ theo độ tuổi & bệnh lý của cả nhà</small>
            </span>
          </button>
          {doctorOptions.map((d) => (
            <button key={d.id} type="button" className={`list-row${d.id === doctorId ? ' is-selected' : ''}`} onClick={() => setDoctorId(d.id)}>
              <Avatar src={d.avatarUrl || '/illustrations/doctor-female.png'} name={d.fullName} size={40} />
              <span className="list-row__main">
                <b className="list-row__title" style={{ display: 'block' }}>{d.fullName}</b>
                <small className="list-row__sub">
                  {[d.specialtyGroup || 'Y học gia đình', d.yearsOfExperience != null ? `${d.yearsOfExperience} năm KN` : null].filter(Boolean).join(' · ')}
                </small>
              </span>
            </button>
          ))}
        </>
      )}

      {step === 2 && (
        <>
          <h1 className="page-title">Đặc điểm hộ gia đình</h1>
          <p className="page-desc">Thông tin giúp bác sĩ lưu ý phòng ngã cho người cao tuổi, bệnh hô hấp trẻ nhỏ và lịch theo dõi tại nhà.</p>

          <span className="section-label">Chọn nhanh đặc điểm</span>
          <div className="pill-chips">
            {ENV_CHIPS.map((c) => {
              const on = envTags.includes(c);
              return (
                <button
                  key={c}
                  type="button"
                  className={`pill-chip${on ? ' is-selected' : ''}`}
                  onClick={() => setEnvTags((prev) => (on ? prev.filter((x) => x !== c) : [...prev, c]))}
                >
                  {on ? '✓ ' : '+ '}{c}
                </button>
              );
            })}
          </div>

          <label className="field" style={{ marginTop: 12 }}>
            <span className="field__label">Ghi chú cho bác sĩ (không bắt buộc)</span>
            <textarea
              className="textarea"
              value={envNote}
              onChange={(e) => setEnvNote(e.target.value)}
              placeholder="Ví dụ: Bà ngoại sống cùng tầng 1, có tiền sử tăng huyết áp, dị ứng Penicillin..."
            />
          </label>
        </>
      )}

      {step === 3 && (
        <>
          <h1 className="page-title">Chọn gói thành viên</h1>
          <p className="page-desc">Một khoản phí mỗi năm để cả nhà có bác sĩ riêng và điều dưỡng điều phối theo dõi liên tục.</p>

          {packages.map((p) => {
            const extra = Math.max(0, patients.length - Math.max(1, p.baseMembers || 1));
            const total = p.priceAmount != null ? p.priceAmount + extra * (p.extraMemberPrice || 0) : null;
            const active = pkgId === p.id;
            return (
              <button key={p.id} type="button" className={`card pkg-card${active ? ' is-selected' : ''}`} onClick={() => setPkgId(p.id)} style={{ textAlign: 'left' }}>
                <div className="card__head">
                  <b>{p.name}</b>
                  {p.badge && <Tag tone="mint">{p.badge}</Tag>}
                </div>
                {p.subtitle && <p className="hint" style={{ margin: '4px 0 8px' }}>{p.subtitle}</p>}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <b style={{ fontSize: 18, color: 'var(--teal)' }}>{total != null ? `${vnd(total)}/năm` : 'Giá theo tư vấn'}</b>
                  <small className="hint">Tối đa {p.maxMembers} thành viên</small>
                </div>
              </button>
            );
          })}

          <button type="button" className={`list-row${pkgId === 'skip' ? ' is-selected' : ''}`} onClick={() => setPkgId('skip')}>
            <ShieldCheck size={19} color="var(--teal)" />
            <span className="list-row__main">
              <b className="list-row__title" style={{ display: 'block' }}>Đăng ký gói sau · Khám theo từng lượt</b>
              <small className="list-row__sub">Bạn vẫn dùng đầy đủ hồ sơ gia đình, đặt lịch và tự sàng lọc.</small>
            </span>
          </button>

          {pkgId && pkgId !== 'skip' && (
            <section className="card">
              <span className="field__label" style={{ display: 'block', marginBottom: 8 }}>Phương thức thanh toán dự kiến</span>
              <div className="pill-chips" style={{ marginBottom: 10 }}>
                {PAY_METHODS.map((m) => (
                  <button key={m.key} type="button" className={`pill-chip${payMethod === m.key ? ' is-selected' : ''}`} onClick={() => setPayMethod(m.key)}>
                    {m.label}
                  </button>
                ))}
              </div>
              <label className="field">
                <span className="field__label">Số điện thoại điều dưỡng liên hệ *</span>
                <input className="input" type="tel" maxLength={10} value={regPhone} onChange={(e) => setRegPhone(e.target.value)} placeholder="09xxxxxxxx" />
              </label>
            </section>
          )}
        </>
      )}

      <div className="sticky-cta">
        <button type="button" className="btn btn--primary btn--block" disabled={saving} onClick={handleContinue}>
          {saving ? 'Đang lưu...' : step === 3 ? (pkgId && pkgId !== 'skip' ? 'Hoàn tất & đăng ký gói' : 'Hoàn tất vào trang chủ') : 'Tiếp tục'}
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
              <div className="form-grid">
                <label className="field">
                  <span className="field__label">Quan hệ với chủ hộ</span>
                  <select className="select" value={form.relation} onChange={(e) => setForm({ ...form, relation: e.target.value })} disabled={saving}>
                    {RELATIONS.filter((r) => r !== 'Chủ hộ').map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span className="field__label">Quyền quản lý</span>
                  <select className="select" value={form.access} onChange={(e) => setForm({ ...form, access: e.target.value })} disabled={saving}>
                    <option value="FULL">Toàn quyền</option>
                    <option value="VIEW">Chỉ xem</option>
                  </select>
                </label>
              </div>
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
          <span className="section-label">Quan hệ với chủ hộ</span>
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
          {relationOf(editing, owner, relations) !== 'Chủ hộ' && (
            <>
              <span className="section-label" style={{ marginTop: 14 }}>Quyền truy cập</span>
              <div className="pill-chips">
                {[
                  ['FULL', 'Toàn quyền'],
                  ['VIEW', 'Chỉ xem'],
                ].map(([code, label]) => (
                  <button
                    key={code}
                    type="button"
                    className={`pill-chip${accessOf(editing.id) === code ? ' is-selected' : ''}`}
                    onClick={() => {
                      saveRelationRemote(editing.id, null, code)
                        .then(() => toast(`Đã đổi quyền sang "${label}".`))
                        .catch((err) => toast(err.message));
                      setEditing(null);
                    }}
                  >
                    {accessOf(editing.id) === code && <Check size={14} />} {label}
                  </button>
                ))}
              </div>
            </>
          )}
        </Sheet>
      )}
    </div>
  );
}
