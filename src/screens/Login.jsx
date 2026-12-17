import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, IdCard, ShieldAlert, ChevronLeft, MailCheck } from 'lucide-react';
import { apiService } from '../services/api';
import { isNativeMobileApp } from '../mobile/capacitorInit';
import { ThemeToggle } from '../components/ui';
import { useApp } from '../AppContext';

const PHONE_PATTERN = /^0\d{9}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_PATTERN = /^\d{6}$/;
const RESEND_SECONDS = 60;
const GOOGLE_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
const GOOGLE_CLIENT_ID =
  import.meta.env.VITE_GOOGLE_CLIENT_ID || '506643667310-r9u7425ui324en7kh17sskspj5e55kte.apps.googleusercontent.com';

/** +84 912 345 678 hoặc 0912345678 → 0912345678 */
const normalizePhone = (raw) => {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('84')) return `0${digits.slice(2)}`;
  return digits.startsWith('0') ? digits : `0${digits}`;
};

const CARE = [
  { letter: 'C', label: 'Toàn diện' },
  { letter: 'A', label: 'Liên tục' },
  { letter: 'R', label: 'Kết nối' },
  { letter: 'E', label: 'Dự phòng' },
];

function BrandHeader() {
  return (
    <div className="brand">
      <img className="brand__mark" src="/brand/dcare-mark-clear.png" alt="" draggable={false} />
      <div>
        <div className="brand__name">D-CARE</div>
        <div className="brand__tagline">An tâm từng nhịp sống</div>
      </div>
    </div>
  );
}

function GoogleButton({ onCredential }) {
  const ref = useRef(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const render = () => {
      if (cancelled || !window.google?.accounts?.id || !ref.current) return;
      window.google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: onCredential, ux_mode: 'popup' });
      ref.current.innerHTML = '';
      const width = Math.max(220, Math.min(400, Math.floor(ref.current.clientWidth || 320)));
      window.google.accounts.id.renderButton(ref.current, { theme: 'outline', size: 'large', shape: 'rectangular', text: 'continue_with', width });
      setReady(true);
    };
    let script = document.querySelector(`script[src="${GOOGLE_SCRIPT_SRC}"]`);
    if (!script) {
      script = document.createElement('script');
      script.src = GOOGLE_SCRIPT_SRC;
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', render);
    render();
    return () => {
      cancelled = true;
      script.removeEventListener('load', render);
    };
  }, [onCredential]);
  return (
    <div style={{ minHeight: 44, display: 'flex', justifyContent: 'center' }}>
      <div ref={ref} style={{ width: '100%', display: 'flex', justifyContent: 'center' }} />
      {!ready && <span className="hint">Đang tải Google...</span>}
    </div>
  );
}

