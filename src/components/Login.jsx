import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Phone, ShieldAlert } from 'lucide-react';
import { apiService } from '../services/api';
import { isNativeMobileApp } from '../mobile/capacitorInit';
import './Login.css';

const PHONE_PATTERN = /^0\d{9}$/;
const GOOGLE_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
const GOOGLE_CLIENT_ID =
  import.meta.env.VITE_GOOGLE_CLIENT_ID ||
  '506643667310-r9u7425ui324en7kh17sskspj5e55kte.apps.googleusercontent.com';

export default function Login({ onLoginSuccess, onGuestBooking }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [identity, setIdentity] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleReady, setGoogleReady] = useState(false);
  const isNative = isNativeMobileApp();
  const googleButtonRef = useRef(null);

  const [reg, setReg] = useState({ fullName: '', phone: '', password: '', confirm: '', dob: '', gender: 'MALE' });
  const setRegField = (field) => (e) => setReg((prev) => ({ ...prev, [field]: e.target.value }));

  useEffect(() => {
    let cancelled = false;

    const handleGoogleCredential = async (response) => {
      if (!response?.credential) {
        setError('Google không trả về mã xác thực. Vui lòng thử lại.');
        return;
      }

      setLoading(true);
      setError('');

      try {
        const data = await apiService.loginWithGoogle(response.credential);
        if (data?.accessToken) {
          onLoginSuccess(data);
        } else {
          setError('Đăng nhập bằng Google thất bại. Vui lòng thử lại.');
        }
      } catch (err) {
        setError(err.message || 'Không thể đăng nhập bằng Google.');
      } finally {
        setLoading(false);
      }
    };

    // Google chặn OAuth trong WebView của app Android: chỉ dùng Google trên web
    if (isNative) return undefined;

    const renderGoogleButton = () => {
      if (cancelled || !window.google?.accounts?.id || !googleButtonRef.current) {
        return;
      }

      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleGoogleCredential,
        ux_mode: 'popup',
        auto_select: false,
        cancel_on_tap_outside: true,
      });

      googleButtonRef.current.innerHTML = '';
      const containerWidth = googleButtonRef.current.clientWidth || 316;
      const buttonWidth = Math.max(220, Math.min(316, Math.floor(containerWidth) - 4));
      window.google.accounts.id.renderButton(googleButtonRef.current, {
        theme: 'outline',
        size: 'large',
        type: 'standard',
        shape: 'rectangular',
        text: buttonWidth < 300 ? 'signin_with' : 'continue_with',
        logo_alignment: 'left',
        width: buttonWidth,
      });
      setGoogleReady(true);
    };

    const existingScript = document.querySelector(`script[src="${GOOGLE_SCRIPT_SRC}"]`);
    if (existingScript) {
      existingScript.addEventListener('load', renderGoogleButton);
      renderGoogleButton();
      return () => {
        cancelled = true;
        existingScript.removeEventListener('load', renderGoogleButton);
      };
    }

    const script = document.createElement('script');
    script.src = GOOGLE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = renderGoogleButton;
    script.onerror = () => {
      if (!cancelled) {
        setGoogleReady(false);
        setError('Không tải được Google Sign-In. Kiểm tra mạng hoặc cấu hình OAuth.');
      }
    };
    document.head.appendChild(script);

    return () => {
      cancelled = true;
    };
  }, [onLoginSuccess, isNative, mode]);

  const switchMode = (next) => {
    setError('');
    setMode(next);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const loginId = identity.trim();
    if (!loginId || !password) {
      setError('Vui lòng nhập số điện thoại và mật khẩu.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const data = await apiService.login(loginId, password);
      if (data?.accessToken) {
        onLoginSuccess(data);
      } else {
        setError('Đăng nhập thất bại. Vui lòng thử lại.');
      }
    } catch (err) {
      setError(err.message || 'Không thể kết nối đến hệ thống.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    const phone = reg.phone.replace(/\D/g, '');
    if (!reg.fullName.trim()) return setError('Vui lòng nhập họ tên.');
    if (!PHONE_PATTERN.test(phone)) return setError('Số điện thoại gồm 10 chữ số, bắt đầu bằng 0.');
    if (reg.password.length < 6) return setError('Mật khẩu phải dài tối thiểu 6 ký tự.');
    if (reg.password !== reg.confirm) return setError('Mật khẩu nhập lại không khớp.');

    setLoading(true);
    setError('');
    try {
      const data = await apiService.registerPatientAccount({
        fullName: reg.fullName.trim(),
        phone,
        password: reg.password,
        dob: reg.dob,
        gender: reg.gender,
      });
      onLoginSuccess(data);
    } catch (err) {
      setError(err.message || 'Không đăng ký được. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-card shadow-card">
        <div className="login-header">
          <div className="login-logo">
            <img className="brand-logo-img" src="/brand/dcare-mark.png" alt="D-CARE" draggable={false} />
          </div>
          <h1 className="login-title">DAO CARE</h1>
          <p className="login-subtitle">{mode === 'register' ? 'Tạo tài khoản bệnh nhân' : 'Cổng Thông Tin Bệnh Nhân'}</p>
        </div>

        {error && (
          <div className="error-banner flex-align gap-2" role="alert">
            <ShieldAlert size={18} className="rose-text" />
            <span>{error}</span>
          </div>
        )}

        {mode === 'login' ? (
          <div className="login-form">
            <button
              type="button"
              className="btn btn-primary w-full guest-booking-cta"
              onClick={onGuestBooking}
              disabled={loading}
            >
              <span>Đặt lịch nhanh không cần tài khoản</span>
              <ArrowRight size={16} />
            </button>

            <div className="login-divider">
              <span>Hoặc đăng nhập</span>
            </div>

            <form onSubmit={handleSubmit} className="login-form">
              <div className="form-group">
                <label htmlFor="loginPhone">Số điện thoại</label>
                <input
                  type="text"
                  id="loginPhone"
                  inputMode="tel"
                  autoComplete="username"
                  value={identity}
                  onChange={(e) => setIdentity(e.target.value)}
                  placeholder="09xxxxxxxx"
                  disabled={loading}
                />
              </div>

              <div className="form-group">
                <label htmlFor="loginPassword">Mật khẩu</label>
                <input
                  type="password"
                  id="loginPassword"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  disabled={loading}
                />
              </div>

              <button type="submit" className="btn btn-primary login-submit-btn w-full" disabled={loading}>
                {loading ? (
                  <span className="spinner">Đang đăng nhập...</span>
                ) : (
                  <>
                    <span>Đăng nhập</span>
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </form>

            <div className="toggle-auth-view">
              <span>Chưa có tài khoản? </span>
              <button type="button" className="toggle-link-btn" onClick={() => switchMode('register')} disabled={loading}>
                Đăng ký bằng số điện thoại
              </button>
            </div>

            {!isNative && (
              <>
                <div className="login-divider">
                  <span>hoặc</span>
                </div>
                <div className="google-button-shell">
                  <div ref={googleButtonRef} className="google-button-host" aria-hidden={!googleReady} />
                  {!googleReady && (
                    <button type="button" className="btn btn-google google-loading-button w-full" disabled>
                      Đang tải Google...
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        ) : (
          <form onSubmit={handleRegister} className="login-form">
            <div className="form-group">
              <label htmlFor="regFullName">Họ và tên *</label>
              <input
                type="text"
                id="regFullName"
                autoComplete="name"
                value={reg.fullName}
                onChange={setRegField('fullName')}
                placeholder="Nguyễn Văn A"
                disabled={loading}
              />
            </div>

            <div className="form-group">
              <label htmlFor="regPhone">Số điện thoại (dùng để đăng nhập) *</label>
              <input
                type="tel"
                id="regPhone"
                inputMode="tel"
                autoComplete="tel"
                maxLength={10}
                value={reg.phone}
                onChange={setRegField('phone')}
                placeholder="09xxxxxxxx"
                disabled={loading}
              />
            </div>

            <div className="form-grid">
              <div className="form-group">
                <label htmlFor="regPassword">Mật khẩu *</label>
                <input
                  type="password"
                  id="regPassword"
                  autoComplete="new-password"
                  value={reg.password}
                  onChange={setRegField('password')}
                  placeholder="Tối thiểu 6 ký tự"
                  disabled={loading}
                />
              </div>
              <div className="form-group">
                <label htmlFor="regConfirm">Nhập lại *</label>
                <input
                  type="password"
                  id="regConfirm"
                  autoComplete="new-password"
                  value={reg.confirm}
                  onChange={setRegField('confirm')}
                  placeholder="Nhập lại mật khẩu"
                  disabled={loading}
                />
              </div>
            </div>

            <div className="form-grid">
              <div className="form-group">
                <label htmlFor="regDob">Ngày sinh</label>
                <input type="date" id="regDob" value={reg.dob} onChange={setRegField('dob')} disabled={loading} />
              </div>
              <div className="form-group">
                <label htmlFor="regGender">Giới tính</label>
                <select id="regGender" value={reg.gender} onChange={setRegField('gender')} disabled={loading}>
                  <option value="MALE">Nam</option>
                  <option value="FEMALE">Nữ</option>
                  <option value="OTHER">Khác</option>
                </select>
              </div>
            </div>

            <p className="register-hint">
              Cả gia đình dùng chung một tài khoản: sau khi đăng nhập, bạn có thể thêm hồ sơ cho bố mẹ, con cái.
            </p>

            <button type="submit" className="btn btn-primary login-submit-btn w-full" disabled={loading}>
              {loading ? (
                <span className="spinner">Đang tạo tài khoản...</span>
              ) : (
                <>
                  <span>Tạo tài khoản</span>
                  <ArrowRight size={16} />
                </>
              )}
            </button>

            <div className="toggle-auth-view">
              <span>Đã có tài khoản? </span>
              <button type="button" className="toggle-link-btn" onClick={() => switchMode('login')} disabled={loading}>
                Đăng nhập
              </button>
            </div>
          </form>
        )}

        <div className="login-footer">
          <p className="support-hotline">
            <Phone size={14} />
            Quên mật khẩu hoặc cần hỗ trợ: <strong>1900 6060</strong>
          </p>
        </div>
      </div>
    </div>
  );
}
