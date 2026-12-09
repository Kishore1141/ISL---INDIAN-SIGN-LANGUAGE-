import { useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Hand, Mail, Lock, Eye, EyeOff } from "lucide-react";
import Logo from "../components/Logo.jsx";
import { Button, Notice } from "../components/ui.jsx";

function AuthIllustration({ mode }) {
  const reduce = useReducedMotion();
  return (
    <div className="relative hidden h-full min-h-[480px] overflow-hidden rounded-3xl border border-white/10 bg-navy-950/40 lg:block" aria-hidden="true">
      <motion.div className="absolute -left-10 top-10 h-72 w-72 rounded-full bg-cyanx/25 blur-3xl" animate={reduce ? undefined : { x: [0, 30, 0], y: [0, 20, 0] }} transition={{ duration: 12, repeat: Infinity }} />
      <motion.div className="absolute -right-10 bottom-10 h-72 w-72 rounded-full bg-violetx/25 blur-3xl" animate={reduce ? undefined : { x: [0, -30, 0], y: [0, -20, 0] }} transition={{ duration: 14, repeat: Infinity }} />
      <div className="relative flex h-full flex-col items-center justify-center p-10 text-center">
        <motion.div className="grid h-40 w-40 place-items-center rounded-[2.5rem] bg-gradient-to-br from-cyanx to-violetx text-navy-900 shadow-glow" animate={reduce ? undefined : { rotate: [0, -4, 4, 0] }} transition={{ duration: 6, repeat: Infinity }}>
          <Hand size={80} strokeWidth={1.5} />
        </motion.div>
        <p className="mt-8 font-display text-2xl font-extrabold">{mode === "login" ? "Welcome back" : "Start translating"}</p>
        <p className="mt-2 max-w-xs text-sm text-muted">Signs in, words out. Accounts are not connected in this build, so nothing is stored when you submit.</p>
        <div className="mt-8 flex gap-2">
          {[0, 1, 2, 3].map((i) => (
            <motion.span key={i} className="h-1.5 w-8 rounded-full bg-gradient-to-r from-cyanx to-violetx" animate={reduce ? undefined : { opacity: [0.25, 1, 0.25] }} transition={{ duration: 2, repeat: Infinity, delay: i * 0.3 }} />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function Auth({ mode = "login" }) {
  const isLogin = mode === "login";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [remember, setRemember] = useState(false);
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [forgot, setForgot] = useState(false);

  function validate() {
    const e = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.email = "Enter a valid email address.";
    if (password.length < 8) e.password = "Use at least 8 characters.";
    if (!isLogin && confirm !== password) e.confirm = "Passwords do not match.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  function submit(ev) {
    ev.preventDefault();
    setSubmitted(false);
    if (validate()) setSubmitted(true);
  }

  const field = "focus-ring mt-1.5 w-full rounded-xl border border-slate-500/30 bg-white/5 py-3 pl-10 pr-3 text-slate-100 placeholder:text-slate-500";

  return (
    <div className="ambient flex min-h-screen items-center justify-center px-4 py-10">
      <div className="grid w-full max-w-5xl gap-8 lg:grid-cols-2">
        <AuthIllustration mode={mode} />
        <div className="glass rounded-3xl p-6 shadow-glass sm:p-10">
          <Link to="/" className="focus-ring inline-block rounded-lg"><Logo size={30} /></Link>
          <h1 className="mt-8 font-display text-3xl font-extrabold">{isLogin ? "Sign in" : "Create your account"}</h1>
          <p className="mt-2 text-sm text-muted">{isLogin ? "Use your email and password." : "It takes a minute. Use a password of at least 8 characters."}</p>

          <form onSubmit={submit} noValidate className="mt-8 space-y-5" aria-describedby="auth-status">
            <div>
              <label htmlFor="email" className="text-sm font-medium text-slate-200">Email</label>
              <div className="relative">
                <Mail size={16} className="pointer-events-none absolute left-3.5 top-[1.1rem] text-muted" aria-hidden="true" />
                <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!errors.email} aria-describedby={errors.email ? "email-err" : undefined} className={field} placeholder="you@example.com" />
              </div>
              {errors.email ? <p id="email-err" className="mt-1 text-xs text-red-300">{errors.email}</p> : null}
            </div>
            <div>
              <label htmlFor="password" className="text-sm font-medium text-slate-200">Password</label>
              <div className="relative">
                <Lock size={16} className="pointer-events-none absolute left-3.5 top-[1.1rem] text-muted" aria-hidden="true" />
                <input id="password" type={show ? "text" : "password"} autoComplete={isLogin ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!errors.password} aria-describedby={errors.password ? "pw-err" : undefined} className={`${field} pr-11`} />
                <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="focus-ring absolute right-2 top-[0.6rem] grid h-9 w-9 place-items-center rounded-lg text-muted hover:text-white">
                  {show ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {errors.password ? <p id="pw-err" className="mt-1 text-xs text-red-300">{errors.password}</p> : null}
            </div>
            {!isLogin ? (
              <div>
                <label htmlFor="confirm" className="text-sm font-medium text-slate-200">Confirm password</label>
                <div className="relative">
                  <Lock size={16} className="pointer-events-none absolute left-3.5 top-[1.1rem] text-muted" aria-hidden="true" />
                  <input id="confirm" type={show ? "text" : "password"} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-invalid={!!errors.confirm} aria-describedby={errors.confirm ? "confirm-err" : undefined} className={field} />
                </div>
                {errors.confirm ? <p id="confirm-err" className="mt-1 text-xs text-red-300">{errors.confirm}</p> : null}
              </div>
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
              {isLogin ? (
                <label className="flex items-center gap-2 text-muted">
                  <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 accent-cyan-400" /> Remember me
                </label>
              ) : <span />}
              {isLogin ? <button type="button" onClick={() => setForgot(true)} className="focus-ring rounded text-cyanx hover:underline">Forgot password?</button> : null}
            </div>
            <Button type="submit" size="lg" className="w-full">{isLogin ? "Sign in" : "Create account"}</Button>
          </form>

          <div className="my-6 flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-white/10" />or<span className="h-px flex-1 bg-white/10" /></div>
          <Button variant="secondary" className="w-full" disabled aria-describedby="google-note">Continue with Google</Button>
          <p id="google-note" className="mt-2 text-center text-xs text-muted">Google sign-in is not available in this build.</p>

          <div id="auth-status" className="mt-6 space-y-3">
            {forgot ? <Notice tone="info" title="Password reset">Password reset is not connected in this build. Contact the project team to reset access.</Notice> : null}
            {submitted ? (
              <Notice tone="warn" title="Accounts are not connected">
                Your details were checked but not saved, because accounts are not set up in this build.{" "}
                <Link to="/text" className="text-cyanx underline">Continue to the text translator</Link>.
              </Notice>
            ) : null}
          </div>
          <p className="mt-6 text-center text-sm text-muted">
            {isLogin ? "New here?" : "Already have an account?"}{" "}
            <Link to={isLogin ? "/signup" : "/login"} className="focus-ring rounded font-semibold text-cyanx hover:underline">{isLogin ? "Create an account" : "Sign in"}</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
