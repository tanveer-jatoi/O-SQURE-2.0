import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiFetch } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';

const resetSchema = z
  .object({
    newPassword: z.string().min(8, 'Password must be at least 8 characters.'),
    confirmPassword: z.string().min(8, 'Please confirm your password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(resetSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  async function onSubmit(values) {
    setServerError('');
    if (!token) {
      setServerError('Reset token is missing from the URL.');
      return;
    }

    try {
      await apiFetch('/auth/reset-password', {
        method: 'POST',
        body: { token, newPassword: values.newPassword },
        skipAuthRefresh: true,
      });
      showToast('Password updated. Please log in.');
      navigate('/login', { replace: true });
    } catch (err) {
      setServerError(err.message || 'Unable to reset password.');
    }
  }

  return (
    <div className="osqure-login-bg fixed inset-0 overflow-auto">
      <div className="flex min-h-full flex-col items-center justify-center px-6 py-10">
        <img src="/osqure-logo.svg" alt="Osqure for Education" className="mb-6 h-auto w-[260px]" />

        <div className="w-full max-w-[400px] rounded-2xl bg-white p-6 shadow-[0_8px_30px_rgba(31,79,216,0.12)]">
          <h1 className="text-[20px] font-semibold text-on-surface">Set a new password</h1>
          <p className="mt-1 text-[14px] text-on-surface-variant">
            Choose a strong password of at least 8 characters.
          </p>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-4 flex flex-col gap-3" noValidate>
            <div>
              <input
                type="password"
                placeholder="New password"
                autoComplete="new-password"
                {...register('newPassword')}
                className="w-full rounded-[10px] border border-outline-variant bg-white px-4 py-3.5 text-[16px] text-on-surface focus:border-primary-container focus:outline-none focus:ring-2 focus:ring-primary-container/15"
              />
              {errors.newPassword && (
                <p className="mt-1 text-[13px] text-error">{errors.newPassword.message}</p>
              )}
            </div>

            <div>
              <input
                type="password"
                placeholder="Confirm password"
                autoComplete="new-password"
                {...register('confirmPassword')}
                className="w-full rounded-[10px] border border-outline-variant bg-white px-4 py-3.5 text-[16px] text-on-surface focus:border-primary-container focus:outline-none focus:ring-2 focus:ring-primary-container/15"
              />
              {errors.confirmPassword && (
                <p className="mt-1 text-[13px] text-error">{errors.confirmPassword.message}</p>
              )}
            </div>

            {serverError && <p className="text-[13px] text-error">{serverError}</p>}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-[10px] bg-primary-container py-3 text-[16px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {isSubmitting ? 'Saving...' : 'Update password'}
            </button>

            <Link
              to="/login"
              className="text-center text-[14px] text-primary-container hover:underline"
            >
              Back to login
            </Link>
          </form>
        </div>
      </div>
    </div>
  );
}
