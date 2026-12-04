import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../lib/api.js';

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Please enter your password.'),
});

const forgotSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
});

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
  const [loginError, setLoginError] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const loginForm = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const forgotForm = useForm({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
  });

  async function onLoginSubmit(values) {
    setLoginError('');
    try {
      await login(values.email, values.password);
      navigate('/', { replace: true });
    } catch (err) {
      if (err.status === 423 || err.code === 'ACCOUNT_LOCKED') {
        setLoginError('Too many attempts. Try again in 15 minutes.');
      } else {
        setLoginError(err.message || 'Invalid email or password.');
      }
    }
  }

  async function onForgotSubmit(values) {
    setResetSent(false);
    await apiFetch('/auth/forgot-password', {
      method: 'POST',
      body: { email: values.email },
      skipAuthRefresh: true,
    }).catch(() => {});
    setResetSent(true);
  }

  return (
    <div className="osqure-login-bg fixed inset-0 overflow-auto">
      <div className="flex min-h-full flex-col items-center justify-center gap-10 px-6 py-10 lg:flex-row lg:gap-24">
        {/* Left: Brand Logo & Tagline */}
        <div className="max-w-[460px] text-center lg:text-left">
          <div className="mb-4 flex justify-center lg:justify-start">
            <img
              src="/osqure-logo.svg"
              alt="Osqure for Education"
              className="h-auto w-[300px] sm:w-[380px]"
            />
          </div>
          <p className="text-[22px] leading-8 text-on-surface">
            Manage students, attendance and fees, all in one place.
          </p>
        </div>

        {/* Right: White Auth Card */}
        <div className="w-full max-w-[400px] rounded-2xl bg-white p-5 shadow-[0_8px_30px_rgba(31,79,216,0.12)]">
          {mode === 'login' ? (
            <form
              onSubmit={loginForm.handleSubmit(onLoginSubmit)}
              className="flex flex-col gap-3"
              noValidate
            >
              <div>
                <input
                  type="email"
                  placeholder="Email address"
                  autoComplete="username"
                  {...loginForm.register('email')}
                  className="w-full rounded-[10px] border border-outline-variant bg-white px-4 py-3.5 text-[16px] text-on-surface focus:border-primary-container focus:outline-none focus:ring-2 focus:ring-primary-container/15"
                />
                {loginForm.formState.errors.email && (
                  <p className="mt-1 text-[13px] text-error">
                    {loginForm.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div>
                <input
                  type="password"
                  placeholder="Password"
                  autoComplete="current-password"
                  {...loginForm.register('password')}
                  className="w-full rounded-[10px] border border-outline-variant bg-white px-4 py-3.5 text-[16px] text-on-surface focus:border-primary-container focus:outline-none focus:ring-2 focus:ring-primary-container/15"
                />
                {loginForm.formState.errors.password && (
                  <p className="mt-1 text-[13px] text-error">
                    {loginForm.formState.errors.password.message}
                  </p>
                )}
              </div>

              {loginError && <p className="text-[13px] text-error">{loginError}</p>}

              <button
                type="submit"
                disabled={loginForm.formState.isSubmitting}
                className="w-full rounded-[10px] bg-primary-container py-3 text-[18px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {loginForm.formState.isSubmitting ? 'Logging in...' : 'Log in'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setResetSent(false);
                  setMode('forgot');
                }}
                className="text-center text-[14px] text-primary-container hover:underline"
              >
                Forgot password?
              </button>

              <hr className="my-1 border-outline-variant" />

              <p className="text-center text-[13px] text-on-surface-variant">
                Admin access only.
              </p>
            </form>
          ) : (
            <form
              onSubmit={forgotForm.handleSubmit(onForgotSubmit)}
              className="flex flex-col gap-3"
              noValidate
            >
              <h2 className="text-[20px] font-semibold text-on-surface">
                Reset your password
              </h2>
              <p className="text-[14px] text-on-surface-variant">
                Enter your email and we will send a reset link valid for 15 minutes.
              </p>

              <div>
                <input
                  type="email"
                  placeholder="Email address"
                  autoComplete="email"
                  {...forgotForm.register('email')}
                  className="w-full rounded-[10px] border border-outline-variant bg-white px-4 py-3.5 text-[16px] text-on-surface focus:border-primary-container focus:outline-none focus:ring-2 focus:ring-primary-container/15"
                />
                {forgotForm.formState.errors.email && (
                  <p className="mt-1 text-[13px] text-error">
                    {forgotForm.formState.errors.email.message}
                  </p>
                )}
              </div>

              {resetSent && (
                <p className="text-[13px] text-secondary">
                  If this email exists, a reset link has been sent.
                </p>
              )}

              <button
                type="submit"
                disabled={forgotForm.formState.isSubmitting}
                className="w-full rounded-[10px] bg-tertiary-container py-3 text-[16px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {forgotForm.formState.isSubmitting ? 'Sending...' : 'Send reset link'}
              </button>

              <button
                type="button"
                onClick={() => setMode('login')}
                className="text-center text-[14px] text-primary-container hover:underline"
              >
                Back to login
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
