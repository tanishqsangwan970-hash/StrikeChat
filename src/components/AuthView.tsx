import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff, Gift, MessageSquare, ShieldCheck, ShoppingBag, Users, Zap } from 'lucide-react';
import type { AppBootstrapPayload } from '../types';
import { apiRequest } from '../lib/api';
import { STRIKE_IMAGES } from '../lib/assets';
import { StrikeMark } from './StrikeLogo';

import type { InfoPageKind } from './InfoPages';

export function AuthView({
  onAuthenticated,
  onOpenPage,
}: {
  onAuthenticated: (payload: AppBootstrapPayload) => void;
  onOpenPage: (page: InfoPageKind) => void;
}) {
  const [mode, setMode] = useState<'signup' | 'login'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const endpoint = mode === 'signup' ? '/api/auth/signup' : '/api/auth/login';
      const body =
        mode === 'signup'
          ? { email, password, displayName: displayName.trim() || undefined, username: username.trim() || undefined }
          : { email, password };
      const payload = await apiRequest<AppBootstrapPayload>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      onAuthenticated(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen w-full bg-[#09090B] text-white grid lg:grid-cols-12 overflow-hidden">
      {/* Left Brand Showcase */}
      <div className="relative hidden lg:flex lg:col-span-7 flex-col justify-between p-12 overflow-hidden border-r border-white/[0.07]">
        <img
          src={STRIKE_IMAGES.authHero}
          alt="StrikeChat abstract obsidian and orange blades"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#09090B]/95 via-[#09090B]/75 to-[#09090B]/40" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#09090B] via-transparent to-[#09090B]/40" />

        <div className="relative z-10 flex items-center gap-3">
          <StrikeMark size={38} />
          <span className="font-display text-2xl font-extrabold tracking-tight text-white">
            StrikeChat
          </span>
        </div>

        <div className="relative z-10 max-w-xl">
          <h1
            className="font-display text-5xl font-extrabold tracking-tight leading-[1.05] text-white mb-5"
            style={{ textWrap: 'balance' }}
          >
            Built for your squad. Powered by Sparks.
          </h1>
          <p className="text-base text-zinc-300 leading-relaxed max-w-lg mb-8">
            Create your StrikeChat ID, customize your avatar, banner, bio, and pronouns, launch servers,
            send direct messages with emojis and GIFs, shop with Sparks, complete quests, and enter
            live giveaways. Every message and profile change saves automatically within seconds so
            your data is always waiting when you return.
          </p>

          <div className="grid grid-cols-2 gap-x-8 gap-y-5 pt-6 border-t border-white/10">
            <div className="flex items-start gap-3">
              <MessageSquare className="w-4 h-4 text-[#FF6A00] mt-0.5 shrink-0" />
              <div>
                <div className="text-sm font-semibold text-white">Servers & DMs</div>
                <div className="text-xs text-zinc-400">Real-time channels, voice lobbies, emojis, and GIFs.</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShoppingBag className="w-4 h-4 text-[#FF6A00] mt-0.5 shrink-0" />
              <div>
                <div className="text-sm font-semibold text-white">Sparks Shop</div>
                <div className="text-xs text-zinc-400">Unlock avatar frames, banners, name effects, and boosts.</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Gift className="w-4 h-4 text-[#FF6A00] mt-0.5 shrink-0" />
              <div>
                <div className="text-sm font-semibold text-white">Quests & Giveaways</div>
                <div className="text-xs text-zinc-400">Earn Sparks daily and enter owner-hosted drops.</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Zap className="w-4 h-4 text-[#FF6A00] mt-0.5 shrink-0" />
              <div>
                <div className="text-sm font-semibold text-white">StrikeChat Flare</div>
                <div className="text-xs text-zinc-400">Bonus quest Sparks, 2 boosts, and profile perks.</div>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-4 text-xs text-zinc-400">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#FF6A00]" />
            <span>Persistent storage</span>
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#FF6A00]" />
            <span>Instant invite links</span>
          </span>
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="lg:col-span-5 flex flex-col justify-center px-6 py-10 sm:px-12 bg-[#09090B]">
        <div className="w-full max-w-md mx-auto">
          <div className="flex lg:hidden items-center gap-3 mb-8">
            <StrikeMark size={34} />
            <span className="font-display text-2xl font-extrabold tracking-tight text-white">
              StrikeChat
            </span>
          </div>

          <div className="mb-7">
            <h2 className="font-display text-3xl font-bold tracking-tight text-white">
              {mode === 'signup' ? 'Create your StrikeChat ID' : 'Welcome back'}
            </h2>
            <p className="text-sm text-zinc-400 mt-1.5">
              {mode === 'signup'
                ? 'Sign up with your Gmail or email and a password to start chatting. Everything saves automatically.'
                : 'Sign in with your Gmail or email and password to pick up right where you left off.'}
            </p>
          </div>

          {/* Segmented Mode Switch */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#141418] border border-white/[0.06] mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError('');
              }}
              className={`py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'signup'
                  ? 'bg-[#FF6A00] text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-[#FF6A00] text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5" htmlFor="strike-display-name">
                    Display Name
                  </label>
                  <input
                    id="strike-display-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Alex"
                    maxLength={48}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#121216] border border-white/10 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF6A00] transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5" htmlFor="strike-username">
                    StrikeChat ID
                  </label>
                  <input
                    id="strike-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))}
                    placeholder="alex.plays"
                    maxLength={24}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#121216] border border-white/10 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF6A00] transition-colors"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5" htmlFor="strike-email">
                Gmail / Email Address
              </label>
              <input
                id="strike-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@gmail.com"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#121216] border border-white/10 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF6A00] transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5" htmlFor="strike-password">
                Password
              </label>
              <div className="relative">
                <input
                  id="strike-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter your password'}
                  className="w-full pl-3.5 pr-11 py-2.5 rounded-lg bg-[#121216] border border-white/10 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF6A00] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="px-3.5 py-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer"
            >
              <span>
                {submitting
                  ? mode === 'signup'
                    ? 'Creating account...'
                    : 'Signing in...'
                  : mode === 'signup'
                  ? 'Join StrikeChat'
                  : 'Sign In to StrikeChat'}
              </span>
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <p className="mt-6 text-xs text-zinc-500 leading-relaxed">
            New accounts start in <span className="text-zinc-300">StrikeChat HQ</span> with starter
            Sparks to try the Shop. Signing up with the Owner email unlocks the Owner Panel.
          </p>

          <div className="mt-8 pt-5 border-t border-white/[0.08] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-zinc-400">
            <button
              type="button"
              onClick={() => onOpenPage('contact')}
              className="hover:text-[#FF8A33] transition-colors cursor-pointer"
            >
              Contact Us
            </button>
            <button
              type="button"
              onClick={() => onOpenPage('pricing')}
              className="hover:text-[#FF8A33] transition-colors cursor-pointer"
            >
              Pricing
            </button>
            <button
              type="button"
              onClick={() => onOpenPage('terms')}
              className="hover:text-[#FF8A33] transition-colors cursor-pointer"
            >
              Terms & Conditions
            </button>
            <button
              type="button"
              onClick={() => onOpenPage('privacy')}
              className="hover:text-[#FF8A33] transition-colors cursor-pointer"
            >
              Privacy Policy
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
