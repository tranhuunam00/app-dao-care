import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { ChevronRight, FileDown, FileText, Pill } from 'lucide-react';
import { useApp } from '../AppContext';
import { apiService } from '../services/api';
import { MemberSwitch, Sheet, Tag, TopBar } from '../components/ui';
import { usePatientData } from '../lib/usePatientData';
import VisitRating from '../components/VisitRating';
import { fullDate } from '../lib/format';
import { vitalRanges } from '../utils/vitals';

// Nhóm kết quả theo loại dịch vụ (khám → xét nghiệm → hình ảnh → thủ thuật/khác)
const RESULT_GROUPS = [
  { key: 'exam', label: 'Khám lâm sàng', match: (c) => c === 'EXAMINATION' },
  { key: 'lab', label: 'Xét nghiệm', match: (c) => c === 'LAB_TEST' },
  { key: 'imaging', label: 'Chẩn đoán hình ảnh', match: (c) => c === 'IMAGING' },
  { key: 'other', label: 'Thủ thuật & thăm dò chức năng', match: (c) => !['EXAMINATION', 'LAB_TEST', 'IMAGING'].includes(c) },
];
const FILTERS = [
  ['all', 'Tất cả'],
  ['meds', 'Đơn thuốc'],
  ['vitals', 'Chỉ số'],
];

// Mở phiếu kết quả PDF: xin link tạm ngay lúc bấm (link hết hạn sau 5 phút, không lưu lại).
// Web: mở sẵn tab trống trong lúc bấm để trình duyệt không chặn popup; app: mở bằng trình duyệt hệ thống.
/** Mở link tạm ở tab mới (web) hoặc trình duyệt hệ thống (app). Tab mở trước để không bị chặn popup. */
async function openSignedLink(getLink) {
  const native = Capacitor.isNativePlatform();
  const tab = native ? null : window.open('', '_blank');
  try {
    const link = await getLink();
    if (tab) tab.location.href = link.url;
    else window.open(link.url, '_blank');
  } catch (err) {
    tab?.close();
    throw err;
  }
}

function ReportPdfButton({ visitId, itemId }) {
  const [state, setState] = useState('idle');
  const open = async () => {
    setState('loading');
    try {
      await openSignedLink(() => apiService.getReportPdfLink(visitId, itemId));
      setState('idle');
    } catch {
      setState('error');
    }
  };
  return (
    <>
      <button type="button" className="btn btn--outline btn--block result-item__pdf" disabled={state === 'loading'} onClick={open}>
        <FileDown size={18} /> {state === 'loading' ? 'Đang mở phiếu...' : 'Xem phiếu kết quả'}
      </button>
      {state === 'error' && <small className="result-item__error">Chưa mở được phiếu, vui lòng thử lại.</small>}
    </>
  );
}

