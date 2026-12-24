import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Crown,
  FileText,
  Gift,
  Mail,
  Send,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { STRIKE_IMAGES } from '../lib/assets';
import { submitContactInquiry } from '../lib/firestoreStore';
import { SparkIcon, StrikeMark } from './StrikeLogo';

export const STRIKE_OWNER_EMAIL = 'tanishqsangwan970@gmail.com';

export type InfoPageKind = 'contact' | 'pricing' | 'terms' | 'privacy';

function InfoPageShell({
  activePage,
  onNavigate,
  onBack,
  isAuthenticated,
  children,
}: {
  activePage: InfoPageKind;
  onNavigate: (page: InfoPageKind) => void;
  onBack: () => void;
  isAuthenticated: boolean;
  children: React.ReactNode;
}) {
  const navItems: Array<{ id: InfoPageKind; label: string }> = [
    { id: 'contact', label: 'Contact Us' },
    { id: 'pricing', label: 'Pricing' },
    { id: 'terms', label: 'Terms' },
    { id: 'privacy', label: 'Privacy' },
  ];

  return (
    <div className="flex flex-col h-full min-h-screen lg:min-h-0 bg-[#09090B] text-white">
      <header className="h-14 shrink-0 px-5 sm:px-8 border-b border-white/[0.08] flex items-center justify-between gap-6 bg-[#09090B]">
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{isAuthenticated ? 'Back to StrikeChat' : 'Back to Sign In'}</span>
          </button>
          <span className="text-white/15 hidden sm:inline">|</span>
          <div className="hidden sm:flex items-center gap-2">
            <StrikeMark size={24} />
            <span className="font-display font-bold text-base text-white whitespace-nowrap">
              StrikeChat
            </span>
          </div>
        </div>

        <nav className="flex items-center gap-4 sm:gap-6 overflow-x-auto">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activePage === item.id
                  ? 'text-[#FF6A00]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="hidden md:flex shrink-0">
          <button
            type="button"
            onClick={onBack}
            className="px-3.5 py-1.5 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            {isAuthenticated ? 'Open Chat' : 'Join StrikeChat'}
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-5 sm:px-8 py-10">
        <div className="max-w-5xl mx-auto">{children}</div>

        <footer className="max-w-5xl mx-auto mt-16 pt-6 border-t border-white/[0.08] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <span>StrikeChat · Built by the StrikeChat Owner ({STRIKE_OWNER_EMAIL})</span>
          <div className="flex items-center gap-5">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="hover:text-white transition-colors cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>
        </footer>
      </div>
    </div>
  );
}

