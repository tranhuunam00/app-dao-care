import React, { useState, useEffect } from 'react';
import { Calendar, FileText, Heart, Phone, MapPin, Clock, QrCode, X, Activity, User, ChevronRight } from 'lucide-react';
import { apiService, formatDbDateToDisplay } from '../services/api';
import './Dashboard.css';
import { vitalRanges } from '../utils/vitals';

const NO_DATA = { label: 'Chưa có dữ liệu', tag: 'gray-tag' };

const CANCEL_REASONS = ['Bận việc đột xuất', 'Đã đỡ, không cần khám', 'Muốn đổi ngày khác', 'Lý do khác'];
// Khớp PATIENT_CANCEL_CUTOFF_MINUTES ở BE: sát giờ hẹn thì app không hủy được, phải gọi phòng khám
const CANCEL_CUTOFF_MINUTES = 60;
const minutesUntilAppointment = (app) => (new Date(`${app.appointmentDate}T${app.startTime || '00:00'}:00`) - Date.now()) / 60000;

// Khoảng bình thường theo tuổi, khớp bảng sinh hiệu ở màn Kết quả (trẻ em mạch nhanh, huyết áp thấp hơn người lớn)
function classifyBloodPressure(value, range) {
  const m = String(value || '').match(/^\s*(\d{2,3})\s*\/\s*(\d{2,3})/);
  if (!m) return NO_DATA;
  const sys = Number(m[1]);
  const dia = Number(m[2]);
  if (sys >= range.sys[1] + 10 || dia >= range.dia[1] + 10) return { label: 'Cao – nên hỏi bác sĩ', tag: 'red-tag' };
  if (sys > range.sys[1] || dia > range.dia[1]) return { label: 'Hơi cao', tag: 'amber-tag' };
  if (sys < range.sys[0] || dia < range.dia[0]) return { label: 'Thấp', tag: 'amber-tag' };
  return { label: 'Trong ngưỡng', tag: 'green-tag' };
}

function classifyPulse(value, range) {
  const n = Number(value);
  if (!value || value === '--' || Number.isNaN(n)) return NO_DATA;
  if (n > range.pulse[1]) return { label: 'Nhanh', tag: 'amber-tag' };
  if (n < range.pulse[0]) return { label: 'Chậm', tag: 'amber-tag' };
  return { label: 'Trong ngưỡng', tag: 'green-tag' };
}

