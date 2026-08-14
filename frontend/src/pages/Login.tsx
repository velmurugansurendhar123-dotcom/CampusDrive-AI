import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/api';
import { GraduationCap, Lock, Mail, RefreshCw, KeyRound, AlertCircle } from 'lucide-react';

const loginSchema = z.object({
  email: z.string().min(2, 'Enter your academic email or roll number'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

// Seeded demo accounts (from the backend seed script).
// The tabs below just pre-fill these credentials for convenience —
// the REAL role comes back from the backend after authentication.
const DEMO_ACCOUNTS = {
  Admin: { email: 'admin@campusdrive.ai', password: 'Admin@123' },
  Coordinator: { email: 'coordinator@campusdrive.ai', password: 'Coord@123' },
  Student: { email: 'lakshmi.kumar@student.college.edu', password: 'Student@123' },
} as const;

export const Login: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [selectedTab, setSelectedTab] = useState<'Admin' | 'Coordinator' | 'Student'>('Coordinator');
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotMessage, setForgotMessage] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: DEMO_ACCOUNTS.Coordinator.email,
      password: DEMO_ACCOUNTS.Coordinator.password,
    },
  });

  const onSubmit = async (data: LoginFormValues) => {
    setLoading(true);
    setLoginError('');
    try {
      // Real authentication: password goes to the backend,
      // the user's role comes back in the response.
      await login(data.email, data.password);
      navigate('/');
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      setLoginError(
        typeof detail === 'string'
          ? detail
          : 'Unable to sign in. Please check your email and password.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail) return;
    setForgotLoading(true);
    try {
      const message = await authService.forgotPassword(forgotEmail);
      setForgotMessage(message);
    } catch {
      setForgotMessage('If that email exists, a password reset link has been sent.');
    } finally {
      setForgotLoading(false);
    }
  };

  // Tabs pre-fill the seeded demo credentials for quick access
  const handleRoleClick = (role: 'Admin' | 'Coordinator' | 'Student') => {
    setSelectedTab(role);
    setValue('email', DEMO_ACCOUNTS[role].email);
    setValue('password', DEMO_ACCOUNTS[role].password);
    setLoginError('');
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 transition-colors duration-200">
      {/* Left panel - branding & illustration */}
      <div className="hidden lg:flex lg:w-1/2 bg-slate-900 relative overflow-hidden items-center justify-center p-12">
        {/* Animated gradients in background */}
        <div className="absolute inset-0 bg-gradient-to-br from-indigo-950 via-slate-900 to-cyan-950" />
        <div className="absolute top-[-20%] left-[-20%] w-[60%] h-[60%] rounded-full bg-indigo-500/10 blur-[120px] animate-pulse-glow" />
        <div className="absolute bottom-[-20%] right-[-20%] w-[60%] h-[60%] rounded-full bg-cyan-500/10 blur-[120px] animate-pulse-glow" />

        <div className="relative z-10 w-full max-w-lg text-center lg:text-left">
          <div className="flex items-center space-x-3 mb-8 justify-center lg:justify-start">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-indigo-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-indigo-500/30">
              <GraduationCap className="text-white w-6 h-6" />
            </div>
            <span className="font-extrabold text-2xl tracking-wider text-white">CampusDrive AI</span>
          </div>

          <h1 className="text-4xl lg:text-5xl font-extrabold text-white leading-tight tracking-tight mb-6">
            Smart Placement & <span className="bg-gradient-to-r from-indigo-400 to-cyan-400 bg-clip-text text-transparent">Eligibility</span> Platform
          </h1>
          <p className="text-slate-400 text-base leading-relaxed mb-8">
            Empowering institutions to streamline corporate recruitment, build custom criteria rules, track placement pipelines, and query real-time analytics.
          </p>

          {/* Interactive Stat Pills */}
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-white/5 border border-white/10 backdrop-blur-md">
              <span className="block text-2xl font-bold text-white">94%</span>
              <span className="text-xs text-slate-400">Average Placement Success</span>
            </div>
            <div className="p-4 rounded-xl bg-white/5 border border-white/10 backdrop-blur-md">
              <span className="block text-2xl font-bold text-white">10x</span>
              <span className="text-xs text-slate-400">Faster Eligibility Filtering</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right panel - Login form */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 rounded-2xl shadow-xl">
          <div className="mb-8">
            <h2 className="text-2xl font-bold text-slate-950 dark:text-white mb-2">Portal Access</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">Sign in with your academic credentials to manage or review drives.</p>
          </div>

          {/* Demo account quick-fill tabs */}
          <div className="grid grid-cols-3 gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl mb-6">
            {(['Coordinator', 'Student', 'Admin'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => handleRoleClick(r)}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
                  selectedTab === r
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {r === 'Coordinator' ? 'Placement' : r}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {/* Login error banner */}
            {loginError && (
              <div className="flex items-start space-x-2 p-3 bg-rose-50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/30 rounded-xl">
                <AlertCircle className="w-4 h-4 text-rose-500 mt-0.5 shrink-0" />
                <p className="text-xs text-rose-600 dark:text-rose-300">{loginError}</p>
              </div>
            )}

            {/* Email Field */}
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-2">
                Email / Roll Number
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Mail className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  placeholder="name@college.edu or 22CS001"
                  {...register('email')}
                  className={`w-full pl-10 pr-4 py-2.5 rounded-xl border bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-white text-sm focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors ${
                    errors.email ? 'border-rose-500' : 'border-slate-200 dark:border-slate-800'
                  }`}
                />
              </div>
              {errors.email && (
                <p className="mt-1 text-xs text-rose-500">{errors.email.message}</p>
              )}
            </div>

            {/* Password Field */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setShowForgotModal(true);
                    setForgotMessage('');
                  }}
                  className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </span>
                <input
                  type="password"
                  placeholder="••••••••"
                  {...register('password')}
                  className={`w-full pl-10 pr-4 py-2.5 rounded-xl border bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-white text-sm focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors ${
                    errors.password ? 'border-rose-500' : 'border-slate-200 dark:border-slate-800'
                  }`}
                />
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-rose-500">{errors.password.message}</p>
              )}
            </div>

            {/* Remember Me */}
            <div className="flex items-center">
              <input
                id="remember-me"
                type="checkbox"
                className="h-4.5 w-4.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:bg-slate-800 dark:border-slate-700"
                defaultChecked
              />
              <label htmlFor="remember-me" className="ml-2.5 text-xs text-slate-600 dark:text-slate-400 font-medium select-none">
                Remember my credentials on this browser
              </label>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 text-white font-semibold text-sm hover:from-indigo-600 hover:to-cyan-600 shadow-md hover:shadow-indigo-500/10 transition-all focus:outline-hidden focus:ring-2 focus:ring-indigo-500/50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-4.5 h-4.5 mr-2 animate-spin" />
                  Authenticating...
                </>
              ) : (
                'Access Dashboard'
              )}
            </button>
          </form>

          {/* College branding footer */}
          <div className="mt-8 text-center border-t border-slate-100 dark:border-slate-800 pt-6">
            <span className="text-[11px] text-slate-400 dark:text-slate-500 font-semibold tracking-wider uppercase block">
              Apex Institute of Technology
            </span>
          </div>
        </div>
      </div>

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-2xl">
            <div className="flex items-center space-x-3 mb-4">
              <div className="p-2 bg-indigo-50 dark:bg-indigo-950/50 rounded-lg text-indigo-600 dark:text-indigo-400">
                <KeyRound className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Recover Password</h3>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Provide your academic email address and we'll dispatch a link to reset your security credentials.
            </p>

            <form onSubmit={handleForgotSubmit} className="space-y-4">
              <div>
                <input
                  type="email"
                  placeholder="name@college.edu"
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  className="w-full px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-white text-sm focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  required
                />
              </div>

              {forgotMessage && (
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/30 rounded-xl text-xs text-emerald-700 dark:text-emerald-300">
                  {forgotMessage}
                </div>
              )}

              <div className="flex justify-end space-x-3 mt-4">
                <button
                  type="button"
                  onClick={() => setShowForgotModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={forgotLoading}
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition-colors disabled:opacity-50"
                >
                  {forgotLoading ? 'Sending…' : 'Send Recovery Link'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
export default Login;
