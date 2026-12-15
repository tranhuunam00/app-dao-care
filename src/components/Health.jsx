import React, { useState, useEffect } from 'react';
import { BellRing, Pill, Check } from 'lucide-react';
import { apiService, formatDbDateToDisplay } from '../services/api';
import './Health.css';

export default function Health({ patient }) {
  const [selectedMetric, setSelectedMetric] = useState('huyết áp');
  const [timeRange, setTimeRange] = useState('30');
  const [visitsData, setVisitsData] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  
  // Chưa có module kê đơn: không hiển thị thuốc mẫu
  const [meds, setMeds] = useState([]);

  const [metricsInfo, setMetricsInfo] = useState({
    'huyết áp': { value: '--', unit: 'mmHg', date: 'Chưa có', status: 'Chưa có dữ liệu' },
    'nhịp tim': { value: '--', unit: 'bpm', date: 'Chưa có', status: 'Chưa có dữ liệu' },
    'cân nặng': { value: '--', unit: 'kg', date: 'Chưa có', status: 'Chưa có dữ liệu' },
    'đường huyết': { value: '--', unit: 'mmol/L', date: 'Chưa có', status: 'Chưa có dữ liệu' }
  });

  useEffect(() => {
    if (!patient?.id) return;

    apiService.getVisits(patient.id)
      .then(visits => {
        setVisitsData(visits || []);
        if (visits && visits.length > 0) {
          const latest = visits[0];
          
          let weightVal = latest.weight || '--';
          let bmiStatus = 'Chưa có dữ liệu';
          if (latest.weight && latest.height) {
            const heightM = latest.height / 100;
            const bmi = (latest.weight / (heightM * heightM)).toFixed(1);
            bmiStatus = `BMI: ${bmi}`;
          } else if (latest.weight) {
            bmiStatus = 'Đã đo';
          }

          setMetricsInfo({
            'huyết áp': {
              value: latest.bloodPressure || '--',
              unit: 'mmHg',
              date: latest.bloodPressure ? formatDbDateToDisplay(latest.createdAt) : 'Chưa có',
              status: latest.bloodPressure ? 'Đã đo' : 'Chưa có dữ liệu'
            },
            'nhịp tim': {
              value: latest.pulse?.toString() || '--',
              unit: 'bpm',
              date: latest.pulse ? formatDbDateToDisplay(latest.createdAt) : 'Chưa có',
              status: latest.pulse ? 'Đã đo' : 'Chưa có dữ liệu'
            },
            'cân nặng': {
              value: weightVal.toString(),
              unit: 'kg',
              date: latest.weight ? formatDbDateToDisplay(latest.createdAt) : 'Chưa có',
              status: bmiStatus
            },
            'đường huyết': {
              value: '--',
              unit: 'mmol/L',
              date: 'Chưa có',
              status: 'Chưa có dữ liệu'
            }
          });
        } else {
          setMetricsInfo({
            'huyết áp': { value: '--', unit: 'mmHg', date: 'Chưa có', status: 'Chưa có dữ liệu' },
            'nhịp tim': { value: '--', unit: 'bpm', date: 'Chưa có', status: 'Chưa có dữ liệu' },
            'cân nặng': { value: '--', unit: 'kg', date: 'Chưa có', status: 'Chưa có dữ liệu' },
            'đường huyết': { value: '--', unit: 'mmol/L', date: 'Chưa có', status: 'Chưa có dữ liệu' }
          });
        }
        setIsLoading(false);
      })
      .catch(err => {
        console.error(err);
        setIsLoading(false);
      });
  }, [patient]);

  const toggleMedTaken = (id) => {
    setMeds(meds.map(med => 
      med.id === id ? { ...med, taken: !med.taken } : med
    ));
  };

  // Helper to build chart coordinates cleanly for the active metric and time window
  const getChartData = () => {
    const daysLimit = timeRange === 'all' ? null : Number(timeRange);
    const cutoff = daysLimit ? Date.now() - daysLimit * 24 * 60 * 60 * 1000 : null;
    const withinRange = visitsData.filter(v => !cutoff || new Date(v.createdAt).getTime() >= cutoff);

    const startX = 60;
    const endX = 468;
    const topY = 20;
    const bottomY = 130;

    const mapPoints = (items, getYValues, minV, maxV) => {
      if (items.length === 0) return { primaryPoints: [], secondaryPoints: [], dates: [], scaleLabels: [140, 115, 90, 60] };
      const recent = [...items].slice(0, 7).reverse();
      const stepX = recent.length > 1 ? (endX - startX) / (recent.length - 1) : 0;
      const span = Math.max(1, maxV - minV);
      const toY = (val) => Math.max(topY, Math.min(bottomY, bottomY - ((val - minV) / span) * (bottomY - topY)));

      const primaryPoints = [];
      const secondaryPoints = [];
      const dates = [];
      recent.forEach((v, idx) => {
        const x = recent.length === 1 ? (startX + endX) / 2 : startX + idx * stepX;
        const d = formatDbDateToDisplay(v.createdAt).slice(0, 5);
        dates.push(d);
        const [p1, p2] = getYValues(v);
        primaryPoints.push([x, toY(p1), p1]);
        if (p2 != null) secondaryPoints.push([x, toY(p2), p2]);
      });

      const stepVal = (maxV - minV) / 3;
      const scaleLabels = [maxV, maxV - stepVal, minV + stepVal, minV].map(n => Math.round(n));
      return { primaryPoints, secondaryPoints, dates, scaleLabels };
    };

    if (selectedMetric === 'huyết áp') {
      const measured = withinRange.filter(v => /^\d+\/\d+$/.test((v.bloodPressure || '').trim()));
      return mapPoints(measured, v => v.bloodPressure.trim().split('/').map(n => parseInt(n, 10)), 50, 160);
    }
    if (selectedMetric === 'nhịp tim') {
      const measured = withinRange.filter(v => Number(v.pulse) > 0);
      return mapPoints(measured, v => [Number(v.pulse), null], 40, 140);
    }
    if (selectedMetric === 'cân nặng') {
      const measured = withinRange.filter(v => Number(v.weight) > 0);
      return mapPoints(measured, v => [Number(v.weight), null], 30, 120);
    }
    return { primaryPoints: [], secondaryPoints: [], dates: [], scaleLabels: [12, 9, 6, 3] };
  };

  const { primaryPoints, secondaryPoints, dates, scaleLabels } = getChartData();
  const hasChartData = primaryPoints.length > 0;

  const makePathD = (points) => {
    if (points.length === 0) return '';
    return `M ${points[0][0]} ${points[0][1]} ` + points.slice(1).map(p => `L ${p[0]} ${p[1]}`).join(' ');
  };

  if (isLoading) {
    return <div className="text-center py-8 text-slate-400 text-sm">Đang tải sổ tay sức khỏe...</div>;
  }

  return (
    <div className="health-pane">
      <div className="health-header">
        <h2 className="health-title">Sổ Tay Sức Khỏe</h2>
        <p className="health-subtitle">Theo dõi sát sao các chỉ số sinh tồn và thiết lập lịch uống thuốc hàng ngày</p>
      </div>

      {/* Metrics Quick Selector Grid */}
      <div className="metrics-grid">
        {Object.entries(metricsInfo).map(([key, info]) => (
          <button 
            key={key}
            onClick={() => setSelectedMetric(key)}
            className={`metric-select-btn ${selectedMetric === key ? 'selected' : ''}`}
          >
            {selectedMetric === key && <span className="selected-dot-indicator">Xem</span>}
            <span className="m-label">{key.charAt(0).toUpperCase() + key.slice(1)}</span>
            <div className="m-value">{info.value} <span className="m-unit">{info.unit}</span></div>
            <span className="m-date">Cập nhật: {info.date}</span>
          </button>
        ))}
      </div>

      {/* Chart Section */}
      <div className="card shadow-card chart-card">
        <div className="chart-card-header flex-between">
          <div>
            <h3 className="card-title text-capitalize">Biểu đồ xu hướng {selectedMetric}</h3>
            <p className="chart-desc-text">Dữ liệu theo dõi kết nối trực tiếp từ lịch sử lượt khám</p>
          </div>
          <select className="chart-time-select" value={timeRange} onChange={(e) => setTimeRange(e.target.value)}>
            <option value="7">7 ngày gần nhất</option>
            <option value="30">30 ngày gần nhất</option>
            <option value="all">Tất cả lượt khám</option>
          </select>
        </div>

        {/* SVG Chart Render */}
        <div className="svg-chart-container">
          {!hasChartData && (
            <div className="chart-empty-overlay flex-center flex-column">
              <span style={{ fontSize: '1.5rem', marginBottom: '0.25rem' }}>📊</span>
              <p style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)', fontWeight: '600' }}>
                Chưa có dữ liệu lịch sử đo chỉ số này
              </p>
            </div>
          )}
          <svg className="chart-svg" viewBox="0 0 500 150" style={{ opacity: hasChartData ? 1 : 0.15 }}>
            {/* Grid helper lines */}
            <line x1="40" y1="20" x2="480" y2="20" stroke="#f1f5f9" strokeWidth="1.5" />
            <line x1="40" y1="57" x2="480" y2="57" stroke="#f1f5f9" strokeWidth="1.5" />
            <line x1="40" y1="93" x2="480" y2="93" stroke="#f1f5f9" strokeWidth="1.5" />
            <line x1="40" y1="130" x2="480" y2="130" stroke="#cbd5e1" strokeWidth="1.5" />
            
            {/* Y-Axis scale label */}
            <text x="12" y="24" className="axis-scale-text">{scaleLabels[0]}</text>
            <text x="12" y="61" className="axis-scale-text">{scaleLabels[1]}</text>
            <text x="12" y="97" className="axis-scale-text">{scaleLabels[2]}</text>
            <text x="12" y="134" className="axis-scale-text">{scaleLabels[3]}</text>
            
            {/* Conditional paths based on metric */}
            {selectedMetric === 'huyết áp' ? (
              <>
                <path d={makePathD(primaryPoints)} fill="none" stroke="#f43f5e" strokeWidth="3" strokeLinecap="round" />
                <path d={makePathD(secondaryPoints)} fill="none" stroke="#0284c7" strokeWidth="3" strokeLinecap="round" />
                {primaryPoints.map((p, idx) => (
                  <circle key={idx} cx={p[0]} cy={p[1]} r="4.5" fill="#f43f5e" stroke="white" strokeWidth="1.5" />
                ))}
                {secondaryPoints.map((p, idx) => (
                  <circle key={idx} cx={p[0]} cy={p[1]} r="4.5" fill="#0284c7" stroke="white" strokeWidth="1.5" />
                ))}
              </>
            ) : (
              <>
                <path d={makePathD(primaryPoints)} fill="none" stroke="#059669" strokeWidth="3" strokeLinecap="round" />
                {primaryPoints.map((p, idx) => (
                  <circle key={idx} cx={p[0]} cy={p[1]} r="4.5" fill="#059669" stroke="white" strokeWidth="1.5" />
                ))}
              </>
            )}

            {/* X-Axis dates */}
            {primaryPoints.map((p, idx) => (
              <text key={idx} x={p[0]} y="146" textAnchor="middle" className="axis-date-text">{dates[idx]}</text>
            ))}
          </svg>
        </div>

        {/* Legend */}
        <div className="chart-legend flex-center">
          {selectedMetric === 'huyết áp' ? (
            <>
              <span className="legend-item flex-align gap-2 text-rose"><span className="legend-dot rose-dot"></span> Huyết áp tâm thu</span>
              <span className="legend-item flex-align gap-2 text-blue"><span className="legend-dot blue-dot"></span> Huyết áp tâm trương</span>
            </>
          ) : (
            <span className="legend-item flex-align gap-2 text-green"><span className="legend-dot green-dot"></span> Chỉ số {selectedMetric} theo đợt khám</span>
          )}
        </div>
      </div>

      <p className="light-text" style={{ fontSize: '0.78rem', textAlign: 'center', margin: '0 0 4px' }}>
        Các chỉ số sinh tồn được tự động đồng bộ từ điều dưỡng &amp; bác sĩ sau mỗi lượt khám tại phòng khám.
      </p>

      {/* Medication reminders */}
      <div className="card shadow-card meds-reminders-card">
        <h3 className="card-title flex-align gap-2">
          <BellRing size={20} className="primary-text" />
          Lịch uống thuốc hôm nay
        </h3>
        <div className="meds-list-wrapper">
          {meds.length === 0 && (
            <p className="light-text">Chưa có đơn thuốc từ bác sĩ.</p>
          )}
          {meds.map(med => (
            <div key={med.id} className="med-reminder-row flex-between">
              <div className="med-row-left flex-align gap-3">
                <div className="med-pill-box">
                  <Pill size={16} />
                </div>
                <div>
                  <h4 className="med-reminder-name">{med.name}</h4>
                  <p className="med-reminder-purpose">{med.purpose} • {med.dose}</p>
                </div>
              </div>
              
              <button 
                onClick={() => toggleMedTaken(med.id)}
                className={`med-action-btn ${med.taken ? 'taken' : 'untaken'}`}
              >
                {med.taken ? (
                  <>
                    <Check size={14} />
                    <span>Đã uống</span>
                  </>
                ) : (
                  'Chưa uống'
                )}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
