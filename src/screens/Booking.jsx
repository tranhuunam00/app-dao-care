import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Check, MapPin, X } from 'lucide-react';
import { useApp } from '../AppContext';
import { apiService } from '../services/api';
import { Avatar, MemberSwitch, Sheet, TopBar } from '../components/ui';
import { loadBranches, usePatientData } from '../lib/usePatientData';
import { isPlaceholderPhone, parseDateKey, shortDay, toDateKey, vnd, WEEKDAY_SHORT } from '../lib/format';

const MODES = [
  { key: 'clinic', code: 'CLINIC', title: 'Phòng khám', sub: 'D-CARE gần nhất', long: 'Tại phòng khám' },
  { key: 'home', code: 'HOME', title: 'Tại nhà', sub: 'Khám / lấy mẫu', long: 'Tại nhà' },
  { key: 'rehab', code: 'REHAB', title: 'Phục hồi', sub: 'Nhà / phòng khám', long: 'Phục hồi chức năng' },
  { key: 'remote', code: 'REMOTE', title: 'Từ xa', sub: 'Chat · gọi · video', long: 'Từ xa' },
];
const NEEDS = ['Khám bệnh', 'Tầm soát', 'Tiêm chủng', 'Bệnh mạn tính'];
const SYMPTOM_CHIPS = ['Sốt', 'Ho, đau họng', 'Đau đầu', 'Huyết áp cao', 'Đau bụng', 'Tái khám', 'Khám định kỳ'];
const STEPS = ['Hình thức', 'Bác sĩ & giờ', 'Triệu chứng', 'Xác nhận'];
const SLOT_MINUTES = 30;
const DAYS_AHEAD = 7;

const toMinutes = (t) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t || ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const toHHMM = (mins) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