/** Ô email + nút "Gửi mã" có đếm ngược gửi lại. */
function EmailCodeField({ email, onEmail, code, onCode, purpose, disabled, onError, onSent }) {
  const [wait, setWait] = useState(0);
  const [sending, setSending] = useState(false);
  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const send = async () => {
    const value = email.trim();
    if (!EMAIL_PATTERN.test(value)) return onError('Email không hợp lệ, ví dụ ten@gmail.com.');
    setSending(true);
    onError('');
    try {
      const res = await apiService.requestEmailCode(value, purpose);
      setWait(RESEND_SECONDS);
      onSent?.(res?.message);
    } catch (err) {
      const m = /(\d+) giây/.exec(err.message || '');
      if (m) setWait(Number(m[1]));
      onError(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <label className="field">
        <span className="field__label">Email (nhận mã xác thực) *</span>
        <div className="code-row">
          <input className="input" type="email" inputMode="email" autoComplete="email" placeholder="ten@gmail.com" value={email} onChange={(e) => onEmail(e.target.value)} disabled={disabled} />
          <button type="button" className="btn btn--outline" onClick={send} disabled={disabled || sending || wait > 0}>
            {sending ? 'Đang gửi...' : wait > 0 ? `Gửi lại ${wait}s` : 'Gửi mã'}
          </button>
        </div>
      </label>
      <label className="field">
        <span className="field__label">Mã xác thực 6 số *</span>
        <input
          className="input input--code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="••••••"
          value={code}
          onChange={(e) => onCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          disabled={disabled}
        />
      </label>
    </>
  );
}

export default function Login({ onLoggedIn, onGuest }) {
  const { toast } = useApp();
  const [mode, setMode] = useState('login'); // login | register | forgot
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [reg, setReg] = useState({ fullName: '', phone: '', email: '', code: '', password: '', confirm: '', dob: '', gender: 'MALE' });
  const [fp, setFp] = useState({ email: '', code: '', password: '', confirm: '' });
  const [info, setInfo] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const isNative = isNativeMobileApp();

  const finish = (data) => {
    if (!data?.accessToken) throw new Error('Đăng nhập thất bại. Vui lòng thử lại.');
    onLoggedIn(data);
  };

  const run = async (fn) => {
    setLoading(true);
    setError('');
    try {
      await fn();
    } catch (err) {
      setError(err.message || 'Không thể kết nối đến hệ thống.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = (e) => {
    e.preventDefault();
    const id = normalizePhone(phone);
    if (!PHONE_PATTERN.test(id)) return setError('Số điện thoại gồm 10 chữ số, ví dụ 0912 345 678.');
    if (!password) return setError('Vui lòng nhập mật khẩu.');
    run(async () => finish(await apiService.login(id, password)));
  };

  const handleRegister = (e) => {
    e.preventDefault();
    const id = normalizePhone(reg.phone);
    if (!reg.fullName.trim()) return setError('Vui lòng nhập họ tên chủ hộ.');
    if (!PHONE_PATTERN.test(id)) return setError('Số điện thoại gồm 10 chữ số, bắt đầu bằng 0.');
    if (!EMAIL_PATTERN.test(reg.email.trim())) return setError('Email không hợp lệ, ví dụ ten@gmail.com.');
    if (!CODE_PATTERN.test(reg.code)) return setError('Nhập mã 6 số đã gửi tới email của bạn.');
    if (reg.password.length < 6) return setError('Mật khẩu phải dài tối thiểu 6 ký tự.');
    if (reg.password !== reg.confirm) return setError('Mật khẩu nhập lại không khớp.');
    run(async () =>
      finish(
        await apiService.registerPatientAccount({
          fullName: reg.fullName.trim(),
          phone: id,
          email: reg.email.trim(),
          emailCode: reg.code,
          password: reg.password,
          dob: reg.dob,
          gender: reg.gender,
        }),
      ),
    );
  };

  const handleForgot = (e) => {
    e.preventDefault();
    if (!EMAIL_PATTERN.test(fp.email.trim())) return setError('Email không hợp lệ, ví dụ ten@gmail.com.');
    if (!CODE_PATTERN.test(fp.code)) return setError('Nhập mã 6 số đã gửi tới email của bạn.');
    if (fp.password.length < 6) return setError('Mật khẩu mới phải dài tối thiểu 6 ký tự.');
    if (fp.password !== fp.confirm) return setError('Mật khẩu nhập lại không khớp.');
    run(async () => {
      const res = await apiService.resetPasswordWithCode({ email: fp.email.trim(), code: fp.code, newPassword: fp.password });
      setFp({ email: '', code: '', password: '', confirm: '' });
      setMode('login');
      setInfo(res?.message || 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập.');
    });
  };

  const handleGoogle = (response) => {
    if (!response?.credential) return setError('Google không trả về mã xác thực. Vui lòng thử lại.');
    run(async () => finish(await apiService.loginWithGoogle(response.credential)));
  };

  const switchMode = (next) => {
    setError('');
    setInfo('');
    setMode(next);
  };
  const setRegField = (field) => (e) => setReg((r) => ({ ...r, [field]: e.target.value }));
  const setFpField = (field) => (e) => setFp((r) => ({ ...r, [field]: e.target.value }));
  const infoBox = info && (
    <div className="alert alert--success" role="status">
      <MailCheck size={18} />
      <span>{info}</span>
    </div>
  );

  return (
    <div className="screen screen--no-nav">
      <div className="login-top">
        <BrandHeader />
        <ThemeToggle />
      </div>

      {mode === 'login' && (
        <section className="hero">
          <span className="hero__pill">Hệ thống phòng khám bác sĩ gia đình</span>
          <h1 className="hero__title">Một bác sĩ riêng cho cả nhà</h1>
          <p className="hero__desc">Hồ sơ sức khỏe cả nhà, đặt lịch và khám từ xa trong một ứng dụng.</p>
          <div className="care-tiles">
            {CARE.map((c) => (
              <div key={c.letter} className="care-tile">
                <b>{c.letter}</b>
                <span>{c.label}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {mode === 'login' ? (
        <form className="auth-card" onSubmit={handleLogin} noValidate>
          <h2 className="auth-card__title">Đăng nhập / Đăng ký</h2>
          <label className="field">
            <span className="field__label">Số điện thoại</span>
            <div className="phone-input">
              <span className="phone-input__prefix">+84</span>
              <input
                className="input"
                inputMode="tel"
                autoComplete="username"
                placeholder="09xx xxx xxx"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                disabled={loading}
              />
            </div>
          </label>
          <label className="field">
            <span className="field__label">Mật khẩu</span>
            <input
              className="input"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
            />
          </label>
          <button type="button" className="link-btn link-btn--right" onClick={() => switchMode('forgot')}>
            Quên mật khẩu?
          </button>
          {infoBox}
          {error && (
            <div className="alert alert--error" role="alert">
              <ShieldAlert size={18} />
              <span>{error}</span>
            </div>
          )}
          <button type="submit" className="btn btn--primary btn--block" disabled={loading}>
            {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
          </button>
          <button
            type="button"
            className="btn btn--outline btn--block"
            onClick={() => toast('Định danh VNeID đang chờ kết nối với hệ thống định danh quốc gia.')}
          >
            <IdCard size={18} />
            Định danh bằng VNeID
          </button>
          {!isNative && <GoogleButton onCredential={handleGoogle} />}
          <p className="hint">
            Đồng bộ VNeID là tùy chọn. Dữ liệu được bảo vệ theo Nghị định 13/2023/NĐ-CP.
          </p>
        </form>
      ) : mode === 'forgot' ? (
        <form className="auth-card" onSubmit={handleForgot} noValidate>
          <div className="progress-head">
            <button type="button" className="icon-btn" onClick={() => switchMode('login')} aria-label="Quay lại đăng nhập">
              <ChevronLeft size={21} />
            </button>
            <h2 className="auth-card__title">Quên mật khẩu</h2>
          </div>
          <p className="hint">Nhập email đã đăng ký. D-CARE gửi mã 6 số để bạn đặt mật khẩu mới.</p>
          <EmailCodeField
            email={fp.email}
            onEmail={(v) => setFp((r) => ({ ...r, email: v }))}
            code={fp.code}
            onCode={(v) => setFp((r) => ({ ...r, code: v }))}
            purpose="RESET_PASSWORD"
            disabled={loading}
            onError={setError}
            onSent={(m) => setInfo(m || 'Đã gửi mã tới email.')}
          />
          <div className="form-grid">
            <label className="field">
              <span className="field__label">Mật khẩu mới *</span>
              <input className="input" type="password" autoComplete="new-password" placeholder="Tối thiểu 6 ký tự" value={fp.password} onChange={setFpField('password')} disabled={loading} />
            </label>
            <label className="field">
              <span className="field__label">Nhập lại *</span>
              <input className="input" type="password" autoComplete="new-password" value={fp.confirm} onChange={setFpField('confirm')} disabled={loading} />
            </label>
          </div>
          {infoBox}
          {error && (
            <div className="alert alert--error" role="alert">
              <ShieldAlert size={18} />
              <span>{error}</span>
            </div>
          )}
          <button type="submit" className="btn btn--primary btn--block" disabled={loading}>
            {loading ? 'Đang cập nhật...' : 'Đặt lại mật khẩu'}
          </button>
        </form>
      ) : (
        <form className="auth-card" onSubmit={handleRegister} noValidate>
          <div className="progress-head">
            <button type="button" className="icon-btn" onClick={() => switchMode('login')} aria-label="Quay lại đăng nhập">
              <ChevronLeft size={21} />
            </button>
            <h2 className="auth-card__title">Tạo hồ sơ hộ gia đình</h2>
          </div>
          <p className="hint">Bắt đầu bằng hồ sơ chủ hộ. Sau đó bạn thêm bố mẹ, vợ chồng, con vào cùng tài khoản.</p>
          <label className="field">
            <span className="field__label">Họ và tên chủ hộ *</span>
            <input className="input" autoComplete="name" placeholder="Nguyễn Minh An" value={reg.fullName} onChange={setRegField('fullName')} disabled={loading} />
          </label>
          <label className="field">
            <span className="field__label">Số điện thoại (dùng để đăng nhập) *</span>
            <div className="phone-input">
              <span className="phone-input__prefix">+84</span>
              <input className="input" inputMode="tel" autoComplete="tel" placeholder="09xx xxx xxx" value={reg.phone} onChange={setRegField('phone')} disabled={loading} />
            </div>
          </label>
          <EmailCodeField
            email={reg.email}
            onEmail={(v) => setReg((r) => ({ ...r, email: v }))}
            code={reg.code}
            onCode={(v) => setReg((r) => ({ ...r, code: v }))}
            purpose="REGISTER"
            disabled={loading}
            onError={setError}
            onSent={(m) => setInfo(m || 'Đã gửi mã tới email.')}
          />
          <div className="form-grid">
            <label className="field">
              <span className="field__label">Mật khẩu *</span>
              <input className="input" type="password" autoComplete="new-password" placeholder="Tối thiểu 6 ký tự" value={reg.password} onChange={setRegField('password')} disabled={loading} />
            </label>
            <label className="field">
              <span className="field__label">Nhập lại *</span>
              <input className="input" type="password" autoComplete="new-password" value={reg.confirm} onChange={setRegField('confirm')} disabled={loading} />
            </label>
          </div>
          <div className="form-grid">
            <label className="field">
              <span className="field__label">Ngày sinh</span>
              <input className="input" type="date" value={reg.dob} onChange={setRegField('dob')} disabled={loading} />
            </label>
            <label className="field">
              <span className="field__label">Giới tính</span>
              <select className="select" value={reg.gender} onChange={setRegField('gender')} disabled={loading}>
                <option value="MALE">Nam</option>
                <option value="FEMALE">Nữ</option>
                <option value="OTHER">Khác</option>
              </select>
            </label>
          </div>
          {infoBox}
          {error && (
            <div className="alert alert--error" role="alert">
              <ShieldAlert size={18} />
              <span>{error}</span>
            </div>
          )}
          <button type="submit" className="btn btn--primary btn--block" disabled={loading}>
            {loading ? 'Đang tạo tài khoản...' : 'Tạo tài khoản'}
          </button>
        </form>
      )}

      {mode === 'login' && (
        <>
          <button type="button" className="mint-bar" onClick={() => switchMode('register')}>
            Mới dùng D-CARE? Tạo hồ sơ hộ gia đình <ArrowRight size={18} />
          </button>
          <p className="text-link-row">
            Chỉ cần đặt một lịch khám?{' '}
            <button type="button" onClick={onGuest}>
              Đặt lịch không cần tài khoản
            </button>
          </p>
        </>
      )}
    </div>
  );
}