// --- 1. Contact Us Page (with Owner Banner & owner Gmail) ---
export function ContactUsPage({
  onNavigate,
  onBack,
  isAuthenticated,
  defaultName = '',
  defaultEmail = '',
}: {
  onNavigate: (page: InfoPageKind) => void;
  onBack: () => void;
  isAuthenticated: boolean;
  defaultName?: string;
  defaultEmail?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleCopy = () => {
    navigator.clipboard?.writeText(STRIKE_OWNER_EMAIL).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSent(false);
    setSubmitting(true);
    try {
      await submitContactInquiry({ name, email, subject, message });
      setSent(true);
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send message.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <InfoPageShell
      activePage="contact"
      onNavigate={onNavigate}
      onBack={onBack}
      isAuthenticated={isAuthenticated}
    >
      <div className="space-y-10">
        {/* Owner Banner */}
        <section className="relative rounded-2xl overflow-hidden border border-white/10 bg-[#121216]">
          <div className="relative h-48 sm:h-56 overflow-hidden">
            <img
              src={STRIKE_IMAGES.bannerPrism}
              alt="StrikeChat Owner Banner"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#121216] via-[#09090B]/45 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#09090B]/70 via-transparent to-transparent" />
            <div className="absolute top-4 left-5 flex items-center gap-2 text-xs font-semibold text-[#FF8A33]">
              <Crown className="w-4 h-4" />
              <span>Founder & Owner of StrikeChat</span>
            </div>
          </div>

          <div className="px-6 sm:px-8 pb-7 -mt-12 relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
            <div className="flex items-end gap-4">
              <div className="w-24 h-24 rounded-full overflow-hidden ring-4 ring-[#FF6A00] bg-[#09090B] shrink-0">
                <img
                  src={STRIKE_IMAGES.avatarStriker}
                  alt="StrikeChat Owner avatar"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="pb-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                    StrikeChat Owner
                  </h1>
                  <span className="text-xs font-medium text-[#FF8A33]">· Creator & Lead Owner</span>
                </div>
                <p className="text-sm text-zinc-300 mt-1">
                  Questions, partnerships, giveaways, shop requests, or support — reach me directly.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/[0.08] hover:bg-white/15 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#FF6A00]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Email Copied' : 'Copy Email'}</span>
              </button>
              <a
                href={`mailto:${STRIKE_OWNER_EMAIL}`}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-xs font-semibold text-white transition-colors"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Email Owner</span>
              </a>
            </div>
          </div>
        </section>

        {/* Contact Details + Form */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 space-y-6">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">Contact Us</h2>
              <p className="text-sm text-zinc-400 mt-2 leading-relaxed">
                This is the official support and business email for StrikeChat. Messages submitted in
                the form are saved straight to the Owner Panel inbox.
              </p>
            </div>

            <div className="p-5 rounded-xl bg-[#121216] border border-white/[0.08] space-y-4">
              <div>
                <div className="text-xs text-zinc-400 mb-1">Official Owner Email</div>
                <a
                  href={`mailto:${STRIKE_OWNER_EMAIL}`}
                  className="font-mono-tabular text-sm font-semibold text-[#FF8A33] hover:underline break-all"
                >
                  {STRIKE_OWNER_EMAIL}
                </a>
              </div>
              <div className="pt-3 border-t border-white/[0.07]">
                <div className="text-xs text-zinc-400 mb-1">Owner Account Role</div>
                <div className="text-sm text-white">
                  Signing up with <span className="font-mono-tabular text-zinc-200">{STRIKE_OWNER_EMAIL}</span> automatically unlocks the StrikeChat Owner Panel.
                </div>
              </div>
              <div className="pt-3 border-t border-white/[0.07]">
                <div className="text-xs text-zinc-400 mb-1">Response Focus</div>
                <div className="text-xs text-zinc-300 leading-relaxed">
                  Giveaway claims · Flare & Flare Basic inquiries · Shop item ideas · Bug reports · Server help
                </div>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 p-6 rounded-xl bg-[#121216] border border-white/[0.08] space-y-4"
          >
            <h3 className="font-display text-xl font-bold text-white">Send a message</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">Your Name</label>
                <input
                  required
                  type="text"
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">Your Email</label>
                <input
                  required
                  type="email"
                  maxLength={160}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Subject</label>
              <input
                type="text"
                maxLength={120}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Giveaway question, Flare membership, feedback..."
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Message</label>
              <textarea
                required
                rows={4}
                maxLength={2000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write your message for the StrikeChat owner..."
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#09090B] border border-white/10 text-sm text-white focus:outline-none focus:border-[#FF6A00] resize-none"
              />
            </div>
            {error && <p className="text-xs text-red-400">{error}</p>}
            {sent && (
              <p className="text-xs text-[#FF8A33]">
                Message sent and saved to the Owner Panel inbox. Thank you for reaching out.
              </p>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] disabled:opacity-50 text-sm font-semibold text-white cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{submitting ? 'Sending...' : 'Send Message'}</span>
            </button>
          </form>
        </div>
      </div>
    </InfoPageShell>
  );
}

// --- 2. Pricing Page (Flare Basic ₹199/mo & Flare ₹499/mo — Both Coming Soon) ---
export function PricingPage({
  onNavigate,
  onBack,
  isAuthenticated,
  onGiftPlan,
}: {
  onNavigate: (page: InfoPageKind) => void;
  onBack: () => void;
  isAuthenticated: boolean;
  isPlayer?: boolean;
  onSelectPlan?: () => void;
  onGiftPlan?: (tier: 'flare_basic' | 'flare', name: string, priceInr: number) => void;
}) {
  const comparison = [
    { feature: 'Servers, DMs, Friends, Emojis & GIFs', free: 'Included', basic: 'Included', flare: 'Included' },
    { feature: 'Custom Avatar, Banner, Bio & Pronouns', free: 'Included', basic: 'Included', flare: 'Included' },
    { feature: 'Message length limit', free: '1,000 chars', basic: '1,500 chars', flare: '2,000 chars' },
    { feature: 'Quest Spark multiplier', free: '1.0×', basic: '1.1× bonus', flare: '1.2× (+20% bonus)' },
    { feature: 'Included Server Boost Tokens', free: '0 tokens', basic: '1 token / mo', flare: '2 tokens / mo' },
    { feature: 'Membership badge & animations', free: 'Standard', basic: 'Flare Basic badge', flare: 'Full Flare badge' },
    { feature: 'Availability', free: 'Active', basic: 'Coming Soon', flare: 'Coming Soon' },
  ];

  return (
    <InfoPageShell
      activePage="pricing"
      onNavigate={onNavigate}
      onBack={onBack}
      isAuthenticated={isAuthenticated}
    >
      <div className="space-y-12">
        <div className="max-w-2xl">
          <h1
            className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-white"
            style={{ textWrap: 'balance' }}
          >
            Simple StrikeChat Flare pricing
          </h1>
          <p className="text-base text-zinc-400 mt-3 leading-relaxed">
            Chat, build servers, earn Sparks, and enter giveaways for free. Paid{' '}
            <span className="text-white font-medium">Flare</span> memberships are billed in Indian
            Rupees (never unlocked with Sparks) and are both{' '}
            <span className="text-[#FF8A33] font-medium">Coming Soon</span>.
          </p>
        </div>

        {/* Two Paid Coming Soon Plans */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* Plan 1: Flare Basic */}
          <div className="rounded-2xl bg-[#121216] border border-white/10 p-7 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF8A33]">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Coming Soon</span>
                </span>
                <Zap className="w-4 h-4 text-[#FF6A00]" />
              </div>
              <h2 className="font-display text-3xl font-extrabold text-white">Flare Basic</h2>
              <p className="text-sm text-zinc-400 mt-1.5">
                Starter paid membership with monthly boosts, extra quest Sparks, and profile flair.
              </p>

              <div className="mt-6 pb-6 border-b border-white/[0.08] flex items-baseline gap-2">
                <span className="font-display text-5xl font-extrabold font-mono-tabular text-white">
                  ₹199
                </span>
                <span className="text-sm text-zinc-400">/ month</span>
              </div>
              <div className="mt-2 text-xs text-zinc-500">
                Real-money plan (INR) · Not unlockable with Sparks
              </div>

              <ul className="mt-6 space-y-3 text-sm text-zinc-200">
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#FF6A00] shrink-0" />
                  <span>1 Server Boost Token every month</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#FF6A00] shrink-0" />
                  <span>10% bonus Sparks on every quest claim</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#FF6A00] shrink-0" />
                  <span>Expanded 1,500-character message limit</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#FF6A00] shrink-0" />
                  <span>Flare Basic identity badge across chats</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#FF6A00] shrink-0" />
                  <span>Priority entry notifications for giveaways</span>
                </li>
              </ul>
            </div>

            <div className="mt-8 flex items-center gap-2.5">
              <button
                type="button"
                disabled
                className="flex-1 py-3 rounded-lg bg-white/[0.08] border border-white/10 text-sm font-semibold text-zinc-300 cursor-not-allowed"
              >
                Coming Soon · ₹199 / month
              </button>
              {isAuthenticated && onGiftPlan && (
                <button
                  type="button"
                  onClick={() => onGiftPlan('flare_basic', 'Flare Basic', 199)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-lg bg-white/[0.08] hover:bg-[#FF6A00]/25 border border-white/15 hover:border-[#FF6A00]/45 text-sm font-semibold text-white hover:text-[#FF9D52] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Gift className="w-4 h-4" />
                  <span>Gift</span>
                </button>
              )}
            </div>
          </div>

          {/* Plan 2: Flare (Main) */}
          <div className="rounded-2xl bg-[#121216] border border-[#FF6A00] p-7 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF8A33]">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Coming Soon</span>
                </span>
                <Crown className="w-4 h-4 text-[#FF6A00]" />
              </div>
              <h2 className="font-display text-3xl font-extrabold text-white">Flare</h2>
              <p className="text-sm text-zinc-400 mt-1.5">
                The main StrikeChat membership tier — launching soon with full animations and VIP perks.
              </p>

              <div className="mt-6 pb-6 border-b border-white/[0.08] flex items-baseline gap-2">
                <span className="font-display text-5xl font-extrabold font-mono-tabular text-white">
                  ₹499
                </span>
                <span className="text-sm text-zinc-400">/ month</span>
              </div>
              <div className="mt-2 text-xs text-zinc-500">
                Real-money plan (INR) · Not unlockable with Sparks
              </div>

              <ul className="mt-6 space-y-3 text-sm text-zinc-200">
                <li className="flex items-center gap-2.5">
                  <SparkIcon className="w-4 h-4 text-[#FF6A00] shrink-0" />
                  <span>2 Server Boost Tokens every month</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <SparkIcon className="w-4 h-4 text-[#FF6A00] shrink-0" />
                  <span>20% bonus Sparks on every quest claim</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <SparkIcon className="w-4 h-4 text-[#FF6A00] shrink-0" />
                  <span>Full 2,000-character message limit</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <SparkIcon className="w-4 h-4 text-[#FF6A00] shrink-0" />
                  <span>Exclusive Flare-only animated frames and banners</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <SparkIcon className="w-4 h-4 text-[#FF6A00] shrink-0" />
                  <span>Full animated nameplate & early drop access</span>
                </li>
              </ul>
            </div>

            <div className="mt-8 flex items-center gap-2.5">
              <button
                type="button"
                disabled
                className="flex-1 py-3 rounded-lg bg-[#FF6A00]/20 border border-[#FF6A00]/50 text-sm font-semibold text-[#FF8A33] cursor-not-allowed"
              >
                Coming Soon · ₹499 / month
              </button>
              {isAuthenticated && onGiftPlan && (
                <button
                  type="button"
                  onClick={() => onGiftPlan('flare', 'Flare', 499)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-sm font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Gift className="w-4 h-4" />
                  <span>Gift</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Comparison Matrix */}
        <section>
          <h3 className="font-display text-2xl font-bold text-white mb-4">Compare StrikeChat Plans</h3>
          <div className="overflow-x-auto border-t border-white/[0.08]">
            <table className="w-full text-left border-collapse min-w-[560px]">
              <thead>
                <tr className="border-b border-white/[0.08] text-xs text-zinc-400">
                  <th className="py-3.5 font-medium">Feature</th>
                  <th className="py-3.5 font-medium">Free</th>
                  <th className="py-3.5 font-medium text-white">Flare Basic (₹199/mo)</th>
                  <th className="py-3.5 font-semibold text-[#FF8A33]">Flare (₹499/mo)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {comparison.map((row) => (
                  <tr key={row.feature}>
                    <td className="py-3.5 text-zinc-200">{row.feature}</td>
                    <td className="py-3.5 text-zinc-400 font-mono-tabular text-xs">{row.free}</td>
                    <td className="py-3.5 text-white font-mono-tabular text-xs font-medium">
                      {row.basic}
                    </td>
                    <td className="py-3.5 text-zinc-200 font-mono-tabular text-xs">{row.flare}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </InfoPageShell>
  );
}

// --- 3. Terms and Conditions Page ---
export function TermsPage({
  onNavigate,
  onBack,
  isAuthenticated,
}: {
  onNavigate: (page: InfoPageKind) => void;
  onBack: () => void;
  isAuthenticated: boolean;
}) {
  const sections = [
    {
      title: '1. Acceptance of Terms',
      body: 'By creating an account on StrikeChat or using our servers, direct messages, Sparks Shop, Quests, Giveaways, or Flare membership pages, you agree to follow these Terms and Conditions. If you do not agree, please stop using StrikeChat.',
    },
    {
      title: '2. Accounts & StrikeChat IDs',
      body: 'When you sign up, you provide an email address (such as Gmail), a password, and a unique StrikeChat ID. You are responsible for keeping your password private and for all activity performed under your account. Impersonating the StrikeChat Owner or other users is prohibited.',
    },
    {
      title: '3. Community & Server Conduct',
      body: 'Keep StrikeChat safe and respectful. Do not post illegal content, spam, malware, phishing links, harassment, hate speech, or private personal data belonging to others. Server owners may moderate their own servers, and the StrikeChat Owner reserves the right to remove content or suspend accounts that violate these rules.',
    },
    {
      title: '4. Sparks, Shop Items & Giveaways',
      body: 'Sparks are virtual in-app points earned through Quests, daily check-ins, or Owner giveaways. Sparks and Shop cosmetics (avatar frames, banners, name effects, titles, and boost tokens) have no real-world monetary value and cannot be exchanged for cash or transferred outside StrikeChat. Giveaway winners are drawn randomly from eligible entrants.',
    },
    {
      title: '5. Flare Basic & Flare Memberships',
      body: 'StrikeChat plans to offer two paid memberships billed in Indian Rupees (INR): Flare Basic (₹199/month) and Flare (₹499/month). Neither tier can be unlocked with Sparks, and both are marked Coming Soon until payment billing launches.',
    },
    {
      title: '6. Persistent Storage & Availability',
      body: 'StrikeChat stores messages, profiles, servers, friendships, shop purchases, and giveaways on its persistent storage backend within seconds of updates. While we work to keep StrikeChat reliable and available, we may perform maintenance, backups, or updates from time to time.',
    },
    {
      title: '7. Contact for Terms Questions',
      body: `If you have any questions regarding these Terms and Conditions, contact the StrikeChat Owner directly at ${STRIKE_OWNER_EMAIL}.`,
    },
  ];

  return (
    <InfoPageShell
      activePage="terms"
      onNavigate={onNavigate}
      onBack={onBack}
      isAuthenticated={isAuthenticated}
    >
      <div className="max-w-3xl space-y-8">
        <div className="pb-6 border-b border-white/[0.08]">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#FF8A33] mb-2">
            <FileText className="w-4 h-4" />
            <span>Legal · Last updated December 2026</span>
          </div>
          <h1 className="font-display text-4xl font-extrabold text-white tracking-tight">
            Terms and Conditions
          </h1>
          <p className="text-sm text-zinc-400 mt-2">
            Clear, plain-language rules for using StrikeChat, its servers, Sparks economy, giveaways, and memberships.
          </p>
        </div>

        <div className="space-y-7">
          {sections.map((section) => (
            <section key={section.title} className="space-y-2">
              <h2 className="font-display text-xl font-bold text-white">{section.title}</h2>
              <p className="text-sm text-zinc-300 leading-relaxed">{section.body}</p>
            </section>
          ))}
        </div>
      </div>
    </InfoPageShell>
  );
}

// --- 4. Privacy Policy Page ---
export function PrivacyPolicyPage({
  onNavigate,
  onBack,
  isAuthenticated,
}: {
  onNavigate: (page: InfoPageKind) => void;
  onBack: () => void;
  isAuthenticated: boolean;
}) {
  const sections = [
    {
      title: '1. Information We Collect',
      body: 'When you use StrikeChat, we store the information you choose to provide: your email address (such as Gmail), display name, StrikeChat ID, avatar, banner, bio, pronouns, custom status, friend requests, servers, channels, messages, GIFs, reactions, Sparks balance, quest claims, shop inventory, giveaway entries, and any inquiries submitted via the Contact Us form.',
    },
    {
      title: '2. Password & Account Security',
      body: 'We never store your password as plain text. Passwords are salted and hashed on the server using scrypt before saving. Active login sessions use secure server-side hashed tokens stored in HTTP-only cookies so your account stays signed in safely across visits.',
    },
    {
      title: '3. How We Use Your Data',
      body: 'Your data is used strictly to run StrikeChat: authenticating your account, delivering real-time server messages and DMs, syncing your profile across sessions, calculating quest progress and Sparks rewards, running Owner-hosted giveaways, and responding to Contact Us inquiries.',
    },
    {
      title: '4. Cookies & Local Storage',
      body: 'StrikeChat uses a single essential HTTP-only session cookie so you remain logged in when you close and reopen the app days, weeks, or months later. We do not sell your personal information or run third-party ad tracking cookies.',
    },
    {
      title: '5. Data Storage & Retention',
      body: 'Data created inside StrikeChat is written immediately to persistent server storage so chats, profiles, servers, and Sparks remain available when you return. You can edit your profile fields or delete your own messages at any time directly inside StrikeChat.',
    },
    {
      title: '6. Your Privacy Choices',
      body: `To request account deletion, data export, or report a privacy concern, send an email to the StrikeChat Owner at ${STRIKE_OWNER_EMAIL} or submit a request through the Contact Us page.`,
    },
  ];

  return (
    <InfoPageShell
      activePage="privacy"
      onNavigate={onNavigate}
      onBack={onBack}
      isAuthenticated={isAuthenticated}
    >
      <div className="max-w-3xl space-y-8">
        <div className="pb-6 border-b border-white/[0.08]">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#FF8A33] mb-2">
            <ShieldCheck className="w-4 h-4" />
            <span>Legal · Last updated December 2026</span>
          </div>
          <h1 className="font-display text-4xl font-extrabold text-white tracking-tight">
            Privacy Policy
          </h1>
          <p className="text-sm text-zinc-400 mt-2">
            How StrikeChat handles your Gmail, password, profile, messages, Sparks activity, and persistent data.
          </p>
        </div>

        <div className="space-y-7">
          {sections.map((section) => (
            <section key={section.title} className="space-y-2">
              <h2 className="font-display text-xl font-bold text-white">{section.title}</h2>
              <p className="text-sm text-zinc-300 leading-relaxed">{section.body}</p>
            </section>
          ))}
        </div>
      </div>
    </InfoPageShell>
  );
}
