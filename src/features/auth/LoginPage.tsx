import { useState } from 'react';
import { ArrowRight, LoaderCircle, Sparkles } from 'lucide-react';
import { emailLogin } from './auth-api';
import { setSession } from './session';

interface LoginPageProps {
  onAuthenticated: () => void;
}

export function LoginPage({ onAuthenticated }: LoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!email.trim() || !password || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await emailLogin(email.trim(), password);
      setSession(result.token, result.user);
      onAuthenticated();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '登录失败，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="login-shell">
      <div className="login-glow login-glow--left" aria-hidden="true" />
      <div className="login-glow login-glow--right" aria-hidden="true" />
      <section className="login-card" aria-label="登录无限融合">
        <a className="login-brand" href="/" aria-label="无限融合">
          <span className="brand-mark"><Sparkles size={17} /></span>
          <span>无限融合</span>
        </a>
        <span className="login-kicker">ENTER THE FUSION REALM</span>
        <h1>进入融合台</h1>
        <p>输入邮箱和密码。首次使用会自动创建账户，之后用同一邮箱和密码登录。</p>
        <form
          className="login-form"
          onSubmit={(event) => { event.preventDefault(); void submit(); }}
        >
          <label className="login-field">
            <span>邮箱</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              required
              disabled={submitting}
            />
          </label>
          <label className="login-field">
            <span>密码</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="输入密码"
              autoComplete="current-password"
              required
              disabled={submitting}
            />
          </label>
          {error && <p className="login-error" role="alert">{error}</p>}
          <button type="submit" className="login-submit" disabled={submitting || !email.trim() || !password}>
            {submitting ? <LoaderCircle size={16} className="spin" /> : <ArrowRight size={16} />}
            {submitting ? '正在进入…' : '登录 / 自动注册'}
          </button>
        </form>
        <small className="login-note">用户名默认为邮箱前缀；生成记录只属于当前邮箱账户。</small>
      </section>
    </main>
  );
}
