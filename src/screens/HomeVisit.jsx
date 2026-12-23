import React, { useEffect, useState } from 'react';
import { AlertTriangle, House, Phone } from 'lucide-react';
import { useApp } from '../AppContext';
import { apiService } from '../services/api';
import { MemberSwitch, Tag, TopBar } from '../components/ui';
import { loadBranches } from '../lib/usePatientData';
import { isPlaceholderPhone, toDateKey } from '../lib/format';

const STATUS = {
  NEW: ['amber', 'Chờ điều phối'],
  SCHEDULED: ['mint', 'Đã xếp lịch'],
  ON_THE_WAY: ['mint', 'Đội đang đến'],
  ARRIVED: ['mint', 'Đội đã đến'],
  COMPLETED: ['green', 'Hoàn tất'],
  CANCELLED: ['', 'Đã hủy'],
  EMERGENCY_115: ['red', 'Cấp cứu – gọi 115'],
};
const OPEN = ['NEW', 'SCHEDULED'];
const dmy = (d) => (d ? d.split('-').reverse().join('/') : '');

/** Mục 3.1 – người bệnh gửi yêu cầu khám / dịch vụ tại nhà, có sàng lọc cấp cứu trước. */
export default function HomeVisit({ params = {} }) {
  const { patient, toast } = useApp();
  const [options, setOptions] = useState(null);
  const [branches, setBranches] = useState([]);
  const [list, setList] = useState([]);
  const [form, setForm] = useState({
    serviceType: params.serviceType || 'HOME_EXAM',
    branchId: '',
    address: patient.address || '',
    contactPhone: patient.phone && !isPlaceholderPhone(patient.phone) ? patient.phone : '',
    preferredDate: toDateKey(new Date(Date.now() + 86_400_000)),
    preferredTime: '09:00',
    symptoms: '',
  });
  const [flags, setFlags] = useState([]);
  const [noFlags, setNoFlags] = useState(false);
  const [saving, setSaving] = useState(false);
  const [emergency, setEmergency] = useState(null);

  const loadList = () => apiService.getMyHomeVisits(patient.id).then((l) => setList(Array.isArray(l) ? l : [])).catch(() => {});

  useEffect(() => {
    apiService.getHomeVisitOptions().then(setOptions).catch(() => toast('Không tải được danh sách dịch vụ tại nhà.'));
    loadBranches()
      .then((l) => {
        setBranches(l);
        setForm((f) => ({ ...f, branchId: f.branchId || l[0]?.id || '' }));
      })
      .catch(() => {});
    loadList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patient.id]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const toggleFlag = (code) => {
    setNoFlags(false);
    setFlags((prev) => (prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code]));
  };

  const submit = async () => {
    if (!flags.length && !noFlags) return toast('Vui lòng trả lời câu hỏi sàng lọc cấp cứu.');
    if (form.address.trim().length < 5) return toast('Vui lòng nhập địa chỉ cụ thể.');
    if (!form.branchId) return toast('Vui lòng chọn chi nhánh.');
    setSaving(true);
    try {
      const res = await apiService.createHomeVisit({
        patientId: patient.id,
        ...form,
        contactPhone: form.contactPhone.trim() || undefined,
        symptoms: form.symptoms.trim() || undefined,
        redFlags: flags,
      });
      if (res.emergency) setEmergency(res);
      else toast('Đã gửi yêu cầu. Điều phối viên sẽ gọi xác nhận lịch.');
      setFlags([]);
      setNoFlags(false);
      loadList();
    } catch (err) {
      toast(err.message || 'Chưa gửi được yêu cầu.');
    } finally {
      setSaving(false);
    }
  };

  const cancel = async (v) => {
    const reason = window.prompt('Lý do hủy yêu cầu?');
    if (!reason?.trim()) return;
    try {
      await apiService.cancelHomeVisit(v.id, reason.trim());
      toast('Đã hủy yêu cầu.');
      loadList();
    } catch (err) {
      toast(err.message || 'Chưa hủy được.');
    }
  };

  return (
    <div className="screen">
      <TopBar back title="Khám & dịch vụ tại nhà" sub={<MemberSwitch />} />

      {emergency && (
        <section className="card" style={{ borderColor: 'var(--red)', background: 'var(--red-soft)' }}>
          <h3 className="card__title" style={{ color: 'var(--red)' }}>
            <AlertTriangle size={18} style={{ verticalAlign: '-3px', marginRight: 6 }} />
            Có dấu hiệu cấp cứu
          </h3>
          <p style={{ margin: '6px 0 10px' }}>{emergency.message}</p>
          <a className="btn btn--danger" href={`tel:${emergency.emergencyPhone}`} style={{ display: 'flex', justifyContent: 'center', gap: 8 }}>
            <Phone size={18} /> Gọi {emergency.emergencyPhone} ngay
          </a>
        </section>
      )}

      {list.length > 0 && (
        <section className="card">
          <h3 className="card__title" style={{ marginBottom: 6 }}>Yêu cầu của bạn</h3>
          {list.slice(0, 10).map((v) => {
            const [tone, label] = STATUS[v.status] || [];
            return (
              <div key={v.id} className="timeline-row">
                <span className="timeline-row__icon"><House size={18} /></span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b>{v.serviceLabel}</b>
                  <small>
                    {v.scheduledDate ? `${v.scheduledTime} ${dmy(v.scheduledDate)}` : v.preferredDate ? `Mong muốn ${v.preferredTime || ''} ${dmy(v.preferredDate)}` : v.code}
                    {v.leadStaffName ? ` · ${v.leadStaffName}` : ''}
                    {v.sessionNo ? ` · buổi ${v.sessionNo}` : ''}
                  </small>
                  {OPEN.includes(v.status) && (
                    <button type="button" className="link-btn" style={{ display: 'block', marginTop: 4 }} onClick={() => cancel(v)}>Hủy yêu cầu</button>
                  )}
                </span>
                <Tag tone={tone}>{label}</Tag>
              </div>
            );
          })}
        </section>
      )}

      {options && (
        <>
          <section className="card">
            <h3 className="card__title" style={{ marginBottom: 6 }}>Bạn cần dịch vụ</h3>
            <div className="pill-chips">
              {options.services.map((s) => (
                <button key={s.code} type="button" className={`pill-chip${form.serviceType === s.code ? ' is-selected' : ''}`} onClick={() => setForm((f) => ({ ...f, serviceType: s.code }))}>
                  {s.label}
                </button>
              ))}
            </div>
          </section>

          <section className="card">
            <h3 className="card__title" style={{ marginBottom: 6 }}>Người bệnh có dấu hiệu nào sau đây không?</h3>
            <p className="hint" style={{ margin: '0 0 6px' }}>Nếu có, hãy gọi {options.emergencyPhone} – khám tại nhà không phù hợp với tình huống cấp cứu.</p>
            {options.redFlags.map((f) => (
              <label key={f.code} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '4px 0' }}>
                <input type="checkbox" checked={flags.includes(f.code)} onChange={() => toggleFlag(f.code)} style={{ marginTop: 3 }} />
                <span>{f.label}</span>
              </label>
            ))}
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', paddingTop: 6, fontWeight: 600 }}>
              <input type="checkbox" checked={noFlags} onChange={(e) => (setNoFlags(e.target.checked), e.target.checked && setFlags([]))} />
              Không có dấu hiệu nào ở trên
            </label>
          </section>

          <section className="card" style={{ display: 'grid', gap: 8 }}>
            <h3 className="card__title">Địa chỉ & thời gian</h3>
            <select className="select" value={form.branchId} onChange={set('branchId')}>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            <input className="input" value={form.address} onChange={set('address')} placeholder="Số nhà, đường, phường/xã, quận/huyện" maxLength={500} />
            <input className="input" inputMode="tel" value={form.contactPhone} onChange={set('contactPhone')} placeholder="Số điện thoại liên hệ" />
            <div style={{ display: 'flex', gap: 8 }}>
              <input className="input" type="date" min={toDateKey(new Date())} value={form.preferredDate} onChange={set('preferredDate')} />
              <input className="input" type="time" step={900} value={form.preferredTime} onChange={set('preferredTime')} />
            </div>
            <textarea className="textarea" rows={3} maxLength={2000} value={form.symptoms} onChange={set('symptoms')} placeholder="Tình trạng hiện tại, vết thương, chỉ định của bác sĩ…" />
          </section>

          <button type="button" className="btn btn--primary" disabled={saving} onClick={submit}>
            {saving ? 'Đang gửi...' : 'Gửi yêu cầu tại nhà'}
          </button>
        </>
      )}
    </div>
  );
}