/** Tệp kết quả (PDF/ảnh) phòng khám đính kèm vào dịch vụ */
function ResultFiles({ visitId, itemId, files }) {
  const [busy, setBusy] = useState(null);
  const [failed, setFailed] = useState(false);
  const open = async (f) => {
    setBusy(f.id);
    setFailed(false);
    try {
      await openSignedLink(() => apiService.getResultFileLink(visitId, itemId, f.id));
    } catch {
      setFailed(true);
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="result-item__files">
      {files.map((f) => (
        <button key={f.id} type="button" className="btn btn--outline btn--block result-item__pdf" disabled={busy === f.id} onClick={() => open(f)}>
          <FileDown size={18} /> {busy === f.id ? 'Đang mở...' : f.fileName}
        </button>
      ))}
      {failed && <small className="result-item__error">Chưa mở được tệp, vui lòng thử lại.</small>}
    </div>
  );
}

function VisitSheet({ visit, dob, patientId, onClose }) {
  const [order, setOrder] = useState(undefined);
  useEffect(() => {
    let cancelled = false;
    apiService.getVisitOrder(visit.id).then((o) => !cancelled && setOrder(o));
    return () => {
      cancelled = true;
    };
  }, [visit.id]);
  const items = (order?.items || []).filter((i) => i.status !== 'CANCELLED');
  const r = vitalRanges(dob, new Date(visit.createdAt));
  const vitals = [
    ['Huyết áp', visit.bloodPressure, 'mmHg', r.bpLabel],
    ['Nhịp tim', visit.pulse, 'l/ph', r.pulseLabel],
    ['Nhiệt độ', visit.temperature, '°C', '36,1 – 37,5'],
    ['SpO2', visit.spo2, '%', '≥ 95'],
    ['Cân nặng', visit.weight, 'kg', ''],
    ['Chiều cao', visit.height, 'cm', ''],
  ].filter(([, v]) => v != null && v !== '');

  return (
    <Sheet title={visit.reason || 'Lượt khám'} onClose={onClose}>
      <span className="hint">
        {fullDate(visit.createdAt)} · {visit.branch?.name || 'D-CARE'} · #{visit.visitCode}
      </span>
      <section className="card summary-list">
        <div className="summary-row">
          <span>Bác sĩ</span>
          <b>{visit.currentDoctor?.fullName || 'Chưa phân công'}</b>
        </div>
        <div className="summary-row">
          <span>Chẩn đoán</span>
          <b>{visit.diagnosis || 'Chưa có chẩn đoán'}</b>
        </div>
        <div className="summary-row">
          <span>Lời dặn</span>
          <b>{visit.advice || '—'}</b>
        </div>
      </section>

      {vitals.length > 0 && (
        <section className="card">
          <h3 className="card__title" style={{ marginBottom: 6 }}>
            Chỉ số đo được
          </h3>
          <div className="summary-list">
            {vitals.map(([label, value, unit, ref]) => (
              <div key={label} className="summary-row">
                <span>
                  {label}
                  {ref && <small style={{ display: 'block', fontSize: 12 }}>Tham khảo {ref}</small>}
                </span>
                <b>
                  {value} {unit}
                </b>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card">
        <h3 className="card__title" style={{ marginBottom: 6 }}>
          Kết quả dịch vụ
        </h3>
        {order === undefined ? (
          <div className="empty">Đang tải...</div>
        ) : items.length ? (
          RESULT_GROUPS.map((g) => {
            const list = items.filter((i) => g.match(i.service?.category));
            if (!list.length) return null;
            return (
              <div key={g.key} style={{ marginTop: 8 }}>
                <span className="section-label">{g.label}</span>
                {list.map((i) => {
                  const has = i.status === 'COMPLETED' && i.resultStatus === 'COMPLETED';
                  return (
                    // Kết quả dài (CĐHA, khám) xếp dọc: tên dịch vụ ở trên, nội dung giữ xuống dòng ở dưới
                    <div key={i.id} className="result-item">
                      <div className="result-item__head">
                        <b>{i.service?.name || 'Dịch vụ'}</b>
                        {!has && <Tag tone="amber">Chưa có kết quả</Tag>}
                      </div>
                      {has && i.performedByName && <small className="result-item__by">Thực hiện: {i.performedByName}</small>}
                      {has && <p className="result-item__notes">{i.resultNotes || 'Đã thực hiện'}</p>}
                      {has && i.hasReportPdf && <ReportPdfButton visitId={visit.id} itemId={i.id} />}
                      {has && i.resultFiles?.length > 0 && <ResultFiles visitId={visit.id} itemId={i.id} files={i.resultFiles} />}
                    </div>
                  );
                })}
              </div>
            );
          })
        ) : (
          <div className="empty">Không có dịch vụ chỉ định.</div>
        )}
      </section>

      <section className="card">
        <h3 className="card__title" style={{ marginBottom: 6 }}>
          Đơn thuốc
        </h3>
        {visit.prescriptions?.length ? (
          visit.prescriptions.map((m, i) => (
            <div key={i} className="timeline-row">
              <span className="timeline-row__icon">
                <Pill size={18} />
              </span>
              <span style={{ flex: 1 }}>
                <b>{m.name}</b>
                <small>{m.instruction}</small>
              </span>
              <span className="hint">{m.quantity}</span>
            </div>
          ))
        ) : (
          <div className="empty">Không kê đơn thuốc.</div>
        )}
      </section>

      {visit.status === 'COMPLETED' && <VisitRating patientId={patientId} visitId={visit.id} />}
    </Sheet>
  );
}

/** Kết quả khám — toàn bộ lượt khám của thành viên. */
export default function Records({ params = {} }) {
  const { patient } = useApp();
  const { visits, loading } = usePatientData(patient);
  const [filter, setFilter] = useState('all');
  const [selectedId, setSelectedId] = useState(params.visitId || null);
  const selected = visits.find((v) => v.id === selectedId);
  const list = visits.filter((v) => (filter === 'meds' ? v.prescriptions?.length : filter === 'vitals' ? v.bloodPressure || v.pulse || v.spo2 : true));

  return (
    <div className="screen">
      <TopBar back title="Kết quả khám" sub={<MemberSwitch />} />
      <div className="segmented" role="tablist">
        {FILTERS.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={filter === k} className={filter === k ? 'is-active' : ''} onClick={() => setFilter(k)}>
            {l}
          </button>
        ))}
      </div>
      {loading ? (
        <div className="empty">Đang tải lịch sử khám...</div>
      ) : list.length ? (
        list.map((v) => (
          <button key={v.id} type="button" className="article-row" onClick={() => setSelectedId(v.id)}>
            <span className="article-row__thumb">{v.prescriptions?.length ? <Pill size={22} /> : <FileText size={22} />}</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="article-row__cat">
                {fullDate(v.createdAt)} · {v.branch?.name || 'D-CARE'}
              </span>
              <span className="article-row__title" style={{ display: 'block' }}>
                {v.diagnosis || v.reason || 'Lượt khám'}
              </span>
              <span className="hint">
                {v.currentDoctor?.fullName || 'Chưa phân công'}
                {v.prescriptions?.length ? ` · ${v.prescriptions.length} thuốc` : ''}
              </span>
            </span>
            {v.status === 'COMPLETED' ? <ChevronRight size={18} color="var(--teal)" /> : <Tag tone="amber">Đang khám</Tag>}
          </button>
        ))
      ) : (
        <div className="empty">Chưa có lượt khám nào.</div>
      )}
      {selected && <VisitSheet visit={selected} dob={patient.dob} patientId={patient.id} onClose={() => setSelectedId(null)} />}
    </div>
  );
}
