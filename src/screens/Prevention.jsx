import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpen } from 'lucide-react';
import { useApp } from '../AppContext';
import { MemberSwitch, Sheet, Tag, TopBar } from '../components/ui';
import { SCREENINGS, VACCINES } from '../data/prevention';
import { TOOLS, LEVEL_TAG } from '../data/screeningTools';
import { declaredFromServer, screeningResultsFromServer } from '../lib/care';
import { apiService } from '../services/api';
import { dayMonth, fullDate, toDateKey } from '../lib/format';
import { ageInYears } from '../utils/vitals';

const SOON_DAYS = 30;

const addMonths = (date, months) => {
  const d = new Date(date);
  d.setMonth(d.getMonth() + Math.floor(months));
  d.setDate(d.getDate() + Math.round((months % 1) * 30));
  return d;
};

/** Lịch mũi tiêm áp dụng cho thành viên + trạng thái theo các mũi đã khai báo. */
function vaccinePlan(patient, declared) {
  if (!patient.dob) return [];
  const dob = new Date(patient.dob);
  const age = ageInYears(patient.dob) ?? 0;
  const ageMonths = (Date.now() - dob.getTime()) / (30.44 * 86400000);
  const today = new Date();
  return VACCINES.filter((v) => {
    if (v.child) return age < 6;
    if (v.minAgeMonths != null) return ageMonths >= v.minAgeMonths;
    return age >= (v.minAge ?? 0) && (v.maxAge == null || age <= v.maxAge);
  })
    .map((v) => {
      const dates = (declared[v.id] || []).slice().sort();
      const last = dates[dates.length - 1];
      let due;
      if (v.child) due = addMonths(dob, v.ageMonths);
      else if (v.repeatYears && last) due = addMonths(new Date(last), v.repeatYears * 12);
      else due = today;
      const done = v.child || !v.repeatYears ? Boolean(last) : last && due > today;
      const days = Math.round((due - today) / 86400000);
      const status = done ? 'done' : days < 0 ? 'missing' : days <= SOON_DAYS ? 'soon' : 'later';
      return { ...v, due, days, status, last };
    })
    .sort((a, b) => ({ missing: 0, soon: 1, later: 2, done: 3 }[a.status] - { missing: 0, soon: 1, later: 2, done: 3 }[b.status] || a.due - b.due));
}

const STATUS = {
  missing: { label: 'Quá hạn', tone: 'red' },
  soon: { label: 'Sắp tới', tone: 'amber' },
  later: { label: 'Sau này', tone: '' },
  done: { label: 'Đã tiêm', tone: 'green' },
};

