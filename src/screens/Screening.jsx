import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useApp } from '../AppContext';
import { MemberSwitch, Tag, TopBar } from '../components/ui';
import { LEVEL_TAG, TOOLS, classifyBmi, classifyHomeBp } from '../data/screeningTools';
import { LEVEL_TO_API } from '../lib/care';
import { apiService } from '../services/api';
import { usePatientData } from '../lib/usePatientData';

const resolve = (v, ctx) => (typeof v === 'function' ? v(ctx) : v);

function Slider({ label, unit, value, min, max, step = 1, onChange }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="slider">
      <span className="slider__head">
        {label}
        <b>
          {value} {unit}
        </b>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} style={{ '--pct': `${pct}%` }} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

function ResultBox({ result }) {
  if (!result) return null;
  return (
    <div className="result-box">
      <div className="result-box__head">
        {result.caption}
        <Tag tone={LEVEL_TAG[result.level]?.tone}>{result.label}</Tag>
      </div>
      <div className="result-box__value">{result.value}</div>
      <div className="result-box__note">{result.note}</div>
    </div>
  );
}

function BmiTool({ sex, setSex, onResult, initial }) {
  const [h, setH] = useState(initial.height || 165);
  const [w, setW] = useState(initial.weight || 60);
  const [waist, setWaist] = useState(sex === 'FEMALE' ? 75 : 85);
  const bmi = w / (h / 100) ** 2;
  const cls = classifyBmi(bmi);
  const waistLimit = sex === 'FEMALE' ? 80 : 90;
  const highWaist = waist >= waistLimit;
  const level = highWaist && cls.level === 'low' ? 'mid' : cls.level;
  useEffect(() => {
    onResult({
      caption: 'BMI',
      value: bmi.toFixed(1).replace('.', ','),
      label: cls.label,
      level,
      note: `Vòng eo ${highWaist ? 'từ' : 'dưới'} ngưỡng ${waistLimit} cm${highWaist ? ' – có béo bụng' : ''}.`,
      answers: { sex, height: h, weight: w, waist },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h, w, waist, sex]);
  return (
    <>
      <div className="seg-dark">
        {[
          ['MALE', 'Nam'],
          ['FEMALE', 'Nữ'],
        ].map(([k, l]) => (
          <button key={k} type="button" className={sex === k ? 'is-active' : ''} onClick={() => setSex(k)}>
            {l}
          </button>
        ))}
      </div>
      <Slider label="Chiều cao" unit="cm" value={h} min={90} max={200} onChange={setH} />
      <Slider label="Cân nặng" unit="kg" value={w} min={10} max={150} onChange={setW} />
      <Slider label="Vòng eo" unit="cm" value={waist} min={40} max={150} onChange={setWaist} />
    </>
  );
}

function BpTool({ onResult, initial }) {
  const [sys, setSys] = useState(initial.sys || 125);
  const [dia, setDia] = useState(initial.dia || 80);
  useEffect(() => {
    const c = classifyHomeBp(sys, dia);
    onResult({ caption: 'Huyết áp tại nhà', value: `${sys}/${dia}`, label: c.label, level: c.level, note: c.note, answers: { sys, dia } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sys, dia]);
  return (
    <>
      <Slider label="Tâm thu (số trên)" unit="mmHg" value={sys} min={70} max={220} onChange={setSys} />
      <Slider label="Tâm trương (số dưới)" unit="mmHg" value={dia} min={40} max={140} onChange={setDia} />
      <p className="tool-card__desc" style={{ marginTop: 0 }}>
        Nhập trung bình các lần đo buổi sáng và tối trong 7 ngày.
      </p>
    </>
  );
}

function QuizTool({ tool, ctx, onResult }) {
  const [answers, setAnswers] = useState({});
  const complete = tool.questions.every((q) => answers[q.id] != null);
  useEffect(() => {
    if (!complete) return onResult(null);
    const r = tool.evaluate(answers, ctx);
    onResult({ caption: 'Kết quả', ...r, answers: { sex: ctx.sex, ...answers } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answers, complete]);
  return (
    <div className="q-list">
      {tool.questions.map((q) => (
        <div key={q.id} className="q-item">
          <span className="q-item__label">{resolve(q.label, ctx)}</span>
          <div className="q-options">
            {resolve(q.options, ctx).map((o) => (
              <button key={o.label} type="button" className={answers[q.id] === o.value ? 'is-active' : ''} onClick={() => setAnswers((a) => ({ ...a, [q.id]: o.value }))}>
                {o.label}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function Screening({ params = {} }) {
  const { patient, go, toast } = useApp();
  const { visits } = usePatientData(patient);
  const [toolId, setToolId] = useState(params.tool || '01');
  const [sex, setSex] = useState(patient.gender === 'FEMALE' ? 'FEMALE' : 'MALE');
  const [result, setResult] = useState(null);
  const tabsRef = useRef(null);
  const tool = TOOLS.find((t) => t.id === toolId);
  const ctx = { sex, patient };
  const latest = visits.find((v) => v.height || v.weight || v.bloodPressure) || {};
  const bp = /^(\d+)\/(\d+)/.exec(latest.bloodPressure || '');
  const initial = { height: Number(latest.height) || undefined, weight: Number(latest.weight) || undefined, sys: bp ? Number(bp[1]) : undefined, dia: bp ? Number(bp[2]) : undefined };

  useEffect(() => {
    setResult(null);
    tabsRef.current?.querySelector('.is-active')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [toolId]);

  const save = async () => {
    if (!result) return toast('Hãy trả lời hết các câu hỏi trước.');
    const score = Number(/^([\d.,]+)/.exec(String(result.value || ''))?.[1]?.replace(',', '.'));
    try {
      await apiService.addScreening(patient.id, {
        toolId: tool.id,
        toolName: tool.title,
        score: Number.isFinite(score) ? score : undefined,
        level: LEVEL_TO_API[result.level] || 'LOW',
        summary: [result.label, result.value].filter(Boolean).join(' · ').slice(0, 500),
        answers: result.answers || {},
      });
      toast('Đã lưu kết quả vào hồ sơ · bác sĩ gia đình xem được.');
    } catch (err) {
      toast(err.message);
    }
  };

  return (
    <div className="screen">
      <TopBar back title="Tự sàng lọc" sub={<MemberSwitch prefix="Cho:" suffix={`${TOOLS.length} công cụ`} />} />

      <div className="tool-tabs" ref={tabsRef}>
        {TOOLS.map((t) => (
          <button key={t.id} type="button" className={`tool-tab${t.id === toolId ? ' is-active' : ''}`} onClick={() => setToolId(t.id)}>
            <span className="tool-tab__num">{t.id}</span>
            <span>
              <small>{t.group}</small>
              <b>{t.shortTitle}</b>
            </span>
          </button>
        ))}
      </div>

      <section className="tool-card">
        <div className="tool-card__top">
          <span className="eyebrow">
            Công cụ {tool.id} / {TOOLS.length}
          </span>
          <span className="tool-card__badge">
            {tool.group} · {tool.duration}
          </span>
        </div>
        <h2 className="tool-card__title">{tool.title}</h2>
        <p className="tool-card__desc">{tool.desc}</p>

        {tool.sexOnly && tool.sexOnly !== patient.gender && (
          <div className="disclaimer">
            <AlertTriangle size={18} />
            <span>Công cụ dành cho nữ giới. Bạn có thể đổi thành viên ở phía trên.</span>
          </div>
        )}

        {tool.kind === 'bmi' && <BmiTool key={`${tool.id}-${latest.id || ''}`} sex={sex} setSex={setSex} onResult={setResult} initial={initial} />}
        {tool.kind === 'bp' && <BpTool key={`${tool.id}-${latest.id || ''}`} onResult={setResult} initial={initial} />}
        {tool.kind === 'quiz' && <QuizTool key={`${tool.id}-${sex}`} tool={tool} ctx={ctx} onResult={setResult} />}

        <ResultBox result={result} />

        <button type="button" className="btn btn--ghost-navy btn--block" onClick={save}>
          Lưu kết quả vào hồ sơ
        </button>
        <button type="button" className="btn btn--mint btn--block" onClick={() => go('booking', { need: 'Tầm soát', note: `${tool.title}${result ? `: ${result.label}` : ''}` })}>
          {tool.booking}
        </button>

        <div className="disclaimer">
          <AlertTriangle size={18} />
          <span>
            Kết quả chỉ mang tính tham khảo, <b>không thay thế chẩn đoán của bác sĩ.</b> Nếu ở mức nguy cơ, hãy đặt lịch với bác sĩ gia đình.
          </span>
        </div>
      </section>
    </div>
  );
}