const haversineKm = (a, b) => {
  if (!a || b?.latitude == null || b?.longitude == null) return null;
  const R = 6371;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(Number(b.latitude) - a.lat);
  const dLng = rad(Number(b.longitude) - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(Number(b.latitude))) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

/** Khung 30 phút theo giờ mở cửa của chi nhánh (ca khám kết thúc trước giờ đóng cửa). */
function buildSlots(open, close) {
  const o = toMinutes(open);
  const c = toMinutes(close);
  if (o == null || c == null || c - o < SLOT_MINUTES) return [];
  const out = [];
  for (let t = Math.ceil(o / SLOT_MINUTES) * SLOT_MINUTES; t + SLOT_MINUTES <= c; t += SLOT_MINUTES) out.push(toHHMM(t));
  return out;
}

const listedPrice = (srv) => {
  const today = toDateKey();
  const p = (srv.prices || [])
    .filter((x) => x.priceType === 'LISTED' && (!x.effectiveDate || String(x.effectiveDate).slice(0, 10) <= today))
    .sort((a, b) => String(b.effectiveDate || '').localeCompare(String(a.effectiveDate || '')))[0];
  return p ? Number(p.amount) : null;
};

export default function Booking({ params = {}, guest = false, onExit }) {
  const { patient, go, toast } = useApp();
  const { careTeam } = usePatientData(guest ? null : patient);
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState(params.mode || 'clinic');
  const [need, setNeed] = useState(params.need || 'Khám bệnh');
  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState('');
  const [specialties, setSpecialties] = useState([]);
  const [specialtyId, setSpecialtyId] = useState('');
  const [services, setServices] = useState([]);
  const [serviceId, setServiceId] = useState('');
  const [doctors, setDoctors] = useState([]);
  const [doctorId, setDoctorId] = useState('any');
  const [date, setDate] = useState(toDateKey());
  const [time, setTime] = useState('');
  const [busy, setBusy] = useState({});
  const [fullSlots, setFullSlots] = useState(() => new Set());
  const [symptoms, setSymptoms] = useState(params.note || '');
  const [symptomImages, setSymptomImages] = useState([]);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [loc, setLoc] = useState(null);
  const imgRef = useRef(null);
  const [phone, setPhone] = useState(patient?.phone && !isPlaceholderPhone(patient.phone) ? patient.phone : '');
  const [guestName, setGuestName] = useState('');
  const [guestDob, setGuestDob] = useState('');
  const [pickDoctor, setPickDoctor] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(null);
  const doctorTouched = useRef(false);

  useEffect(() => {
    loadBranches()
      .then((list) => {
        setBranches(list);
        setBranchId((prev) => prev || list[0]?.id || '');
      })
      .catch(() => setError('Không tải được danh sách chi nhánh.'));
    apiService.getSpecialties().then((l) => setSpecialties(l || [])).catch(() => {});
    apiService.getServices().then((l) => setServices(l || [])).catch(() => {});
    navigator.geolocation?.getCurrentPosition?.(
      (pos) => setLoc({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => {},
      { maximumAge: 600000, timeout: 4000 },
    );
  }, []);

  // Ưu tiên chi nhánh của nhóm chăm sóc
  useEffect(() => {
    if (careTeam.branch?.id && branches.some((b) => b.id === careTeam.branch.id)) setBranchId(careTeam.branch.id);
  }, [careTeam.branch?.id, branches]);

  useEffect(() => {
    if (!branchId) return;
    apiService
      .getDoctors(specialtyId, branchId)
      .then((list) => {
        const l = list || [];
        setDoctors(l);
        if (!doctorTouched.current) {
          const familyDoctor = l.find((d) => d.id === careTeam.doctor?.id);
          setDoctorId(familyDoctor ? familyDoctor.id : 'any');
        } else if (doctorId !== 'any' && !l.some((d) => d.id === doctorId)) {
          setDoctorId('any');
        }
      })
      .catch(() => setDoctors([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId, specialtyId, careTeam.doctor?.id]);

  const branch = branches.find((b) => b.id === branchId);
  const doctor = doctors.find((d) => d.id === doctorId);
  const branchKm = haversineKm(loc, branch);
  const slots = useMemo(() => buildSlots(branch?.openTime, branch?.closeTime), [branch?.openTime, branch?.closeTime]);

  useEffect(() => {
    if (doctorId === 'any' || !date) return;
    let cancelled = false;
    apiService
      .getDoctorBusySlots(doctorId, date, branchId)
      .then((list) => !cancelled && setBusy((b) => ({ ...b, [`${doctorId}|${date}`]: list })))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [doctorId, date, branchId]);

  const days = useMemo(() => {
    const out = [];
    for (let i = 0; i < DAYS_AHEAD; i++) {
      const d = new Date();
      d.setDate(d.getDate() + i);
      out.push(d);
    }
    return out;
  }, []);

  const slotState = (slot) => {
    if (new Date(`${date}T${slot}:00`) < new Date()) return 'past';
    const taken = fullSlots.has(`${doctorId}|${date}|${slot}`) || (busy[`${doctorId}|${date}`] || []).some((b) => slot >= String(b.startTime).slice(0, 5) && slot < String(b.endTime).slice(0, 5));
    return taken ? 'full' : 'free';
  };

  // Giữ giờ đã chọn nếu còn trống, không thì chọn giờ trống đầu tiên
  useEffect(() => {
    const free = slots.filter((s) => slotState(s) === 'free');
    if (!free.length && date === toDateKey() && days[1]) {
      setDate(toDateKey(days[1]));
      return;
    }
    setTime((t) => (free.includes(t) ? t : free[0] || ''));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slots, date, doctorId, busy, fullSlots]);

  const examServices = services.filter((s) => s.isActive !== false && (!s.category || s.category === 'EXAMINATION') && (!specialtyId || !s.specialtyId || s.specialtyId === specialtyId));
  const modeInfo = MODES.find((m) => m.key === mode);
  const dateObj = parseDateKey(date);

  const validateStep = () => {
    if (step === 0 && !branchId) return 'Vui lòng chọn chi nhánh.';
    if (step === 1 && !time) return 'Ngày này đã hết giờ trống, vui lòng chọn ngày khác.';
    if (step === 2) {
      if (guest && !guestName.trim()) return 'Vui lòng nhập họ tên người khám.';
      if (guest && guestDob && !/^\d{2}\/\d{2}\/\d{4}$/.test(guestDob)) return 'Ngày sinh theo dạng dd/mm/yyyy.';
      if (!/^0\d{9}$/.test(phone.replace(/\D/g, ''))) return 'Số điện thoại liên hệ gồm 10 chữ số.';
      if (!symptoms.trim()) return 'Vui lòng mô tả triệu chứng hoặc lý do khám.';
    }
    return '';
  };

  const next = () => {
    const msg = validateStep();
    setError(msg);
    if (!msg) setStep((s) => s + 1);
  };

  const prev = () => {
    setError('');
    if (step > 0) setStep((s) => s - 1);
    else if (guest) onExit();
    else go('home');
  };

  const submit = async () => {
    setSubmitting(true);
    setError('');
    const [h, m] = time.split(':').map(Number);
    const end = toHHMM(h * 60 + m + SLOT_MINUTES);
    let patientDob;
    if (guest && guestDob) {
      const [d, mo, y] = guestDob.split('/');
      patientDob = `${y}-${mo}-${d}`;
    }
    // Hình thức khám có trường riêng (visitMode); nhu cầu vẫn ghi vào ghi chú cho lễ tân
    const notes = `[${need}] ${symptoms.trim()}`;
    const dto = {
      patientId: guest ? undefined : patient.id,
      branchId,
      doctorId: doctorId !== 'any' ? doctorId : undefined,
      serviceId: serviceId || undefined,
      specialtyId: specialtyId || undefined,
      appointmentDate: date,
      startTime: time,
      endTime: end,
      notes,
      visitMode: modeInfo.code,
      symptomImages: symptomImages.length ? symptomImages : undefined,
      phone: phone.replace(/\D/g, ''),
      patientFullName: guest ? guestName.trim() : undefined,
      patientDob,
    };
    try {
      setCreated(await apiService.createAppointment(dto));
    } catch (err) {
      if (err.status === 409 && dto.doctorId) {
        setFullSlots((s) => new Set(s).add(`${dto.doctorId}|${date}|${time}`));
        setStep(1);
      }
      setError(err.message || 'Không đặt được lịch. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const sub = guest ? <span>Không cần tài khoản</span> : <MemberSwitch prefix="Cho:" relationOnly />;

  const pickSymptomImages = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    if (symptomImages.length + files.length > 6) return toast('Tối đa 6 ảnh triệu chứng.');
    setUploadingImg(true);
    try {
      const urls = [];
      for (const f of files) {
        const res = await apiService.uploadSymptomImage(f);
        if (res?.url) urls.push(res.url);
      }
      if (urls.length) {
        setSymptomImages((prev) => [...prev, ...urls]);
        toast(`Đã tải ${urls.length} ảnh triệu chứng.`);
      }
    } catch (err) {
      toast(err.message || 'Không tải được ảnh lên.');
    } finally {
      setUploadingImg(false);
    }
  };

  if (created) {
    return (
      <div className="screen">
        <TopBar title="Đặt lịch thành công" />
        <div className="ticket">
          <span className="date-block" style={{ background: 'var(--mint-soft)', width: 56, height: 56 }}>
            <Check size={28} color="var(--teal)" />
          </span>
          <div className="ticket__code">{created.appointmentCode}</div>
          <p className="hint">
            {shortDay(dateObj)} · {time} · {branch?.name}. Chi nhánh sẽ gọi xác nhận{mode !== 'clinic' ? ' và hẹn cụ thể hình thức ' + modeInfo.long.toLowerCase() : ''}.
          </p>
        </div>
        <button type="button" className="btn btn--primary btn--block" onClick={() => (guest ? onExit() : go('home'))}>
          {guest ? 'Về trang đăng nhập' : 'Về trang chủ'}
        </button>
      </div>
    );
  }

  return (
    <div className="screen">
      <TopBar back onBack={prev} title="Đặt lịch tư vấn" sub={sub} />

      <div className="stepper" aria-label="Các bước đặt lịch">
        {STEPS.map((s, i) => (
          <span key={s} className={`stepper__item${i < step ? ' is-done' : ''}${i === step ? ' is-active' : ''}`}>
            {s}
          </span>
        ))}
      </div>

      {step <= 1 && (
        <div className="mode-grid">
          {MODES.map((m, i) => (
            <button key={m.key} type="button" className={`mode-card${mode === m.key ? ' is-selected' : ''}`} onClick={() => setMode(m.key)}>
              <span className="mode-card__num">{String(i + 1).padStart(2, '0')}</span>
              <span>
                <b>{m.title}</b>
                <small>{m.sub}</small>
              </span>
            </button>
          ))}
        </div>
      )}

      {step <= 1 && mode === 'home' && (
        <button type="button" className="list-row" onClick={() => go('homeVisit')}>
          <span style={{ flex: 1 }}>
            <b>Lấy máu, siêu âm, thay băng, chăm sóc vết thương, PHCN tại nhà?</b>
            <small className="hint" style={{ display: 'block' }}>Gửi yêu cầu dịch vụ tại nhà – có sàng lọc cấp cứu và đội chăm sóc đến tận nơi.</small>
          </span>
        </button>
      )}

      {step === 0 && (
        <>
          <span className="section-label">Nhu cầu</span>
          <div className="pill-chips">
            {NEEDS.map((n) => (
              <button key={n} type="button" className={`pill-chip${need === n ? ' is-selected' : ''}`} onClick={() => setNeed(n)}>
                {n}
              </button>
            ))}
          </div>
          <span className="section-label">Chi nhánh</span>
          {branches.map((b) => (
            <button key={b.id} type="button" className={`list-row${b.id === branchId ? ' is-selected' : ''}`} onClick={() => setBranchId(b.id)}>
              <MapPin size={20} color="var(--teal)" />
              <span className="list-row__main">
                <span className="list-row__title" style={{ display: 'block' }}>
                  {b.name}
                </span>
                <span className="list-row__sub">
                  {[b.addressDetail, b.district, b.province].filter(Boolean).join(', ') || 'Đang cập nhật địa chỉ'}
                  {b.openTime && b.closeTime ? ` · ${b.openTime.slice(0, 5)}–${b.closeTime.slice(0, 5)}` : ''}
                </span>
              </span>
            </button>
          ))}
        </>
      )}

      {step === 1 && (
        <>
          <div className="doctor-card">
            <Avatar src={doctor?.avatarUrl || '/illustrations/doctor-female.png'} name={doctor?.fullName || '?'} size={50} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="doctor-card__eyebrow">{doctor && doctor.id === careTeam.doctor?.id ? 'Bác sĩ gia đình · Ưu tiên' : 'Bác sĩ khám'}</div>
              <div className="doctor-card__name">{doctor?.fullName || 'Bác sĩ bất kỳ'}</div>
              <div className="doctor-card__meta">
                {[branch?.name, branchKm != null ? `${branchKm.toFixed(1).replace('.', ',')} km` : branch?.district].filter(Boolean).join(' · ')}
              </div>
            </div>
            <button type="button" className="link" onClick={() => setPickDoctor(true)}>
              Đổi
            </button>
          </div>

          <span className="section-label">Ngày</span>
          <div className="day-row" style={{ gridTemplateColumns: 'none', gridAutoFlow: 'column', gridAutoColumns: 'calc((100% - 32px) / 5)', overflowX: 'auto', scrollbarWidth: 'none' }}>
            {days.map((d) => {
              const key = toDateKey(d);
              return (
                <button key={key} type="button" className={`day-btn${key === date ? ' is-selected' : ''}`} onClick={() => setDate(key)}>
                  <small>{WEEKDAY_SHORT[d.getDay()]}</small>
                  <b>{d.getDate()}</b>
                </button>
              );
            })}
          </div>

          <span className="section-label">Giờ trống</span>
          {slots.length === 0 ? (
            <div className="empty">Chi nhánh chưa cập nhật khung giờ làm việc. Vui lòng chọn chi nhánh khác.</div>
          ) : (
            <div className="slot-grid">
              {slots.map((s) => {
                const st = slotState(s);
                return (
                  <button key={s} type="button" className={`slot-btn${time === s ? ' is-selected' : ''}`} disabled={st !== 'free'} onClick={() => setTime(s)} title={st === 'full' ? 'Đã kín' : st === 'past' ? 'Đã qua' : undefined}>
                    {s}
                  </button>
                );
              })}
            </div>
          )}

          <input ref={imgRef} type="file" accept="image/*" multiple hidden onChange={pickSymptomImages} />
          <button type="button" className="dashed-btn" disabled={uploadingImg} onClick={() => imgRef.current?.click()}>
            <Camera size={18} /> {uploadingImg ? 'Đang tải ảnh...' : symptomImages.length ? `Đã chọn ${symptomImages.length} ảnh · Thêm ảnh` : 'Gửi ảnh triệu chứng, chỉ số máy đo'}
          </button>
          {symptomImages.length > 0 && (
            <div className="symptom-thumbs">
              {symptomImages.map((url, idx) => (
                <div key={url} className="symptom-thumb">
                  <img src={url} alt={`Triệu chứng ${idx + 1}`} />
                  <button type="button" aria-label="Xóa ảnh" onClick={() => setSymptomImages((prev) => prev.filter((_, i) => i !== idx))}>
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {step === 2 && (
        <>
          {guest && (
            <>
              <label className="field">
                <span className="field__label">Họ và tên người khám *</span>
                <input className="input" value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Nguyễn Văn A" />
              </label>
              <label className="field">
                <span className="field__label">Ngày sinh (không bắt buộc)</span>
                <input className="input" inputMode="numeric" placeholder="dd/mm/yyyy" maxLength={10} value={guestDob} onChange={(e) => setGuestDob(e.target.value.replace(/[^\d/]/g, ''))} />
              </label>
            </>
          )}
          <span className="section-label">Triệu chứng / lý do khám</span>
          <div className="pill-chips">
            {SYMPTOM_CHIPS.map((c) => (
              <button key={c} type="button" className="pill-chip" onClick={() => setSymptoms((s) => (s.includes(c) ? s : [s.trim(), c].filter(Boolean).join(', ')))}>
                + {c}
              </button>
            ))}
          </div>
          <textarea className="textarea" value={symptoms} onChange={(e) => setSymptoms(e.target.value)} placeholder="Ví dụ: đau đầu 3 ngày, huyết áp đo ở nhà 160/100..." />
          <label className="field">
            <span className="field__label">Chuyên khoa (không bắt buộc)</span>
            <select
              className="select"
              value={specialtyId}
              onChange={(e) => {
                setSpecialtyId(e.target.value);
                setServiceId('');
              }}
            >
              <option value="">Bác sĩ gia đình sắp xếp</option>
              {specialties.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field__label">Dịch vụ khám (không bắt buộc)</span>
            <select className="select" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
              <option value="">Khám và tư vấn chung</option>
              {examServices.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {listedPrice(s) != null ? ` — ${vnd(listedPrice(s))}` : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field__label">Số điện thoại liên hệ *</span>
            <input className="input" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="09xxxxxxxx" />
          </label>
        </>
      )}

      {step === 3 && (
        <div className="card">
          <h2 className="card__title" style={{ marginBottom: 6 }}>
            Lịch hẹn của bạn
          </h2>
          <div className="summary-list">
            {[
              ['Người khám', guest ? guestName : patient.fullName],
              ['Hình thức', modeInfo.long],
              ['Nhu cầu', need],
              ['Chi nhánh', branch?.name],
              ['Bác sĩ', doctor?.fullName || 'Bất kỳ'],
              ['Thời gian', `${shortDay(dateObj)} · ${time}`],
              ['Dịch vụ', services.find((s) => s.id === serviceId)?.name || 'Khám và tư vấn chung'],
              ['Điện thoại', phone],
              ['Triệu chứng', symptoms],
              ...(symptomImages.length ? [['Ảnh đính kèm', `${symptomImages.length} ảnh`]] : []),
            ].map(([k, v]) => (
              <div key={k} className="summary-row">
                <span>{k}</span>
                <b>{v}</b>
              </div>
            ))}
          </div>
          {mode !== 'clinic' && <p className="hint" style={{ marginTop: 8 }}>Điều phối viên sẽ gọi để xác nhận lịch {modeInfo.long.toLowerCase()} trước giờ hẹn.</p>}
        </div>
      )}

      {error && <div className="alert alert--error">{error}</div>}

      {step < 3 ? (
        <button type="button" className="btn btn--primary btn--block" onClick={next}>
          {step === 1 && time ? `Tiếp tục · ${shortDay(dateObj)}, ${time}` : 'Tiếp tục'}
        </button>
      ) : (
        <button type="button" className="btn btn--primary btn--block" onClick={submit} disabled={submitting}>
          {submitting ? 'Đang đặt lịch...' : 'Xác nhận đặt lịch'}
        </button>
      )}

      {pickDoctor && (
        <Sheet title="Chọn bác sĩ" onClose={() => setPickDoctor(false)}>
          <label className="field">
            <span className="field__label">Chi nhánh</span>
            <select className="select" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field__label">Chuyên khoa</span>
            <select className="select" value={specialtyId} onChange={(e) => setSpecialtyId(e.target.value)}>
              <option value="">Tất cả</option>
              {specialties.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          {[{ id: 'any', fullName: 'Bác sĩ bất kỳ', note: 'Lễ tân xếp bác sĩ phù hợp' }, ...doctors].map((d) => (
            <button
              key={d.id}
              type="button"
              className={`list-row${d.id === doctorId ? ' is-selected' : ''}`}
              onClick={() => {
                doctorTouched.current = true;
                setDoctorId(d.id);
                setPickDoctor(false);
              }}
            >
              <Avatar src={d.id === 'any' ? null : d.avatarUrl || '/illustrations/doctor-female.png'} name={d.id === 'any' ? '?' : d.fullName} size={40} />
              <span className="list-row__main">
                <span className="list-row__title" style={{ display: 'block' }}>
                  {d.fullName}
                </span>
                <span className="list-row__sub">{d.note || (d.id === careTeam.doctor?.id ? 'Bác sĩ gia đình' : d.specialty?.name || 'Bác sĩ')}</span>
              </span>
            </button>
          ))}
        </Sheet>
      )}
    </div>
  );
}
