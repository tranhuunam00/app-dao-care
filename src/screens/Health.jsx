import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, FileText, Pill, Phone, Plus } from 'lucide-react';
import { useApp } from '../AppContext';
import { MemberSwitch, Sheet, Tag, TopBar } from '../components/ui';
import { mergeReadings, useHomeVitals } from '../lib/care';
import { usePatientData } from '../lib/usePatientData';
import { STATUS_TAG, SYSTOLIC_ALERT, bpStatus, parseBp, pulseStatus, spo2Status } from '../lib/health';
import { dayMonth, fullDate } from '../lib/format';
import { vitalRanges } from '../utils/vitals';

const METRICS = [
  { key: 'bp', label: 'Huyết áp', unit: 'mmHg', read: (v) => parseBp(v.bloodPressure)?.sys ?? null, show: (v) => v.bloodPressure, status: (v, dob) => bpStatus(v.bloodPressure, dob) },
  { key: 'glucose', label: 'Đường huyết', unit: 'mmol/L', read: (v) => (v.glucose ? Number(v.glucose) : null), show: (v) => v.glucose, status: () => null },
  { key: 'pulse', label: 'Nhịp tim', unit: 'l/ph', read: (v) => (v.pulse ? Number(v.pulse) : null), show: (v) => v.pulse, status: (v, dob) => pulseStatus(v.pulse, dob) },
  { key: 'spo2', label: 'SpO2', unit: '%', read: (v) => (v.spo2 ? Number(v.spo2) : null), show: (v) => v.spo2, status: (v) => spo2Status(v.spo2) },
];
const RANGES = [
  { value: '7', label: '7 ngày' },
  { value: '30', label: '30 ngày' },
  { value: '90', label: '3 tháng' },
  { value: 'all', label: 'Tất cả' },
];

function threshold(metric, dob) {
  if (metric === 'bp') {
    const r = vitalRanges(dob);
    return r.sys[1] >= 130 ? SYSTOLIC_ALERT : r.sys[1] + 10;
  }
  if (metric === 'pulse') return vitalRanges(dob).pulse[1];
  if (metric === 'spo2') return 95;
  return null;
}

/** Biểu đồ xu hướng có đường ngưỡng (điểm vượt ngưỡng tô đỏ). */
function TrendChart({ points, limit, limitLabel, below }) {
  const W = 320;
  const H = 170;
  const padX = 14;
  const top = 18;
  const bottom = 132;
  if (!points.length) return <div className="empty">Chưa có lần đo nào trong khoảng thời gian này.</div>;
  const vals = points.map((p) => p.v).concat(limit ?? []);
  const min = Math.min(...vals) - 8;
  const max = Math.max(...vals) + 8;
  const y = (v) => bottom - ((v - min) / (max - min)) * (bottom - top);
  const x = (i) => (points.length === 1 ? W / 2 : padX + (i * (W - padX * 2)) / (points.length - 1));
  const isBad = (v) => limit != null && (below ? v < limit : v >= limit);
  const labelIdx = points.length <= 5 ? points.map((_, i) => i) : [0, Math.round((points.length - 1) / 3), Math.round(((points.length - 1) * 2) / 3), points.length - 1];
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Biểu đồ xu hướng">
      {limit != null && (
        <>
          <line x1="0" x2={W} y1={y(limit)} y2={y(limit)} stroke="var(--red)" strokeDasharray="4 4" strokeWidth="1.2" />
          <text x={W - 2} y={y(limit) - 6} textAnchor="end" fontSize="11" fontWeight="700" fill="var(--red)">
            {limitLabel}
          </text>
        </>
      )}
      <polyline points={points.map((p, i) => `${x(i)},${y(p.v)}`).join(' ')} fill="none" stroke="var(--teal)" strokeWidth="2.5" strokeLinejoin="round" />
      {points.map((p, i) => (
        <circle key={i} cx={x(i)} cy={y(p.v)} r="4.5" fill={isBad(p.v) ? 'var(--red)' : 'var(--teal)'} stroke="var(--surface)" strokeWidth="1.5" />
      ))}
      {labelIdx.map((i) => (
        <text key={i} x={x(i)} y={H - 8} textAnchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'} fontSize="11" fill="var(--text-2)">
          {dayMonth(new Date(points[i].at))}
        </text>
      ))}
    </svg>
  );
}