export default function Prevention() {
  const { patient, go, toast } = useApp();
  const [tab, setTab] = useState('vaccine');
  const [declared, setDeclared] = useState({});
  const [results, setResults] = useState({});
  const [saving, setSaving] = useState(false);
  const [community, setCommunity] = useState([]);
  const [communityLoading, setCommunityLoading] = useState(true);

  // Sổ tiêm & kết quả sàng lọc lưu trên máy chủ: bác sĩ gia đình cùng xem được
  const load = useCallback(async () => {
    const [vax, screens] = await Promise.all([
      apiService.getVaccinations(patient.id).catch(() => []),
      apiService.getScreenings(patient.id).catch(() => []),
    ]);
    setDeclared(declaredFromServer(vax));
    setResults(screeningResultsFromServer(screens));
  }, [patient.id]);
  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);
  useEffect(() => {
    let cancelled = false;
    apiService
      .getWebsiteContents({ kind: 'ARTICLE' })
      .then((list) => {
        if (cancelled) return;
        setCommunity(
          Array.isArray(list)
            ? list.map((c) => ({
                id: c.slug || c.id,
                topic: c.filterTopic || c.topic || 'Sức khỏe',
                minutes: c.readingMinutes || 5,
                title: c.title,
              }))
            : [],
        );
      })
      .catch(() => {
        if (!cancelled) setCommunity([]);
      })
      .finally(() => {
        if (!cancelled) setCommunityLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const [declaring, setDeclaring] = useState(false);
  const [form, setForm] = useState({ id: '', date: toDateKey() });
  const age = ageInYears(patient.dob);

  const plan = useMemo(() => vaccinePlan(patient, declared), [patient, declared]);
  const done = plan.filter((p) => p.status === 'done').length;
  const missing = plan.filter((p) => p.status === 'missing').length;
  const visible = plan.filter((p) => p.status !== 'later').slice(0, 12);

  const screenings = SCREENINGS.filter((s) => (s.sex ? s.sex === patient.gender : true) && (age == null || ((s.minAge == null || age >= s.minAge) && (s.maxAge == null || age <= s.maxAge))));

  const saveDeclare = async (e) => {
    e.preventDefault();
    if (!form.id) return toast('Chọn mũi tiêm cần khai báo.');
    const vaccine = VACCINES.find((v) => v.id === form.id);
    const dose = Number(/(\d+)\s*$/.exec(form.id)?.[1]) || 1;
    setSaving(true);
    try {
      await apiService.addVaccination(patient.id, {
        vaccineCode: form.id,
        vaccineName: vaccine ? `${vaccine.name} · ${vaccine.dose}` : form.id,
        doseNo: dose,
        administeredAt: form.date,
      });
      await load();
      setDeclaring(false);
      toast('Đã lưu mũi tiêm vào sổ của thành viên.');
    } catch (err) {
      toast(err.message);
    } finally {
      setSaving(false);
    }
  };

  const book = (note) => go('booking', { need: 'Tiêm chủng', note });

  return (
    <div className="screen">
      <TopBar title="Dự phòng chủ động" sub={<MemberSwitch />} />

      <div className="segmented" role="tablist">
        {[
          ['vaccine', 'Tiêm chủng'],
          ['screen', 'Tầm soát'],
          ['community', 'Cộng đồng'],
        ].map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'is-active' : ''} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </div>

      {tab === 'vaccine' &&
        (!patient.dob ? (
          <div className="alert alert--info">Cập nhật ngày sinh trong hồ sơ để xem lịch tiêm phù hợp với tuổi.</div>
        ) : (
          <>
            <div className="vax-summary">
              <div className="vax-done">
                <small>Đã tiêm</small>
                <b>
                  {done}
                  <span>/{plan.length} mũi</span>
                </b>
                <div className="dose-bar">
                  <span style={{ width: plan.length ? `${(done / plan.length) * 100}%` : 0 }} />
                </div>
              </div>
              <div className="vax-due">
                <small>Quá hạn</small>
                <b>
                  {missing} <span>mũi</span>
                </b>
                <p>Theo phác đồ Bộ Y tế / WHO</p>
              </div>
            </div>

            {visible.map((v) => (
              <div key={v.id} className="vax-row">
                <Tag tone={STATUS[v.status].tone}>{STATUS[v.status].label}</Tag>
                <div className="vax-row__main">
                  <b>
                    {v.name} · {v.dose}
                  </b>
                  <small>
                    {v.status === 'done'
                      ? `Đã tiêm ${fullDate(v.last)}`
                      : v.child
                        ? `${v.status === 'missing' ? 'Đến hạn từ' : 'Đến hạn'} ${dayMonth(v.due)}${v.due.getFullYear() !== new Date().getFullYear() ? `/${v.due.getFullYear()}` : ''}`
                        : v.repeatYears === 1
                          ? 'Nên tiêm mỗi năm'
                          : v.last
                            ? `Nhắc lại ${fullDate(v.due)}`
                            : 'Nên tiêm nếu chưa tiêm'}
                  </small>
                </div>
                {v.status === 'done' ? (
                  v.repeatYears ? <span className="vax-row__aside">Nhắc lại {fullDate(v.due)}</span> : null
                ) : v.status === 'soon' && v.days > 7 && v.repeatYears ? (
                  <span className="vax-row__aside">Nhắc trước 7 ngày</span>
                ) : (
                  <button type="button" className="btn btn--primary btn--sm" onClick={() => book(`Tiêm ${v.name} ${v.dose}`)}>
                    Đặt lịch
                  </button>
                )}
              </div>
            ))}

            <button
              type="button"
              className="dashed-btn"
              onClick={() => {
                setForm({ id: plan.find((p) => p.status !== 'done')?.id || plan[0]?.id || '', date: toDateKey() });
                setDeclaring(true);
              }}
            >
              + Khai báo mũi tiêm ngoài D-CARE
            </button>
            <p className="hint">Lịch tham khảo theo Tiêm chủng mở rộng (Bộ Y tế) và khuyến nghị WHO. Mũi đã tiêm nơi khác hãy khai báo để app nhắc đúng.</p>
          </>
        ))}

      {tab === 'screen' && (
        <>
          {screenings.map((s) => {
            const tool = TOOLS.find((t) => t.id === s.tool);
            const last = tool && results[tool.id];
            return (
              <div key={s.id} className="vax-row">
                <div className="vax-row__main">
                  <b>{s.name}</b>
                  <small>{s.note}</small>
                  {last && (
                    <div style={{ marginTop: 4 }}>
                      <Tag tone={LEVEL_TAG[last.level]?.tone}>
                        {last.label} · {fullDate(last.at)}
                      </Tag>
                    </div>
                  )}
                </div>
                {tool ? (
                  <button type="button" className="btn btn--outline btn--sm" onClick={() => go('screening', { tool: tool.id })}>
                    Tự sàng lọc
                  </button>
                ) : (
                  <button type="button" className="btn btn--primary btn--sm" onClick={() => go('booking', { need: 'Tầm soát', note: `Tầm soát ${s.name.toLowerCase()}` })}>
                    Đặt lịch
                  </button>
                )}
              </div>
            );
          })}
          <p className="hint">Khuyến nghị cho người nguy cơ trung bình. Bác sĩ gia đình điều chỉnh theo tiền sử của từng người.</p>
        </>
      )}

      {tab === 'community' && (
        <>
          {communityLoading && <div className="empty">Đang tải bài viết sức khỏe...</div>}
          {!communityLoading && community.length === 0 && <div className="empty">Chưa có bài viết sức khỏe cộng đồng.</div>}
          {community.map((a) => (
            <button key={a.id} type="button" className="article-row" onClick={() => go('library', { article: a.id })}>
              <span className="article-row__thumb">
                <BookOpen size={22} />
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span className="article-row__cat">
                  {a.topic} · {a.minutes} phút
                </span>
                <span className="article-row__title" style={{ display: 'block' }}>
                  {a.title}
                </span>
              </span>
              <ArrowRight size={18} color="var(--teal)" />
            </button>
          ))}
        </>
      )}

      {declaring && (
        <Sheet title="Khai báo mũi tiêm" onClose={() => setDeclaring(false)}>
          <form className="auth-card" onSubmit={saveDeclare}>
            <label className="field">
              <span className="field__label">Mũi tiêm</span>
              <select className="select" value={form.id} onChange={(e) => setForm({ ...form, id: e.target.value })}>
                {plan.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} · {v.dose}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field__label">Ngày tiêm</span>
              <input className="input" type="date" max={toDateKey()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </label>
            <p className="hint">Mũi tiêm sẽ được lưu vào sổ tiêm chủng trên hệ thống D-CARE để bác sĩ gia đình cùng theo dõi.</p>
            <button type="submit" className="btn btn--primary btn--block" disabled={saving}>
              Lưu mũi tiêm
            </button>
          </form>
        </Sheet>
      )}
    </div>
  );
}
