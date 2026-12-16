import React, { useState, useEffect } from 'react';
import { User, Search, LogOut, ArrowRight, UserPlus, ArrowLeft } from 'lucide-react';
import { apiService, formatDbDateToDisplay } from '../services/api';
import './PatientSelect.css';

const EMPTY_MEMBER = { fullName: '', dob: '', gender: 'FEMALE', phone: '' };

/**
 * Chọn hồ sơ khám của tài khoản. Cả gia đình dùng chung 1 tài khoản/1 SĐT, mỗi người 1 hồ sơ.
 * autoSelectSingle: vào thẳng khi tài khoản chỉ có 1 hồ sơ (sau đăng nhập).
 * onBack: có khi mở từ trong app để đổi hồ sơ.
 */
export default function PatientSelect({ onPatientSelect, onLogout, onBack, autoSelectSingle = false, currentPatientId }) {
  const [patients, setPatients] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [member, setMember] = useState(EMPTY_MEMBER);
  const [saving, setSaving] = useState(false);
  const account = apiService.getStoredAccount();

  useEffect(() => {
    // Register unauthorized listener to handle session expiration cleanly
    apiService.registerOnUnauthorized(() => {
      onLogout();
    });

    let cancelled = false;
    apiService.getPatientsList()
      .then(data => {
        if (cancelled) return;
        const list = data || [];
        if (autoSelectSingle && list.length === 1) {
          onPatientSelect(list[0]);
          return;
        }
        setPatients(list);
        setAdding(list.length === 0);
        setLoading(false);
      })
      .catch(err => {
        if (cancelled) return;
        console.error('Failed to fetch patients:', err);
        const stored = apiService.getStoredPatientProfiles();
        setPatients(stored);
        setError(stored.length ? '' : 'Không tải được danh sách hồ sơ. Vui lòng thử lại.');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onLogout]);

  const memberPhone = account.phone || member.phone.replace(/\D/g, '');

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!member.fullName.trim()) return setError('Vui lòng nhập họ tên người nhà.');
    if (!member.dob) return setError('Vui lòng nhập ngày sinh để phân biệt các hồ sơ trong gia đình.');
    if (!/^0\d{9}$/.test(memberPhone)) return setError('Số điện thoại gồm 10 chữ số, bắt đầu bằng 0.');
    setSaving(true);
    setError('');
    try {
      const created = await apiService.createPatient({
        fullName: member.fullName.trim(),
        dob: member.dob,
        gender: member.gender,
        phone: memberPhone,
        // Tài khoản Google sở hữu hồ sơ theo email
        email: account.phone ? undefined : account.email || undefined,
      });
      setPatients((prev) => [...prev, created]);
      setMember(EMPTY_MEMBER);
      setAdding(false);
    } catch (err) {
      setError(err.message || 'Không tạo được hồ sơ người nhà.');
    } finally {
      setSaving(false);
    }
  };

  const filteredPatients = patients.filter(p => {
    const nameMatch = p.fullName?.toLowerCase().includes(searchQuery.toLowerCase());
    const phoneMatch = p.phone?.includes(searchQuery);
    const codeMatch = p.patientCode?.toLowerCase().includes(searchQuery.toLowerCase());
    return nameMatch || phoneMatch || codeMatch;
  });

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

  const formatGender = (gender) => {
    if (gender === 'MALE') return 'Nam';
    if (gender === 'FEMALE') return 'Nữ';
    if (gender === 'OTHER') return 'Khác';
    return 'Chưa rõ';
  };

  const getFormattedDob = (dobString) => formatDbDateToDisplay(dobString);

  return (
    <div className="patient-select-container">
      <div className="patient-select-card shadow-card">
        <div className="patient-select-header">
          <div className="select-logo">
            <img className="brand-logo-img" src="/brand/dcare-mark.png" alt="D-CARE" draggable={false} />
          </div>
          <h2 className="select-title">Hồ sơ khám của gia đình</h2>
          <p className="select-subtitle">
            Chọn người cần đặt lịch hoặc xem kết quả. Cả nhà dùng chung một tài khoản
            {account.phone ? ` (${account.phone})` : ''}.
          </p>
        </div>

        {/* Search Input */}
        {patients.length > 3 && <div className="search-box">
          <Search size={18} className="search-icon" />
          <input
            type="text"
            placeholder="Tìm theo tên, SĐT hoặc mã BN..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>}

        {error && <div className="error-banner">{error}</div>}

        {/* Patients List */}
        <div className="patients-list-wrapper">
          {loading ? (
            <div className="select-loading">Đang tải hồ sơ...</div>
          ) : filteredPatients.length > 0 ? (
            <div className="patients-grid">
              {filteredPatients.map(p => (
                <div
                  key={p.id}
                  className={`patient-card-item${p.id === currentPatientId ? ' is-current' : ''}`}
                  onClick={() => onPatientSelect(p)}
                >
                  <div className="patient-card-avatar">
                    <User size={20} />
                  </div>
                  <div className="patient-card-details">
                    <h4 className="patient-card-name">{p.fullName}</h4>
                    <div className="patient-card-meta">
                      <span className="patient-code-badge">{p.patientCode}</span>
                      <span className="patient-meta-text">
                        {formatGender(p.gender)} • {getAge(p.dob)} tuổi
                      </span>
                    </div>
                    <div className="patient-card-contact">
                      <span>SĐT: {p.phone || 'Chưa cập nhật'}</span>
                      {p.dob && <span className="dob-text">NS: {getFormattedDob(p.dob)}</span>}
                    </div>
                  </div>
                  <div className="patient-card-action">
                    <ArrowRight size={18} className="action-arrow" />
                  </div>
                </div>
              ))}
            </div>
          ) : patients.length > 0 ? (
            <div className="empty-patients text-center">
              Không tìm thấy hồ sơ nào khớp với từ khóa "{searchQuery}"
            </div>
          ) : (
            <div className="empty-patients text-center">Tài khoản chưa có hồ sơ khám. Hãy tạo hồ sơ đầu tiên bên dưới.</div>
          )}
        </div>

        {!loading && (adding ? (
          <form className="add-member-form" onSubmit={handleAddMember}>
            <h4 className="add-member-title">Thêm hồ sơ người nhà</h4>
            <div className="form-group">
              <label htmlFor="memberName">Họ và tên *</label>
              <input id="memberName" value={member.fullName} placeholder="Nguyễn Thị B"
                onChange={(e) => setMember({ ...member, fullName: e.target.value })} disabled={saving} />
            </div>
            <div className="add-member-grid">
              <div className="form-group">
                <label htmlFor="memberDob">Ngày sinh *</label>
                <input id="memberDob" type="date" value={member.dob}
                  onChange={(e) => setMember({ ...member, dob: e.target.value })} disabled={saving} />
              </div>
              <div className="form-group">
                <label htmlFor="memberGender">Giới tính</label>
                <select id="memberGender" value={member.gender}
                  onChange={(e) => setMember({ ...member, gender: e.target.value })} disabled={saving}>
                  <option value="MALE">Nam</option>
                  <option value="FEMALE">Nữ</option>
                  <option value="OTHER">Khác</option>
                </select>
              </div>
            </div>
            {account.phone ? (
              <p className="add-member-note">Dùng chung số điện thoại {account.phone} của tài khoản.</p>
            ) : (
              <div className="form-group">
                <label htmlFor="memberPhone">Số điện thoại liên hệ *</label>
                <input id="memberPhone" type="tel" maxLength={10} value={member.phone} placeholder="09xxxxxxxx"
                  onChange={(e) => setMember({ ...member, phone: e.target.value })} disabled={saving} />
              </div>
            )}
            <div className="add-member-actions">
              {patients.length > 0 && (
                <button type="button" className="btn btn-muted" onClick={() => { setAdding(false); setError(''); }} disabled={saving}>
                  Hủy
                </button>
              )}
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Đang lưu...' : 'Lưu hồ sơ'}
              </button>
            </div>
          </form>
        ) : (
          <button type="button" className="add-member-btn" onClick={() => setAdding(true)}>
            <UserPlus size={16} />
            <span>Thêm hồ sơ người nhà (bố mẹ, con...)</span>
          </button>
        ))}

        {/* Footer Actions */}
        <div className="patient-select-footer">
          {onBack && (
            <button onClick={onBack} className="select-logout-btn btn btn-muted">
              <ArrowLeft size={16} />
              <span>Quay lại</span>
            </button>
          )}
          <button onClick={onLogout} className="select-logout-btn btn btn-muted">
            <LogOut size={16} />
            <span>Đăng xuất tài khoản</span>
          </button>
        </div>
      </div>
    </div>
  );
}
