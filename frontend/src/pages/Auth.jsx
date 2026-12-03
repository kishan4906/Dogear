import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Turnstile } from '@marsidev/react-turnstile';
import { api } from '../api';
import { useAuth } from '../AuthContext';
import './Auth.css';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Same rules as before (required, valid email, 8+ chars on signup), now shown inline.
function validate(field, value, isSignup) {
  if (field === 'email') {
    if (!value.trim()) return 'Enter your email address';
    if (!EMAIL_RE.test(value)) return 'Enter a valid email address';
  }
  if (field === 'password') {
    if (!value) return 'Enter your password';
    if (isSignup && value.length < 8) return 'Use at least 8 characters';
  }
  return '';
}

const Logo = () => (
  <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
    <path d="M2 8c5-2.4 9-2 14 1.2V27C11 24 7 23.6 2 26z" fill="#fff" />
    <path d="M30 8c-5-2.4-9-2-14 1.2V27c5-3 9-3.4 14-1z" fill="#dfe2f7" />
    <path d="M30 8v6l-5.5-5.6z" fill="#a5acf2" />
  </svg>
);

const Eye = ({ off }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
    {off && <path d="M4 4l16 16" />}
  </svg>
);

export default function Auth({ mode }) {
  const isSignup = mode === 'signup';
  const { login } = useAuth();
  const navigate = useNavigate();
  const turnstileRef = useRef(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState({ email: false, password: false });
  const [captchaToken, setCaptchaToken] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const emailError = touched.email ? validate('email', email, isSignup) : '';
  const passwordError = touched.password ? validate('password', password, isSignup) : '';
  const touch = (field) => setTouched((t) => ({ ...t, [field]: true }));

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setTouched({ email: true, password: true });

    if (validate('email', email, isSignup) || validate('password', password, isSignup)) return;

    if (isSignup && !captchaToken) {
      setError('Please complete the CAPTCHA first');
      return;
    }

    setBusy(true);
    try {
      const body = isSignup ? { email, password, turnstileToken: captchaToken } : { email, password };
      const data = await api(isSignup ? '/auth/signup' : '/auth/login', { method: 'POST', body });
      login(data.token);
      navigate('/');
    } catch (err) {
      setError(err.message);
      // A CAPTCHA token works only once, so get a fresh one after any failure.
      if (isSignup) {
        setCaptchaToken(null);
        turnstileRef.current?.reset();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <aside className="auth-hero">
        <div className="auth-brand"><Logo /> Dogear</div>

        <div>
          <h2>Pick up exactly where you left off.</h2>
          <p className="auth-lede">
            Upload your books, keep your place, and ask an AI study partner about anything you don't understand.
          </p>

          <div className="auth-art" aria-hidden="true">
            <div className="auth-page-back" />
            <div className="auth-page-wrap">
              <div className="auth-page-front">
                <span className="line w90" />
                <span className="line w75" />
                <span className="line hl w85" />
                <span className="line w60" />
                <span className="line w80" />
                <span className="line w50" />
              </div>
            </div>
            <div className="auth-chip"><i /> Resume where you stopped</div>
          </div>
        </div>

        <p className="auth-foot">Your library is private to you.</p>
      </aside>

      <main className="auth-panel">
        <div className="auth-wrap">
          <h1>{isSignup ? 'Create your account' : 'Welcome back'}</h1>
          <p className="auth-sub">{isSignup ? 'Start your journey with us.' : 'Log in to continue reading.'}</p>

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <label className="auth-field">
              Email
              <input
                className={`auth-input${emailError ? ' invalid' : ''}`}
                type="email"
                value={email}
                placeholder="you@example.com"
                autoComplete="email"
                aria-invalid={!!emailError}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={() => touch('email')}
              />
              {emailError && <span className="auth-fielderr">{emailError}</span>}
            </label>

            <label className="auth-field">
              Password
              <span className="auth-inputwrap">
                <input
                  className={`auth-input has-toggle${passwordError ? ' invalid' : ''}`}
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  placeholder={isSignup ? 'At least 8 characters' : 'Your password'}
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                  aria-invalid={!!passwordError}
                  onChange={(e) => setPassword(e.target.value)}
                  onBlur={() => touch('password')}
                />
                <button
                  type="button"
                  className="auth-toggle"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  <Eye off={showPassword} />
                </button>
              </span>
              {passwordError && <span className="auth-fielderr">{passwordError}</span>}
              {isSignup && !passwordError && (
                <span className={`auth-hint${password.length >= 8 ? ' ok' : ''}`}>
                  {password.length >= 8 ? '\u2713 ' : ''}At least 8 characters
                </span>
              )}
            </label>

            {isSignup && (
              <div className="auth-captcha">
                <Turnstile
                  ref={turnstileRef}
                  siteKey={import.meta.env.VITE_TURNSTILE_SITE_KEY}
                  options={{ theme: 'light', size: 'flexible' }}
                  onSuccess={setCaptchaToken}
                  onExpire={() => setCaptchaToken(null)}
                />
              </div>
            )}

            {error && <div className="auth-alert" role="alert">{error}</div>}

            <button className={`auth-btn${busy ? ' loading' : ''}`} disabled={busy}>
              {busy && <span className="auth-spinner" />}
              {busy ? 'Please wait' : isSignup ? 'Create account' : 'Log in'}
            </button>
          </form>

          <p className="auth-switch">
            {isSignup ? (
              <>Already have an account? <Link to="/login">Log in</Link></>
            ) : (
              <>New to Dogear? <Link to="/signup">Create an account</Link></>
            )}
          </p>
        </div>
      </main>
    </div>
  );
}
