import React, { useEffect, useMemo, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useApp } from '../AppContext';
import { apiService } from '../services/api';
import { MemberSwitch, TopBar } from './ui';

/**
 * Mục 3.2 – trước khi vào phòng khám từ xa: chọn lý do khám trong danh mục và đồng ý điều khoản.
 * Đồng ý có hiệu lực 24 giờ (BE kiểm tra lại khi mở phòng), đã đồng ý thì vào thẳng.
 */
export default function TelehealthConsentGate({ children }) {
  const { patient, go, toast } = useApp();
  const [state, setState] = useState({ loading: true, valid: false, terms: null, error: '' });
  const [code, setCode] = useState('');
  const [note, setNote] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    apiService
      .getTelehealthConsentStatus(patient.id)
      .then(async (s) => {
        if (s?.valid) return { loading: false, valid: true, terms: null, error: '' };
        const terms = await apiService.getTelehealthTerms();
        return { loading: false, valid: false, terms, error: '' };
      })
      .catch((err) => ({ loading: false, valid: false, terms: null, error: err.message || 'Không tải được điều khoản khám từ xa.' }))
      .then((next) => alive && setState(next));
    return () => {
      alive = false;
    };
  }, [patient.id]);

  const groups = useMemo(() => {
    const map = new Map();
    for (const c of state.terms?.conditions || []) {
      const key = c.groupName || 'Khác';
      map.set(key, [...(map.get(key) || []), c]);
    }
    return [...map.entries()];
  }, [state.terms]);

  if (state.valid) return children;

  const submit = async () => {
    setSaving(true);
    try {
      await apiService.createTelehealthConsent({ patientId: patient.id, conditionCode: code, symptomNote: note.trim() || undefined, agreed: true });
      setState((s) => ({ ...s, valid: true }));
    } catch (err) {
      toast(err.message || 'Chưa lưu được đồng ý. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="screen">
      <TopBar back title="Trước khi khám từ xa" sub={<MemberSwitch />} />
      {state.loading ? (
        <div className="empty">Đang tải...</div>
      ) : state.error ? (
        <div className="empty">{state.error}</div>
      ) : (
        <>
          <section className="card">
            <h3 className="card__title" style={{ marginBottom: 6 }}>Bạn cần bác sĩ tư vấn về</h3>
            {groups.map(([group, items]) => (
              <div key={group} style={{ marginBottom: 8 }}>
                <span className="hint">{group}</span>
                <div className="pill-chips">
                  {items.map((c) => (
                    <button key={c.code} type="button" className={`pill-chip${code === c.code ? ' is-selected' : ''}`} onClick={() => setCode(c.code)}>
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <p className="hint" style={{ margin: '4px 0 8px' }}>
              Không thấy bệnh của bạn? Vui lòng{' '}
              <button type="button" className="link-btn" onClick={() => go('booking')}>đặt lịch khám tại phòng khám</button>.
            </p>
            <textarea
              className="textarea"
              rows={2}
              maxLength={1000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Triệu chứng / điều muốn hỏi bác sĩ (không bắt buộc)"
            />
          </section>

          <section className="card">
            <h3 className="card__title" style={{ marginBottom: 6 }}>
              <ShieldCheck size={18} style={{ verticalAlign: '-3px', marginRight: 6 }} />
              Điều khoản khám từ xa
            </h3>
            <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6 }}>
              {(state.terms?.terms || []).map((t) => (
                <li key={t} className="hint" style={{ color: 'inherit' }}>{t}</li>
              ))}
            </ul>
            <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginTop: 10 }}>
              <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} style={{ marginTop: 3 }} />
              <span>Tôi đã đọc và đồng ý khám từ xa theo các điều khoản trên.</span>
            </label>
          </section>

          <button type="button" className="btn btn--primary" disabled={!code || !agreed || saving} onClick={submit}>
            {saving ? 'Đang lưu...' : 'Đồng ý & gọi bác sĩ'}
          </button>
        </>
      )}
    </div>
  );
}
