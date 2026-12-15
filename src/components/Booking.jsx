import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Calendar, Clock, MapPin, Check, Info, User, ChevronDown, ChevronUp, AlertCircle } from 'lucide-react';
import { apiService, formatDbDateToDisplay } from '../services/api';
import './Booking.css';

// Dùng khi cơ sở chưa khai báo giờ mở/đóng cửa
const DEFAULT_TIME_SLOTS = ['08:30', '09:00', '09:30', '10:00', '14:00', '14:30', '15:00', '15:30'];
const SLOT_MINUTES = 30;

const toMinutes = (hhmm) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const toHHMM = (mins) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

/** Khung giờ 30 phút theo giờ hoạt động của cơ sở (ca khám phải kết thúc trước giờ đóng cửa). */
function buildTimeSlots(openTime, closeTime) {
  const open = toMinutes(openTime);
  const close = toMinutes(closeTime);
  if (open == null || close == null || close - open < SLOT_MINUTES) return DEFAULT_TIME_SLOTS;
  const slots = [];
  for (let t = Math.ceil(open / SLOT_MINUTES) * SLOT_MINUTES; t + SLOT_MINUTES <= close; t += SLOT_MINUTES) slots.push(toHHMM(t));
  return slots;
}

const localDateStr = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function Booking({ setActiveTab, patient }) {
  // Data fetched from backend
  const [branchesList, setBranchesList] = useState([]);
  const [specialtiesList, setSpecialtiesList] = useState([]);
  const [servicesList, setServicesList] = useState([]);
  const [doctorsList, setDoctorsList] = useState([]);
  
  // User selections (stores UUIDs)
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [selectedSpecialtyId, setSelectedSpecialtyId] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [selectedDoctorId, setSelectedDoctorId] = useState('any');
  const [date, setDate] = useState('');
  // Khung giờ backend báo trùng (409) cho từng bác sĩ + ngày: key `${doctorId}|${date}|${time}`
  const [fullSlots, setFullSlots] = useState(() => new Set());
  // Khung giờ bác sĩ đã kín theo API busy-slots: key `${doctorId}|${date}` → [{ startTime, endTime }]
  const [busyByDoctorDate, setBusyByDoctorDate] = useState({});
  const [availableDates, setAvailableDates] = useState([]);
  const [time, setTime] = useState('08:30');
  const [symptoms, setSymptoms] = useState('');
  const [phone, setPhone] = useState(
    patient?.phone && !patient.phone.startsWith('GOOGLE-') ? patient.phone : ''
  );
  const [patientFullName, setPatientFullName] = useState('');
  const [patientDobDisplay, setPatientDobDisplay] = useState('');
  const [showOptional, setShowOptional] = useState(false);
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState('');

  // Fetch initial metadata from backend
  // Chọn bác sĩ + ngày → tải các khung giờ đã có người đặt để khóa trước (không đợi đặt xong mới báo trùng)
  useEffect(() => {
    if (!selectedDoctorId || selectedDoctorId === 'any' || !date) return;
    const key = `${selectedDoctorId}|${date}`;
    let cancelled = false;
    apiService
      .getDoctorBusySlots(selectedDoctorId, date, selectedBranchId || undefined)
      .then((list) => {
        if (!cancelled) setBusyByDoctorDate((prev) => ({ ...prev, [key]: list }));
      })
      .catch(() => {}); // không tải được thì vẫn cho chọn; backend vẫn chặn trùng (409)
    return () => {
      cancelled = true;
    };
  }, [selectedDoctorId, date, selectedBranchId]);

  useEffect(() => {
    // 1. Fetch active branches only
    apiService.getBranches()
      .then(data => {
        const activeBranches = (data || []).filter(b => b.isActive !== false);
        const list = activeBranches.length > 0 ? activeBranches : (data || []);
        setBranchesList(list);
        // Không ghi đè cơ sở người dùng đã bấm chọn nếu danh sách về muộn (hoặc effect chạy lại)
        if (list.length > 0) setSelectedBranchId((prev) => (prev && list.some((b) => b.id === prev) ? prev : list[0].id));
      })
      .catch(err => console.error(err));

    // 2. Fetch specialties
    apiService.getSpecialties()
      .then(data => {
        setSpecialtiesList(data);
      })
      .catch(err => console.error(err));

    // 3. Fetch services
    apiService.getServices()
      .then(data => {
        setServicesList(data);
      })
      .catch(err => console.error(err));

    // 4. Generate next 7 days starting from today
    const weekdays = ['C.Nhật', 'T.Hai', 'T.Ba', 'T.Tư', 'T.Năm', 'T.Sáu', 'T.Bảy'];
    const dates = [];
    const today = new Date();
    
    for (let i = 0; i < 7; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      
      const year = d.getFullYear();
      const month = (d.getMonth() + 1).toString().padStart(2, '0');
      const dayVal = d.getDate().toString().padStart(2, '0');
      const dateStr = `${year}-${month}-${dayVal}`;
      
      dates.push({
        value: dateStr,
        dayName: weekdays[d.getDay()],
        dayNum: d.getDate(),
        monthName: `Th ${month}`
      });
    }
    
    setAvailableDates(dates);
    if (dates.length > 0) setDate(dates[0].value);
  }, []);

  const selectedBranch = branchesList.find((b) => b.id === selectedBranchId);
  const timeSlots = useMemo(
    () => buildTimeSlots(selectedBranch?.openTime, selectedBranch?.closeTime),
    [selectedBranch?.openTime, selectedBranch?.closeTime],
  );

  // Hôm nay hết khung giờ ở cơ sở đang chọn → tự chuyển sang ngày mai (trừ khi người dùng đã tự chọn ngày)
  const dateTouched = useRef(false);
  useEffect(() => {
    if (dateTouched.current || availableDates.length < 2 || !date) return;
    const today = localDateStr(new Date());
    const now = new Date();
    const hasTodaySlot = timeSlots.some((s) => new Date(`${today}T${s}:00`) >= now);
    if (date === today && !hasTodaySlot) setDate(availableDates[1].value);
    else if (date !== today && hasTodaySlot) setDate(today);
  }, [timeSlots, availableDates, date]);

  // Fetch doctors dynamically filtered by selected branch & specialty
  useEffect(() => {
    if (!selectedBranchId) return;

    apiService.getDoctors(selectedSpecialtyId, selectedBranchId)
      .then(data => {
        setDoctorsList(data);
      })
      .catch(err => {
        console.error('Failed to load filtered doctors:', err);
        setDoctorsList([]);
      });
  }, [selectedBranchId, selectedSpecialtyId]);

  // Helper to check if a time slot has already passed today
  const isTimeSlotPast = (slotTime) => {
    if (!date) return false;
    try {
      const now = new Date();
      const slotDateTime = new Date(`${date}T${slotTime}:00`);
      return slotDateTime < now;
    } catch (e) {
      return false;
    }
  };

  // Set default time to the first available slot that has not passed
  useEffect(() => {
    if (!date) return;
    const now = new Date();

    const availableSlot = timeSlots.find(slotTime => {
      try {
        const slotDateTime = new Date(`${date}T${slotTime}:00`);
        return slotDateTime >= now;
      } catch (e) {
        return false;
      }
    });

    // Giữ giờ người dùng đã chọn nếu vẫn hợp lệ ở ngày/cơ sở mới
    setTime((prev) =>
      prev && timeSlots.includes(prev) && new Date(`${date}T${prev}:00`) >= now ? prev : availableSlot || '',
    );
  }, [date, timeSlots]);

  // Filter services by selected specialty if applicable
  // Chỉ cho đặt dịch vụ KHÁM (xét nghiệm/CĐHA do bác sĩ chỉ định sau khi khám)
  const filteredServices = servicesList.filter(srv =>
    srv.isActive !== false &&
    (!srv.category || srv.category === 'EXAMINATION') &&
    (!selectedSpecialtyId || !srv.specialtyId || srv.specialtyId === selectedSpecialtyId)
  );

  // Giá niêm yết đang hiệu lực (bảng giá LISTED mới nhất có effectiveDate <= hôm nay)
  const getListedPrice = (srv) => {
    const today = new Date().toISOString().slice(0, 10);
    const listed = (srv.prices || [])
      .filter(p => p.priceType === 'LISTED' && (!p.effectiveDate || String(p.effectiveDate).slice(0, 10) <= today))
      .sort((a, b) => String(b.effectiveDate || '').localeCompare(String(a.effectiveDate || '')));
    return listed.length ? Number(listed[0].amount) : null;
  };

  const handleSubmit = async () => {
    setSubmitError('');
    setSubmitSuccess('');

    if ((patient && !patient.id) || !selectedBranchId) {
      setSubmitError('Thiếu thông tin bệnh nhân hoặc cơ sở phòng khám.');
      return;
    }

    let parsedDob = undefined;
    if (!patient) {
      if (!patientFullName.trim()) {
        setSubmitError('Vui lòng nhập Họ và tên bệnh nhân.');
        document.getElementById('patientFullName')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        document.getElementById('patientFullName')?.focus();
        return;
      }

      if (patientDobDisplay.trim()) {
        const dobVal = patientDobDisplay.trim();
        const dobRegex = /^(\d{2})\/(\d{2})\/(\d{4})$/;
        if (!dobRegex.test(dobVal)) {
          setSubmitError('Ngày sinh không hợp lệ. Vui lòng nhập theo định dạng dd/mm/yyyy.');
          document.getElementById('patientDob')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          document.getElementById('patientDob')?.focus();
          return;
        }
        const [, d, m, y] = dobRegex.exec(dobVal);
        const day = parseInt(d, 10);
        const month = parseInt(m, 10);
        const year = parseInt(y, 10);
        const parsedDate = new Date(year, month - 1, day);
        if (
          Number.isNaN(parsedDate.getTime()) ||
          parsedDate.getFullYear() !== year ||
          parsedDate.getMonth() !== month - 1 ||
          parsedDate.getDate() !== day ||
          year < 1900 ||
          year > new Date().getFullYear()
        ) {
          setSubmitError('Ngày sinh không tồn tại hoặc không hợp lệ.');
          document.getElementById('patientDob')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          document.getElementById('patientDob')?.focus();
          return;
        }
        parsedDob = `${y}-${m.toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
      }
    }

    if (!phone.trim()) {
      setSubmitError('Vui lòng nhập số điện thoại liên hệ.');
      document.getElementById('bookingPhone')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      document.getElementById('bookingPhone')?.focus();
      return;
    }

    if (!symptoms.trim()) {
      setSubmitError('Vui lòng nhập lý do đi khám hoặc triệu chứng.');
      document.getElementById('symptoms')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      document.getElementById('symptoms')?.focus();
      return;
    }

    if (!time) {
      setShowOptional(true);
      setSubmitError('Các khung giờ hôm nay đã trôi qua. Vui lòng chọn ngày hoặc khung giờ khám khác khả dụng.');
      return;
    }

    setIsSubmitting(true);

    // Calculate end time (e.g. start + 30 mins)
    let endHour = parseInt(time.split(':')[0]);
    let endMin = parseInt(time.split(':')[1]) + 30;
    if (endMin >= 60) {
      endHour += 1;
      endMin -= 60;
    }
    const endTime = `${endHour.toString().padStart(2, '0')}:${endMin.toString().padStart(2, '0')}`;

    const appointmentDto = {
      patientId: patient?.id,
      branchId: selectedBranchId,
      doctorId: (selectedDoctorId && selectedDoctorId !== 'any') ? selectedDoctorId : undefined,
      serviceId: selectedServiceId || undefined,
      specialtyId: selectedSpecialtyId || undefined,
      appointmentDate: date,
      startTime: time,
      endTime: endTime,
      notes: symptoms,
      phone: phone,
      patientFullName: !patient ? patientFullName.trim() : undefined,
      patientDob: parsedDob
    };

    try {
      const created = await apiService.createAppointment(appointmentDto);
      const codeSuffix = created?.appointmentCode ? ` (Mã lịch hẹn: ${created.appointmentCode})` : '';
      setSubmitSuccess(`Đăng ký lịch hẹn thành công${codeSuffix}! Phòng khám sẽ xác nhận lịch của bạn.`);
      setTimeout(() => {
        setActiveTab('dashboard');
      }, patient ? 900 : 1800);
    } catch (e) {
      console.error(e);
      if (e.status === 409 && appointmentDto.doctorId) {
        setFullSlots((prev) => new Set(prev).add(`${appointmentDto.doctorId}|${date}|${time}`));
      }
      setSubmitError(e.message || 'Có lỗi xảy ra khi gửi lịch hẹn lên hệ thống. Vui lòng thử lại sau.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDobChange = (val) => {
    // Only allow digits and slash
    let cleaned = val.replace(/[^0-9/]/g, '');
    
    // Auto insert slashes
    if (cleaned.length === 2 && !cleaned.includes('/')) {
      cleaned = cleaned + '/';
    } else if (cleaned.length === 5 && cleaned.split('/').length === 2) {
      cleaned = cleaned + '/';
    }
    
    if (cleaned.length <= 10) {
      setPatientDobDisplay(cleaned);
    }
  };

  const getFormattedDate = (dateStr) => {
    if (!dateStr) return '';
    return formatDbDateToDisplay(dateStr);
  };

  return (
    <div className="booking-pane card shadow-card">
      <div className="booking-header">
        <h2 className="booking-title">Đăng Ký Lịch Hẹn Khám</h2>
        <p className="booking-subtitle">Điền nhanh các thông tin dưới đây để đăng ký khám, tiết kiệm thời gian chờ tiếp đón</p>
      </div>

      <div className="booking-form-container">
        {/* HỌ VÀ TÊN & NGÀY SINH (Chỉ dành cho Guest) */}
        {!patient && (
          <>
            <div className="form-group">
              <label className="form-label">
                Họ và tên bệnh nhân <span className="required-star">*</span>
              </label>
              <input 
                type="text" 
                id="patientFullName"
                className="form-input-text"
                value={patientFullName}
                onChange={(e) => setPatientFullName(e.target.value)}
                placeholder="Nhập đầy đủ họ và tên bệnh nhân..."
              />
            </div>

            <div className="form-group">
              <label className="form-label">
                Ngày sinh bệnh nhân <span style={{ color: '#8c8c8c', fontWeight: 'normal', fontSize: '13px' }}>(Không bắt buộc)</span>
              </label>
              <input 
                type="text" 
                id="patientDob"
                className="form-input-text"
                value={patientDobDisplay}
                onChange={(e) => handleDobChange(e.target.value)}
                placeholder="dd/mm/yyyy"
                maxLength="10"
              />
            </div>
          </>
        )}

        {/* SỐ ĐIỆN THOẠI */}
        <div className="form-group">
          <label className="form-label">
            Số điện thoại liên hệ <span className="required-star">*</span>
          </label>
          <input 
            type="tel" 
            id="bookingPhone"
            className="form-input-text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Nhập số điện thoại để nhận thông báo..."
          />
          {patient?.phone && (
            <p className="form-field-helper">Bạn có thể thay đổi số điện thoại liên hệ này nếu cần</p>
          )}
        </div>

        {/* CƠ SỞ Y TẾ */}
        <div className="form-group">
          <label className="form-label">
            Lựa chọn chi nhánh phòng khám <span className="required-star">*</span>
          </label>
          <div className="options-column">
            {branchesList.map(b => (
              <label key={b.id} className={`option-card ${selectedBranchId === b.id ? 'selected' : ''}`}>
                <input 
                  type="radio" 
                  name="branch" 
                  value={b.id}
                  checked={selectedBranchId === b.id}
                  onChange={(e) => setSelectedBranchId(e.target.value)}
                  className="hidden-input"
                />
                <div className="option-details">
                  <span className="option-title">{b.name}</span>
                  <p className="option-desc">
                    {(() => {
                      const addr = [b.addressDetail, b.province].filter(Boolean).join(', ') || 'Đang cập nhật địa chỉ';
                      return b.googleMapUrl ? (
                        <a
                          href={b.googleMapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="map-link"
                          onClick={(e) => e.stopPropagation()}
                          style={{ color: '#10b981', textDecoration: 'underline', fontWeight: '500' }}
                        >
                          {addr}
                        </a>
                      ) : addr;
                    })()}
                  </p>
                  <span className="badge badge-green flex-align gap-1">
                    <MapPin size={10} />
                    {b.isMainBranch ? 'Chi nhánh chính' : 'Cơ sở phòng khám'}
                    {b.hotline ? ` • ${b.hotline}` : ''}
                  </span>
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* LÝ DO KHÁM */}
        <div className="form-group">
          <label className="form-label">
            Triệu chứng / Lý do đi khám <span className="required-star">*</span>
          </label>
          <textarea 
            value={symptoms}
            onChange={(e) => setSymptoms(e.target.value)}
            id="symptoms"
            className="symptoms-input"
            rows="3" 
            placeholder="Ví dụ: Đau mỏi khớp vai, nhức đầu thường xuyên vào buổi sáng, sốt cao..."
          />
        </div>

        {/* TOGGLE OPTIONS KHÔNG BẮT BUỘC */}
        <button 
          type="button"
          onClick={() => setShowOptional(!showOptional)}
          className="toggle-optional-btn"
        >
          <span>{showOptional ? 'Ẩn bớt các yêu cầu tùy chọn' : 'Thêm yêu cầu (Chuyên khoa, Bác sĩ, Ngày/Giờ...)'}</span>
          {showOptional ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>

        {showOptional && (
          <div className="optional-fields-box">
            {/* CHUYÊN KHOA */}
            <div className="form-group">
              <label className="form-label">Chọn Chuyên Khoa khám</label>
              <select 
                className="form-select"
                value={selectedSpecialtyId}
                onChange={(e) => {
                  setSelectedSpecialtyId(e.target.value);
                  setSelectedServiceId('');
                }}
              >
                <option value="">Tự động sắp xếp khoa khám (Khám đa khoa)</option>
                {specialtiesList.map(spec => (
                  <option key={spec.id} value={spec.id}>{spec.name}</option>
                ))}
              </select>
            </div>

            {/* DỊCH VỤ / GÓI KHÁM */}
            <div className="form-group">
              <label className="form-label">Chọn dịch vụ khám cụ thể</label>
              <select 
                className="form-select"
                value={selectedServiceId}
                onChange={(e) => setSelectedServiceId(e.target.value)}
              >
                <option value="">Khám lâm sàng / Tư vấn chung</option>
                {filteredServices.map(srv => (
                  <option key={srv.id} value={srv.id}>
                    {srv.name}{getListedPrice(srv) != null ? ` — ${getListedPrice(srv).toLocaleString('vi-VN')}đ` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* BÁC SĨ KHÁM */}
            <div className="form-group">
              <label className="form-label">Bác sĩ khám mong muốn</label>
              <select 
                className="form-select"
                value={selectedDoctorId}
                onChange={(e) => setSelectedDoctorId(e.target.value)}
              >
                <option value="any">Bác sĩ bất kỳ (Sắp xếp tự động)</option>
                {doctorsList.map(doc => (
                  <option key={doc.id} value={doc.id}>{doc.fullName}</option>
                ))}
              </select>
            </div>

            {/* NGÀY KHÁM */}
            <div className="form-group">
              <label className="form-label">Chọn ngày khám</label>
              <div className="date-scroll-nav no-scrollbar">
                {availableDates.map((d) => (
                  <label key={d.value} className={`date-item ${date === d.value ? 'selected' : ''}`}>
                    <input 
                      type="radio" 
                      name="date" 
                      value={d.value}
                      checked={date === d.value}
                      onChange={(e) => {
                        dateTouched.current = true;
                        setDate(e.target.value);
                      }}
                      className="hidden-input"
                    />
                    <span className="day-name">{d.dayName}</span>
                    <span className="day-num">{d.dayNum}</span>
                    <span className="month-name">{d.monthName}</span>
                  </label>
                ))}
              </div>
              {date && (
                <p className="form-field-helper text-green">{getFormattedDate(date)}</p>
              )}
            </div>

            {/* GIỜ KHÁM */}
            <div className="form-group">
              <label className="form-label">Chọn khung giờ khám</label>
              <div className="time-slots-grid">
                {timeSlots.map((slotTime) => {
                  const isFull =
                    fullSlots.has(`${selectedDoctorId}|${date}|${slotTime}`) ||
                    (busyByDoctorDate[`${selectedDoctorId}|${date}`] || []).some(
                      (b) => slotTime >= String(b.startTime).slice(0, 5) && slotTime < String(b.endTime).slice(0, 5),
                    );
                  const isPast = isTimeSlotPast(slotTime) || isFull;
                  return (
                    <label 
                      key={slotTime} 
                      className={`time-slot ${time === slotTime ? 'selected' : ''} ${isPast ? 'disabled' : ''}`}
                    >
                      <input 
                        type="radio" 
                        name="time" 
                        value={slotTime}
                        checked={time === slotTime}
                        onChange={(e) => setTime(e.target.value)}
                        disabled={isPast}
                        className="hidden-input"
                      />
                      <span className="time-text">{slotTime}</span>
                      <span className="slot-status">{isFull ? 'Đã kín' : isPast ? 'Đã qua' : 'Còn chỗ'}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {submitError && (
          <div className="booking-feedback booking-feedback-error">
            <AlertCircle size={16} />
            <span>{submitError}</span>
          </div>
        )}

        {submitSuccess && (
          <div className="booking-feedback booking-feedback-success">
            <Check size={16} />
            <span>{submitSuccess}</span>
          </div>
        )}

        {/* Tóm tắt giờ khám dự kiến: người dùng thấy ngay mà không phải mở "Thêm yêu cầu" */}
        {date && (
          <div className="booking-schedule-summary">
            <Clock size={16} />
            <span>
              {time ? (
                <>
                  Giờ khám dự kiến <b>{time}</b>, {getFormattedDate(date)}{selectedBranch ? ` · ${selectedBranch.name}` : ''}
                  {(new Date(`${date}T${time}:00`) - Date.now()) / 60000 < 60 && (
                    <small className="booking-schedule-summary__note">Giờ hẹn còn dưới 60 phút: đặt xong sẽ không hủy được trên app, cần gọi phòng khám.</small>
                  )}
                </>
              ) : (
                <>Ngày {getFormattedDate(date)} không còn khung giờ trống, vui lòng chọn ngày khác</>
              )}
            </span>
            {!showOptional && (
              <button type="button" className="booking-schedule-summary__change" onClick={() => setShowOptional(true)}>
                Đổi
              </button>
            )}
          </div>
        )}

        {/* NÚT SUBMIT */}
        <div className="form-actions-bar">
          <button 
            type="button" 
            onClick={handleSubmit} 
            className="btn btn-primary submit-booking-btn"
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Đang xử lý...' : 'Xác nhận đặt lịch ngay'}
          </button>
        </div>

        <div className="info-alert flex-align gap-2">
          <Info size={16} className="info-icon" />
          <p className="info-text">
            Bạn có thể hủy lịch hẹn miễn phí tại Trang chủ trước giờ hẹn ít nhất 60 phút; muốn đổi giờ thì hủy rồi đặt lịch mới.
          </p>
        </div>
      </div>
    </div>
  );
}