const ENTRY_TYPES = [
  { key: 'BLOOD_PRESSURE', label: 'Huyết áp' },
  { key: 'GLUCOSE', label: 'Đường huyết' },
  { key: 'PULSE', label: 'Nhịp tim' },
  { key: 'SPO2', label: 'SpO2' },
];

/** Nhập chỉ số tự đo tại nhà; vượt ngưỡng 2 lần liên tiếp thì máy chủ báo đỏ cho điều dưỡng. */
function VitalEntrySheet({ onClose, onSave, initialType }) {
  const [type, setType] = useState(initialType);
  const [sys, setSys] = useState('');
  const [dia, setDia] = useState('');
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const isBp = type === 'BLOOD_PRESSURE';
  const valid = isBp ? Number(sys) >= 50 && Number(dia) >= 30 : Number(String(value).replace(',', '.')) > 0;

  const submit = async () => {
    setSaving(true);
    setError('');
    try {
      await onSave(isBp ? { type, systolic: Number(sys), diastolic: Number(dia) } : { type, value: Number(String(value).replace(',', '.')) });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet title="Nhập chỉ số tại nhà" onClose={onClose}>
      <div className="segmented">
        {ENTRY_TYPES.map((t) => (
          <button key={t.key} type="button" className={type === t.key ? 'is-active' : ''} onClick={() => setType(t.key)}>
            {t.label}
          </button>
        ))}
      </div>
      {isBp ? (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <label className="field">
            <span>Tâm thu (số trên)</span>
            <input className="input" inputMode="numeric" value={sys} onChange={(e) => setSys(e.target.value.replace(/\D/g, ''))} placeholder="120" />
          </label>
          <label className="field">
            <span>Tâm trương (số dưới)</span>
            <input className="input" inputMode="numeric" value={dia} onChange={(e) => setDia(e.target.value.replace(/\D/g, ''))} placeholder="80" />
          </label>
        </div>
      ) : (
        <label className="field">
          <span>{type === 'GLUCOSE' ? 'Đường huyết (mmol/L)' : type === 'PULSE' ? 'Nhịp tim (lần/phút)' : 'SpO2 (%)'}</span>
          <input className="input" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder={type === 'GLUCOSE' ? '6,5' : type === 'PULSE' ? '78' : '97'} />
        </label>
      )}
      {error && <p className="hint" style={{ color: 'var(--red)' }}>{error}</p>}
      <button type="button" className="btn btn--primary btn--block" disabled={!valid || saving} onClick={submit}>
        {saving ? 'Đang lưu...' : 'Lưu chỉ số'}
      </button>
      <p className="hint">Chỉ số được gửi tới bác sĩ gia đình. Vượt ngưỡng 2 lần liên tiếp, điều dưỡng sẽ gọi lại trong 15 phút.</p>
    </Sheet>
  );
}

export default function Health() {
  const { patient, go, toast } = useApp();
  const { visits: clinicVisits, loading: visitsLoading, careTeam } = usePatientData(patient);
  const home = useHomeVitals(patient);
  const [entryOpen, setEntryOpen] = useState(false);
  const visits = useMemo(() => mergeReadings(clinicVisits, home.readings), [clinicVisits, home.readings]);
  const loading = visitsLoading || home.loading;
  const redAlert = home.alerts.find((a) => a.level === 'RED' && a.status !== 'RESOLVED');
  const [metric, setMetric] = useState('bp');
  const [range, setRange] = useState('30');
  const def = METRICS.find((m) => m.key === metric);

  const latest = (m) => visits.find((v) => m.read(v) != null);
  const series = useMemo(() => {
    const cutoff = range === 'all' ? 0 : Date.now() - Number(range) * 86400000;
    return visits
      .filter((v) => def.read(v) != null && new Date(v.createdAt).getTime() >= cutoff)
      .slice(0, 14)
      .reverse()
      .map((v) => ({ v: def.read(v), at: v.createdAt }));
  }, [visits, def, range]);

  // Chưa có lần đo trong 30 ngày thì mở rộng ra toàn bộ lịch sử (một lần, khi vừa tải xong)
  const autoRange = useRef(false);
  useEffect(() => {
    if (autoRange.current || loading || !visits.length) return;
    autoRange.current = true;
    const cutoff = Date.now() - 30 * 86400000;
    if (!visits.some((v) => def.read(v) != null && new Date(v.createdAt).getTime() >= cutoff)) setRange('all');
  }, [loading, visits, def]);

  const limit = threshold(metric, patient.dob);
  const bpSeries = visits.filter((v) => parseBp(v.bloodPressure)).slice(0, 2);
  const twiceHigh = !redAlert && bpSeries.length === 2 && bpSeries.every((v) => bpStatus(v.bloodPressure, patient.dob) === 'high');

  const saveVital = async (body) => {
    const res = await home.record(body);
    if (res?.alert) toast('Vượt ngưỡng 2 lần liên tiếp · đã báo điều dưỡng gọi lại trong 15 phút');
    else if (res?.vital?.isAbnormal) toast('Chỉ số vượt ngưỡng. Hãy nghỉ ngơi và đo lại sau 15 phút.');
    else toast('Đã lưu chỉ số');
  };

  const timeline = clinicVisits
    .flatMap((v) => {
      const items = [];
      (v.prescriptions || []).slice(0, 1).forEach((rx) =>
        items.push({ id: `${v.id}-rx`, icon: 'rx', title: `Đơn thuốc · ${rx.name}${v.prescriptions.length > 1 ? ` +${v.prescriptions.length - 1}` : ''}`, sub: `${dayMonth(new Date(v.createdAt))} · ${v.currentDoctor?.fullName || v.branch?.name || ''}`, visit: v }),
      );
      items.push({ id: v.id, icon: 'visit', title: v.diagnosis ? `Khám · ${v.diagnosis}` : v.reason || 'Lượt khám', sub: `${dayMonth(new Date(v.createdAt))} · ${v.branch?.name || 'D-CARE'}`, visit: v });
      return items;
    })
    .slice(0, 4);

  return (
    <div className="screen">
      <TopBar
        title="Hồ sơ sức khỏe"
        sub={<MemberSwitch />}
        right={
          <button type="button" className="icon-btn" aria-label="Nhập chỉ số tại nhà" onClick={() => setEntryOpen(true)}>
            <Plus size={20} />
          </button>
        }
      />

      <div className="vital-grid">
        {METRICS.map((m) => {
          const v = latest(m);
          const st = v ? m.status(v, patient.dob) : null;
          const tag = st ? STATUS_TAG[st] : null;
          return (
            <button key={m.key} type="button" className={`vital-tile${metric === m.key ? ' is-selected' : ''}`} onClick={() => setMetric(m.key)}>
              <div className="vital-tile__head">
                <span>{m.label}</span>
                {tag ? <Tag tone={tag.tone}>{tag.label}</Tag> : loading ? <Tag>...</Tag> : null}
              </div>
              <div className={`vital-tile__value${st === 'high' ? ' is-high' : ''}`}>
                {v ? m.show(v) : '--'}
                <small>{m.unit}</small>
              </div>
            </button>
          );
        })}
      </div>

      <section className="card">
        <div className="card__head">
          <h2 className="card__title">{def.label}</h2>
          <label className="range-select">
            Khoảng
            <select value={range} onChange={(e) => setRange(e.target.value)}>
              {RANGES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {metric === 'glucose' && !series.length ? (
          <div className="empty">
            Chưa có số đo đường huyết.{' '}
            <button type="button" className="link" onClick={() => setEntryOpen(true)}>
              Nhập chỉ số
            </button>
          </div>
        ) : (
          <TrendChart points={series} limit={limit} limitLabel={limit != null ? `Ngưỡng ${limit}` : ''} below={metric === 'spo2'} />
        )}
        {metric === 'bp' && <p className="hint">Biểu đồ dùng huyết áp tâm thu (số trên), gồm số đo tại nhà và tại phòng khám.</p>}
        <button type="button" className="btn btn--outline btn--block btn--sm" style={{ marginTop: 10 }} onClick={() => setEntryOpen(true)}>
          <Plus size={16} /> Nhập {def.label.toLowerCase()} hôm nay
        </button>
      </section>

      {redAlert && (
        <div className="danger-card" role="alert">
          <AlertTriangle size={20} />
          <div style={{ flex: 1 }}>
            <b>{redAlert.status === 'CALLED' ? 'Điều dưỡng đã liên hệ' : 'Cảnh báo đỏ · đã báo nhóm chăm sóc'}</b>
            <span style={{ fontSize: 14 }}>
              {redAlert.message}.{' '}
              {redAlert.status === 'CALLED'
                ? `${redAlert.handledByName || 'Nhóm chăm sóc'} đã gọi lại${redAlert.note ? `: ${redAlert.note}` : ''}.`
                : `${careTeam.nurse?.fullName || 'Điều dưỡng'} sẽ gọi lại trong 15 phút.`}
            </span>
            {careTeam.branch?.hotline && (
              <a className="link" style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }} href={`tel:${careTeam.branch.hotline}`}>
                <Phone size={14} /> Gọi {careTeam.branch.hotline}
              </a>
            )}
          </div>
        </div>
      )}

      {twiceHigh && (
        <div className="danger-card" role="alert">
          <AlertTriangle size={20} />
          <div style={{ flex: 1 }}>
            <b>Vượt ngưỡng 2 lần liên tiếp</b>
            <span style={{ fontSize: 14 }}>
              Huyết áp {bpSeries[0].bloodPressure} và {bpSeries[1].bloodPressure} mmHg. Hãy liên hệ {careTeam.nurse?.fullName || careTeam.doctor?.fullName || 'nhóm chăm sóc'} hoặc đặt lịch khám sớm.
            </span>
            {careTeam.branch?.hotline && (
              <a className="link" style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }} href={`tel:${careTeam.branch.hotline}`}>
                <Phone size={14} /> Gọi {careTeam.branch.hotline}
              </a>
            )}
          </div>
        </div>
      )}

      <section className="card">
        <div className="card__head">
          <h2 className="card__title">Dòng thời gian</h2>
          <button type="button" className="link" onClick={() => go('records')}>
            Tất cả
          </button>
        </div>
        {timeline.length ? (
          timeline.map((t) => (
            <button key={t.id} type="button" className="timeline-row" onClick={() => go('records', { visitId: t.visit.id })}>
              <span className={`timeline-row__icon${t.icon === 'visit' ? ' is-plain' : ''}`}>{t.icon === 'rx' ? <Pill size={18} /> : <FileText size={18} />}</span>
              <span style={{ minWidth: 0 }}>
                <b>{t.title}</b>
                <small>{t.sub}</small>
              </span>
            </button>
          ))
        ) : (
          <div className="empty">{loading ? 'Đang tải...' : 'Chưa có lượt khám nào.'}</div>
        )}
        {clinicVisits[0] && <p className="hint">Lần khám gần nhất: {fullDate(clinicVisits[0].createdAt)}</p>}
      </section>
      {entryOpen && (
        <VitalEntrySheet
          initialType={{ bp: 'BLOOD_PRESSURE', glucose: 'GLUCOSE', pulse: 'PULSE', spo2: 'SPO2' }[metric]}
          onClose={() => setEntryOpen(false)}
          onSave={saveVital}
        />
      )}
    </div>
  );
}
