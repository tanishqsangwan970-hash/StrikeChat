import React, { useState } from 'react';
import { ArrowRight, Check, Copy, Gift, MessageSquare, ShieldCheck, ShoppingBag, Users, Zap } from 'lucide-react';
import type { AppBootstrapPayload } from '../types';
import { STRIKE_IMAGES } from '../lib/assets';
import { fetchBootstrapData, signInWithGoogle } from '../lib/firestoreStore';
import { StrikeMark } from './StrikeLogo';

import type { InfoPageKind } from './InfoPages';

export function AuthView({
  onAuthenticated,
  onOpenPage,
}: {
  onAuthenticated: (payload: AppBootstrapPayload) => void;
  onOpenPage: (page: InfoPageKind) => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);

  async function handleCopyDomain() {
    if (!unauthorizedDomain) return;
    try {
      await navigator.clipboard.writeText(unauthorizedDomain);
      setCopiedDomain(true);
      window.setTimeout(() => setCopiedDomain(false), 2000);
    } catch {
      // Clipboard may be blocked in restricted contexts
    }
  }

  async function handleGoogleSignIn() {
    setError('');
    setUnauthorizedDomain(null);
    setSubmitting(true);
    try {
      const fbUser = await signInWithGoogle();
      const payload = await fetchBootstrapData(fbUser);
      onAuthenticated(payload);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sign-in failed.';
      if (message.includes('unauthorized-domain')) {
        const host = window.location.hostname;
        setUnauthorizedDomain(host);
        setError(
          `This domain is not authorized for Google sign-in yet. Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains, then try again.`
        );
      } else if (message.includes('popup-closed-by-user')) {
        setError('Sign-in popup was closed. Please try again.');
      } else if (message.includes('cancelled-popup-request')) {
        setError('Another sign-in window was already opened. Please try again.');
      } else if (message.includes('popup-blocked')) {
        setError('Your browser blocked the sign-in popup. Please allow popups for this site and try again.');
      } else if (message.includes('operation-not-allowed')) {
        setError('Google sign-in is disabled in Firebase Authentication. Enable the Google provider in Firebase Console.');
      } else if (message.includes('network-request-failed')) {
        setError('Network error during sign-in. Check your connection and try again.');
      } else {
        try {
          const parsed = JSON.parse(message) as { error?: string };
          setError(parsed.error || message);
        } catch {
          setError(message);
        }
      }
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
            Sign in once and stay logged in automatically — just like Discord. Every message, DM,
            friend request, server, profile customization, Sparks balance, and quest saves instantly
            to the cloud so everything is waiting whenever you return.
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
            <span>Permanent cloud sync</span>
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#FF6A00]" />
            <span>Instant invite links</span>
          </span>
        </div>
      </div>

      {/* Right Auth Panel */}
      <div className="lg:col-span-5 flex flex-col justify-center px-6 py-10 sm:px-12 bg-[#09090B]">
        <div className="w-full max-w-md mx-auto">
          <div className="flex lg:hidden items-center gap-3 mb-8">
            <StrikeMark size={34} />
            <span className="font-display text-2xl font-extrabold tracking-tight text-white">
              StrikeChat
            </span>
          </div>

          <div className="mb-8">
            <h2 className="font-display text-3xl font-bold tracking-tight text-white">
              Welcome to StrikeChat
            </h2>
            <p className="text-sm text-zinc-400 mt-2 leading-relaxed">
              Sign in with Google to create your account or jump right back into your chats. Your
              login stays saved in this browser across refreshes and days, and every change syncs to
              the cloud immediately.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-[#121216] border border-white/[0.08] space-y-5">
            {error && (
              <div className="px-3.5 py-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300 space-y-2">
                <div>{error}</div>
                {unauthorizedDomain && (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <code className="text-[11px] font-mono text-white/90 bg-black/40 px-2 py-1 rounded truncate">
                      {unauthorizedDomain}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyDomain}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-white text-[11px] font-medium shrink-0 cursor-pointer"
                    >
                      {copiedDomain ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedDomain ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={submitting}
              className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.18v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              <span>{submitting ? 'Signing in...' : 'Continue with Google'}</span>
              {!submitting && <ArrowRight className="w-4 h-4 ml-auto" />}
            </button>

            <div className="pt-4 border-t border-white/[0.06] space-y-2 text-xs text-zinc-400">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-3.5 h-3.5 text-[#FF6A00] shrink-0" />
                <span>Stay signed in across page refreshes and restarts.</span>
              </div>
              <div className="flex items-center gap-2">
                <MessageSquare className="w-3.5 h-3.5 text-[#FF6A00] shrink-0" />
                <span>All accounts, friends, DMs, servers, and messages saved in Firestore.</span>
              </div>
            </div>
          </div>

          <p className="mt-6 text-xs text-zinc-500 leading-relaxed">
            New accounts start in <span className="text-zinc-300">StrikeChat HQ</span> with starter
            Sparks to try the Shop. You can customize your StrikeChat ID, avatar, banner, bio, and
            pronouns right inside User Settings.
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