export default function Dashboard({ setActiveTab, patient }) {
  const [showTicket, setShowTicket] = useState(false);
  const [upcomingAppointment, setUpcomingAppointment] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [appointmentFeedback, setAppointmentFeedback] = useState(null); // { type: 'success' | 'error', text }
  const [cancelReason, setCancelReason] = useState('');
  const [vitals, setVitals] = useState(null);

  const loadUpcoming = () => {
    if (!patient?.id) return;
    Promise.all([
      apiService.getAppointments(patient.id),
      apiService.getVisits(patient.id).catch(() => []),
      apiService.getBranches().catch(() => []),
    ])
      .then(([apps, visits, branches]) => {
        // API danh sách lịch hẹn không kèm chi nhánh → ghép theo branchId để hiện đúng cơ sở đã đặt
        const branchById = new Map((branches || []).map((b) => [b.id, b]));
        const now = new Date();
        const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const closedAppointmentIds = new Set(
          (visits || [])
            .filter(v => v.appointmentId && ['COMPLETED', 'CANCELLED'].includes(v.status))
            .map(v => v.appointmentId),
        );

        const upcomingApps = (apps || [])
          .filter(app => {
            if (!['BOOKED', 'CONFIRMED', 'CHECKED_IN'].includes(app.status)) return false;
            if (closedAppointmentIds.has(app.id)) return false;
            try {
              const endOrStart = app.endTime || app.startTime || '23:59';
              const appDateTime = new Date(`${app.appointmentDate}T${endOrStart}:00`);
              return app.status === 'CHECKED_IN'
                ? app.appointmentDate >= todayStr
                : appDateTime >= now;
            } catch (e) {
              return true;
            }
          })
          .sort((a, b) => {
            try {
              const dtA = new Date(`${a.appointmentDate}T${a.startTime}:00`);
              const dtB = new Date(`${b.appointmentDate}T${b.startTime}:00`);
              return dtA - dtB;
            } catch (e) {
              return 0;
            }
          });

        const next = upcomingApps[0];
        setUpcomingAppointment(next ? { ...next, branch: next.branch || branchById.get(next.branchId) || null } : null);
      })
      .catch(err => console.error('Failed to load appointments from backend:', err));
  };

  useEffect(() => {
    if (!patient?.id) return;
    setConfirmCancel(false);
    setAppointmentFeedback(null);
    loadUpcoming();

    // 2. Fetch visits to get latest vitals
    apiService.getVisits(patient.id)
      .then(visits => {
        if (visits && visits.length > 0) {
          const latestVisit =
            visits.find(v => v.bloodPressure || v.pulse || v.weight || v.height || v.temperature) ||
            visits[0];

          const weight = latestVisit.weight;
          const height = latestVisit.height;
          const bloodPressure = latestVisit.bloodPressure;
          const pulse = latestVisit.pulse;

          if (weight || bloodPressure || pulse) {
            let bmi = '--';
            if (weight && height && Number(height) > 0) {
              const hMeters = Number(height) / 100;
              bmi = (Number(weight) / (hMeters * hMeters)).toFixed(1);
            }
            setVitals({
              bloodPressure: bloodPressure || '--',
              pulse: pulse || '--',
              weight: weight || '--',
              bmi,
            });
          } else {
            setVitals(null);
          }
        } else {
          setVitals(null);
        }
      })
      .catch(err => {
        console.error('Failed to load vitals from backend:', err);
        setVitals(null);
      });
  }, [patient]);

  const getBmiStatus = (bmiValue) => {
    const val = parseFloat(bmiValue);
    if (isNaN(val)) return 'Chưa có dữ liệu';
    if (val < 18.5) return 'Thấp';
    if (val <= 24.9) return 'Cân đối';
    return 'Thừa cân';
  };

  const getAge = (dobString) => {
    if (!dobString) return '--';
    const birth = new Date(dobString);
    if (Number.isNaN(birth.getTime())) return '--';
    const now = new Date();
    let age = now.getFullYear() - birth.getFullYear();
    const m = now.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age -= 1;
    return Math.max(0, age);
  };

  const formatGender = (g) => {
    if (g === 'MALE') return 'Nam';
    if (g === 'FEMALE') return 'Nữ';
    if (g === 'OTHER') return 'Khác';
    return 'Chưa rõ';
  };

  const getFormattedDate = (dateStr) => formatDbDateToDisplay(dateStr);

  const handleCancelAppointment = async () => {
    if (!upcomingAppointment) return;
    setCancelling(true);
    setAppointmentFeedback(null);
    try {
      await apiService.cancelAppointment(upcomingAppointment.id, cancelReason);
      setConfirmCancel(false);
      setCancelReason('');
      setAppointmentFeedback({
        type: 'success',
        text: `Đã hủy lịch hẹn ${upcomingAppointment.appointmentCode || ''} ngày ${getFormattedDate(upcomingAppointment.appointmentDate)}.`,
      });
      loadUpcoming();
    } catch (err) {
      // 409 = quá sát giờ hẹn / lịch không còn hủy được: thử lại vô ích, đóng khung hủy
      if (err?.status === 409) {
        setConfirmCancel(false);
        setCancelReason('');
        loadUpcoming();
      }
      setAppointmentFeedback({
        type: 'error',
        text: err?.message || 'Không thể hủy lịch hẹn. Vui lòng liên hệ hotline phòng khám.',
      });
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="dashboard-pane">
      {/* Patient Profile Banner */}
      <div className="profile-banner">
        <div className="banner-bg-graphic">
          <Activity size={180} />
        </div>
        <div className="banner-content">
          <div className="banner-text">
            <span className="banner-tag">HỒ SƠ BỆNH NHÂN</span>
            <h2 className="banner-title">Xin chào, {patient?.fullName || 'Bệnh nhân'}!</h2>
            <p className="banner-mrn">Mã số hồ sơ (MRN): <span className="font-mono font-bold text-white">{patient?.patientCode || 'Chưa cập nhật'}</span></p>
            <div className="banner-meta">
              <span className="meta-item"><User size={14} /> {formatGender(patient?.gender)}, {getAge(patient?.dob)} tuổi</span>
              {patient?.dob && (
                <span className="meta-item"><Calendar size={14} /> NS: {formatDbDateToDisplay(patient.dob)}</span>
              )}
            </div>
          </div>
          
          {/* Quick Check-in QR */}
          <div className="qr-checkin-card">
            <div className="qr-box">
              <QrCode size={64} className="qr-icon" />
            </div>
            <div className="qr-text">
              <span className="qr-tag">MÃ CHECK-IN</span>
              <h4 className="qr-title">Tiếp Đón Nhanh</h4>
              <p className="qr-desc">Quét tại quầy lễ tân để check-in tự động</p>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Action Navigation Grid */}
      <div className="quick-nav-grid">
        <button onClick={() => setActiveTab('booking')} className="quick-btn group-card">
          <div className="icon-wrapper green-bg">
            <Calendar size={20} />
          </div>
          <div className="quick-btn-info">
            <h3 className="quick-btn-title">Đặt lịch khám</h3>
            <p className="quick-btn-desc">Đăng ký khám nhanh chóng</p>
          </div>
        </button>

        <button onClick={() => setActiveTab('records')} className="quick-btn group-card">
          <div className="icon-wrapper blue-bg">
            <FileText size={20} />
          </div>
          <div className="quick-btn-info">
            <h3 className="quick-btn-title">Xem kết quả cũ</h3>
            <p className="quick-btn-desc">Đơn thuốc & xét nghiệm</p>
          </div>
        </button>

        <button onClick={() => setActiveTab('health')} className="quick-btn group-card">
          <div className="icon-wrapper rose-bg">
            <Heart size={20} />
          </div>
          <div className="quick-btn-info">
            <h3 className="quick-btn-title">Sổ tay sức khỏe</h3>
            <p className="quick-btn-desc">Nhịp tim, huyết áp, BMI</p>
          </div>
        </button>

        <a href="tel:19006060" className="quick-btn group-card">
          <div className="icon-wrapper amber-bg">
            <Phone size={20} />
          </div>
          <div className="quick-btn-info">
            <h3 className="quick-btn-title">Hỗ trợ khẩn cấp</h3>
            <p className="quick-btn-desc">Hotline 24/7: 1900 6060</p>
          </div>
        </a>
      </div>

      {/* Upcoming Appointment */}
      {appointmentFeedback && (
        <div className={`appointment-feedback is-${appointmentFeedback.type}`} role="status">
          {appointmentFeedback.text}
        </div>
      )}
      {upcomingAppointment ? (
        <div className="card shadow-card appointment-card">
          <div className="card-header flex-between">
            <h3 className="card-title flex-align gap-2">
              <span className="live-dot animate-pulse"></span>
              Lịch hẹn khám sắp tới
            </h3>
            <span className={`status-badge ${upcomingAppointment.status === 'CONFIRMED' || upcomingAppointment.status === 'CHECKED_IN' ? 'green-badge' : 'amber-badge'}`}>
              {upcomingAppointment.status === 'CONFIRMED' ? 'Đã xác nhận' : upcomingAppointment.status === 'CHECKED_IN' ? 'Đã check-in' : 'Chờ xác nhận'}
            </span>
          </div>

          <div className="appointment-body">
            <div className="doctor-profile-row">
              <div className="doctor-avatar">
                {upcomingAppointment.doctor?.fullName ? upcomingAppointment.doctor.fullName.split(' ').pop().substring(0, 2).toUpperCase() : 'BS'}
              </div>
              <div className="doctor-text">
                <h4 className="doctor-name">{upcomingAppointment.doctor?.fullName || 'Chưa phân bác sĩ'}</h4>
                <p className="doctor-spec">
                  {upcomingAppointment.service?.name
                    ? `Dịch vụ: ${upcomingAppointment.service.name}`
                    : 'Khám tổng quát · lễ tân sẽ xếp bác sĩ khi bạn đến'}
                </p>
                <div className="doctor-loc flex-align gap-1">
                  <MapPin size={14} />
                  {upcomingAppointment.branch?.googleMapUrl ? (
                    <a 
                      href={upcomingAppointment.branch.googleMapUrl} 
                      target="_blank" 
                      rel="noopener noreferrer" 
                      style={{ color: '#10b981', textDecoration: 'underline' }}
                    >
                      {upcomingAppointment.branch?.name || 'Phòng khám DAO CARE'}
                    </a>
                  ) : (
                    <span>{upcomingAppointment.branch?.name || 'Phòng khám DAO CARE'}</span>
                  )}
                </div>
              </div>
            </div>
            
            <div className="appointment-time-column">
              <p className="time-label">Thời gian hẹn khám</p>
              <div className="time-row flex-align gap-2">
                <Calendar size={16} className="primary-text" />
                <span>{getFormattedDate(upcomingAppointment.appointmentDate)}</span>
              </div>
              <div className="time-row flex-align gap-2">
                <Clock size={16} className="primary-text" />
                <span>{upcomingAppointment.startTime} - {upcomingAppointment.endTime}</span>
              </div>
            </div>
          </div>

          {confirmCancel && (
            <div className="cancel-reason-box">
              <p className="cancel-reason-title">Lý do hủy (không bắt buộc)</p>
              <div className="cancel-reason-chips">
                {CANCEL_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`cancel-reason-chip${cancelReason === r ? ' is-active' : ''}`}
                    onClick={() => setCancelReason(cancelReason === r ? '' : r)}
                    disabled={cancelling}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <p className="cancel-reason-note">Chỉ hủy được trên app trước giờ hẹn ít nhất 60 phút.</p>
            </div>
          )}
          <div className="appointment-actions flex-gap-3">
            {!confirmCancel && (
              <button onClick={() => setShowTicket(true)} className="btn btn-primary flex-center gap-2 flex-1">
                <QrCode size={16} />
                <span>Xem vé điện tử</span>
              </button>
            )}
            {upcomingAppointment.status !== 'CHECKED_IN' && (
              confirmCancel ? (
                <>
                  <button onClick={handleCancelAppointment} disabled={cancelling} className="btn btn-muted flex-1" style={{ color: '#be123c' }}>
                    {cancelling ? 'Đang hủy...' : 'Xác nhận hủy'}
                  </button>
                  <button onClick={() => { setConfirmCancel(false); setCancelReason(''); }} disabled={cancelling} className="btn btn-muted flex-1">
                    Giữ lại
                  </button>
                </>
              ) : minutesUntilAppointment(upcomingAppointment) < CANCEL_CUTOFF_MINUTES ? (
                // Sát giờ hẹn: BE từ chối hủy qua app → cho gọi thẳng phòng khám thay vì để bấm rồi báo lỗi
                <a
                  href={`tel:${upcomingAppointment.branch?.hotline || '19006060'}`}
                  className="btn btn-muted flex-center"
                  style={{ textDecoration: 'none' }}
                  title={`Còn dưới ${CANCEL_CUTOFF_MINUTES} phút tới giờ hẹn, gọi phòng khám để hủy`}
                >
                  Gọi để hủy
                </a>
              ) : (
                <button onClick={() => { setConfirmCancel(true); setAppointmentFeedback(null); }} className="btn btn-muted">
                  Hủy lịch
                </button>
              )
            )}
          </div>
        </div>
      ) : (
        <div className="card shadow-card appointment-card flex-center py-8 text-center text-slate-400">
          <div>
            <Calendar size={48} className="mx-auto text-slate-200 mb-2" />
            <p className="text-sm">Bạn chưa có lịch hẹn khám nào sắp tới.</p>
            <button onClick={() => setActiveTab('booking')} className="btn btn-primary mt-4">Đặt lịch hẹn ngay</button>
          </div>
        </div>
      )}

      {/* Vital Metrics Summary */}
      <div className="card shadow-card vitals-card">
        <div className="card-header flex-between">
          <h3 className="card-title">Chỉ số sức khỏe mới nhất</h3>
          <button onClick={() => setActiveTab('health')} className="link-btn flex-align gap-1">
            Xem chi tiết <ChevronRight size={14} />
          </button>
        </div>
        <div className="vitals-grid">
          <div className="vital-item rose-bg-opacity">
            <span className="vital-label rose-text">Huyết áp</span>
            <div className="vital-value">
              {vitals ? vitals.bloodPressure : '--'}{' '}
              {vitals && vitals.bloodPressure !== '--' && <span className="vital-unit">mmHg</span>}
            </div>
            {(() => {
              const s = classifyBloodPressure(vitals?.bloodPressure, vitalRanges(patient?.dob));
              return <span className={`vital-status ${s.tag}`}>{s.label}</span>;
            })()}
          </div>
          <div className="vital-item blue-bg-opacity">
            <span className="vital-label blue-text">Nhịp tim</span>
            <div className="vital-value">
              {vitals ? vitals.pulse : '--'}{' '}
              {vitals && vitals.pulse !== '--' && <span className="vital-unit">bpm</span>}
            </div>
            {(() => {
              const s = classifyPulse(vitals?.pulse, vitalRanges(patient?.dob));
              return <span className={`vital-status ${s.tag}`}>{s.label}</span>;
            })()}
          </div>
          <div className="vital-item amber-bg-opacity">
            <span className="vital-label amber-text">Cân nặng</span>
            <div className="vital-value">
              {vitals ? vitals.weight : '--'}{' '}
              {vitals && vitals.weight !== '--' && <span className="vital-unit">kg</span>}
            </div>
            <span className={`vital-status ${vitals && vitals.weight !== '--' ? 'green-tag' : 'gray-tag'}`}>
              {vitals && vitals.weight !== '--' ? 'Lần đo gần nhất' : 'Chưa có dữ liệu'}
            </span>
          </div>
          <div className="vital-item green-bg-opacity">
            <span className="vital-label primary-text">Chỉ số BMI</span>
            <div className="vital-value">
              {vitals ? vitals.bmi : '--'}{' '}
              {vitals && vitals.bmi !== '--' && <span className="vital-unit">kg/m²</span>}
            </div>
            <span className={`vital-status ${vitals && vitals.bmi !== '--' ? 'green-tag' : 'gray-tag'}`}>
              {vitals && vitals.bmi !== '--' ? getBmiStatus(vitals.bmi) : 'Chưa có dữ liệu'}
            </span>
          </div>
        </div>
      </div>

      {/* ================= MODAL: TICKET ELECT ================= */}
      {showTicket && upcomingAppointment && (
        <div className="modal-overlay">
          <div className="ticket-modal-content">
            <div className="ticket-header">
              <button onClick={() => setShowTicket(false)} className="close-ticket-btn">
                <X size={20} />
              </button>
              <span className="ticket-header-tag">VÉ ĐIỆN TỬ</span>
              <h3 className="ticket-header-title">Lịch Hẹn Đã Được Xác Nhận</h3>
            </div>
            
            <div className="ticket-body">
              <div className="ticket-qr-section">
                <div className="ticket-qr-wrapper">
                  <QrCode size={120} />
                </div>
                <span className="ticket-id-label">MÃ SỐ CUỘC HẸN</span>
                <span className="ticket-id">{upcomingAppointment.appointmentCode}</span>
              </div>

              <div className="ticket-details-list">
                <div className="ticket-detail-item">
                  <span className="detail-label">Bệnh nhân:</span>
                  <span className="detail-val">{patient?.fullName}</span>
                </div>
                <div className="ticket-detail-item">
                  <span className="detail-label">Bác sĩ:</span>
                  <span className="detail-val">{upcomingAppointment.doctor?.fullName}</span>
                </div>
                <div className="ticket-detail-item">
                  <span className="detail-label">Địa điểm:</span>
                  <span className="detail-val">
                    {upcomingAppointment.branch?.googleMapUrl ? (
                      <a 
                        href={upcomingAppointment.branch.googleMapUrl} 
                        target="_blank" 
                        rel="noopener noreferrer" 
                        style={{ color: '#10b981', textDecoration: 'underline' }}
                      >
                        {upcomingAppointment.branch?.name}
                      </a>
                    ) : (
                      upcomingAppointment.branch?.name
                    )}{' '}
                    ({upcomingAppointment.room?.name || 'P. Khám'})
                  </span>
                </div>
                <div className="ticket-detail-item">
                  <span className="detail-label">Thời gian:</span>
                  <span className="detail-val">{upcomingAppointment.startTime} - {getFormattedDate(upcomingAppointment.appointmentDate)}</span>
                </div>
              </div>
            </div>

            <div className="ticket-footer">
              <button onClick={() => setShowTicket(false)} className="btn btn-dark w-full">Đóng</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
