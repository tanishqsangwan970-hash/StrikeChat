import React from 'react';
import { Check, Clock, Crown, Gift, Rocket, ShieldCheck, Zap } from 'lucide-react';
import type { PublicUser } from '../types';
import { STRIKE_IMAGES } from '../lib/assets';
import { SparkIcon } from './StrikeLogo';

const PERKS = [
  { label: 'Message length limit', free: '1,000 chars', basic: '1,500 chars', flare: '2,000 chars' },
  { label: 'Quest Spark multiplier', free: '1.0×', basic: '1.1× bonus', flare: '1.2× (+20% bonus)' },
  { label: 'Included Server Boosts', free: '0 tokens', basic: '1 token / mo', flare: '2 tokens / mo' },
  { label: 'Animated decorations & badge', free: 'Standard', basic: 'Flare Basic badge', flare: 'Full Flare badge' },
  { label: 'Monthly price (INR)', free: '₹0', basic: '₹199 / month', flare: '₹499 / month' },
  { label: 'Status', free: 'Active', basic: 'Coming Soon', flare: 'Coming Soon' },
];

export function PlayerView({
  currentUser,
  onOpenContact,
  onGiftPlan,
}: {
  currentUser: PublicUser;
  onActivatePlayer?: (method: 'sparks' | 'trial') => Promise<void>;
  onOpenContact?: () => void;
  onGiftPlan?: (tier: 'flare_basic' | 'flare', name: string, priceInr: number) => void;
}) {
  return (
    <div className="flex flex-col h-full bg-[#0C0C0F]">
      <header className="h-14 shrink-0 px-6 border-b border-white/[0.07] flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Zap className="w-4 h-4 text-[#FF6A00]" />
          <h1 className="font-display font-bold text-white text-base">StrikeChat Flare</h1>
        </div>
        <div className="flex items-center gap-1.5 font-mono-tabular text-xs text-[#FF8A33]">
          <Clock className="w-3.5 h-3.5" />
          <span>Coming Soon</span>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-6 py-8">
        <div className="max-w-5xl mx-auto space-y-10">
          {/* Hero */}
          <div className="relative rounded-2xl overflow-hidden border border-white/10 p-8 sm:p-10 bg-[#121216]">
            <img
              src={STRIKE_IMAGES.bannerMagma}
              alt="StrikeChat Flare backdrop"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-45"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#09090B]/95 via-[#09090B]/80 to-[#09090B]/40" />

            <div className="relative z-10 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF8A33] mb-2">
                <Clock className="w-3.5 h-3.5" />
                <span>{currentUser.isPlayer ? 'Flare active' : 'Paid Membership · Coming Soon'}</span>
              </div>
              <h2 className="font-display text-4xl font-extrabold tracking-tight text-white">
                Ignite your profile with Flare
              </h2>
              <p className="text-sm text-zinc-300 mt-3 leading-relaxed">
                Flare is StrikeChat’s official paid membership — separate from Sparks. Choose between{' '}
                <span className="text-white font-semibold">Flare Basic (₹199/month)</span> and{' '}
                <span className="text-white font-semibold">Flare (₹499/month)</span> when payments
                open soon.
              </p>
            </div>
          </div>

          {/* Two Coming Soon Plans */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            {/* Flare Basic */}
            <div className="rounded-2xl bg-[#121216] border border-white/10 p-7 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF8A33]">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Coming Soon</span>
                  </span>
                  <Zap className="w-4 h-4 text-[#FF6A00]" />
                </div>
                <h3 className="font-display text-2xl font-extrabold text-white">Flare Basic</h3>
                <p className="text-sm text-zinc-400 mt-1">
                  Essential paid upgrade with extra boost power and profile identity perks.
                </p>

                <div className="mt-5 pb-5 border-b border-white/[0.08] flex items-baseline gap-1.5">
                  <span className="font-display text-4xl font-extrabold font-mono-tabular text-white">
                    ₹199
                  </span>
                  <span className="text-sm text-zinc-400">/ month</span>
                </div>
                <p className="text-xs text-zinc-500 mt-2">Real-money subscription (INR) · Cannot be bought with Sparks</p>

                <ul className="mt-5 space-y-2.5 text-sm text-zinc-200">
                  <li className="flex items-center gap-2.5">
                    <Check className="w-4 h-4 text-[#FF6A00] shrink-0" />
                    <span>1 Server Boost Token every month</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="w-4 h-4 text-[#FF6A00] shrink-0" />
                    <span>10% bonus Sparks on quests</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="w-4 h-4 text-[#FF6A00] shrink-0" />
                    <span>1,500-character message limit</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="w-4 h-4 text-[#FF6A00] shrink-0" />
                    <span>Flare Basic profile badge</span>
                  </li>
                </ul>
              </div>

              <div className="mt-7 flex items-center gap-2.5">
                <button
                  type="button"
                  disabled
                  className="flex-1 py-2.5 rounded-lg bg-white/[0.08] border border-white/10 text-zinc-300 text-sm font-semibold cursor-not-allowed"
                >
                  Coming Soon · ₹199/mo
                </button>
                {onGiftPlan && (
                  <button
                    type="button"
                    onClick={() => onGiftPlan('flare_basic', 'Flare Basic', 199)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-white/[0.08] hover:bg-[#FF6A00]/25 border border-white/15 hover:border-[#FF6A00]/45 text-white hover:text-[#FF9D52] text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Gift className="w-4 h-4" />
                    <span>Gift</span>
                  </button>
                )}
              </div>
            </div>

            {/* Flare Main */}
            <div className="rounded-2xl bg-[#121216] border border-[#FF6A00] p-7 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF8A33]">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Coming Soon</span>
                  </span>
                  <Crown className="w-4 h-4 text-[#FF6A00]" />
                </div>
                <h3 className="font-display text-2xl font-extrabold text-white">Flare</h3>
                <p className="text-sm text-zinc-400 mt-1">
                  The main StrikeChat membership with full animations, boosts, and VIP perks.
                </p>

                <div className="mt-5 pb-5 border-b border-white/[0.08] flex items-baseline gap-1.5">
                  <span className="font-display text-4xl font-extrabold font-mono-tabular text-white">
                    ₹499
                  </span>
                  <span className="text-sm text-zinc-400">/ month</span>
                </div>
                <p className="text-xs text-zinc-500 mt-2">Real-money subscription (INR) · Cannot be bought with Sparks</p>

                <ul className="mt-5 space-y-2.5 text-sm text-zinc-200">
                  <li className="flex items-center gap-2.5">
                    <SparkIcon className="w-4 h-4 text-[#FF6A00] shrink-0" />
                    <span>2 Server Boost Tokens every month</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <SparkIcon className="w-4 h-4 text-[#FF6A00] shrink-0" />
                    <span>20% bonus Sparks on quests</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <SparkIcon className="w-4 h-4 text-[#FF6A00] shrink-0" />
                    <span>Full 2,000-character message limit</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <SparkIcon className="w-4 h-4 text-[#FF6A00] shrink-0" />
                    <span>Exclusive Flare animated frames, banners & badge</span>
                  </li>
                </ul>
              </div>

              <div className="mt-7 flex items-center gap-2.5">
                <button
                  type="button"
                  disabled
                  className="flex-1 py-2.5 rounded-lg bg-[#FF6A00]/20 border border-[#FF6A00]/50 text-[#FF8A33] text-sm font-semibold cursor-not-allowed"
                >
                  Coming Soon · ₹499/mo
                </button>
                {onGiftPlan && (
                  <button
                    type="button"
                    onClick={() => onGiftPlan('flare', 'Flare', 499)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#FF6A00] hover:bg-[#e55f00] text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Gift className="w-4 h-4" />
                    <span>Gift</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Perk Highlights */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <Rocket className="w-5 h-5 text-[#FF6A00] mb-2.5" />
              <h3 className="font-display font-bold text-white text-base">Monthly Server Boosts</h3>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                Power up your favorite StrikeChat servers every month with included Boost Tokens.
              </p>
            </div>
            <div>
              <SparkIcon className="w-5 h-5 text-[#FF6A00] mb-2.5" />
              <h3 className="font-display font-bold text-white text-base">Bonus Quest Sparks</h3>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                Flare is paid in rupees — and earns you extra Sparks on every quest you claim.
              </p>
            </div>
            <div>
              <ShieldCheck className="w-5 h-5 text-[#FF6A00] mb-2.5" />
              <h3 className="font-display font-bold text-white text-base">Animated Flare Profile</h3>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                Stand out with the Flare badge and exclusive animated avatar & banner styles.
              </p>
            </div>
          </div>

          {/* Comparison Table */}
          <div className="border-t border-white/[0.08] overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[540px]">
              <thead>
                <tr className="border-b border-white/[0.08] text-xs text-zinc-400">
                  <th className="py-3 font-medium">Feature</th>
                  <th className="py-3 font-medium">Free</th>
                  <th className="py-3 font-medium text-white">Flare Basic (₹199/mo)</th>
                  <th className="py-3 font-semibold text-[#FF8A33]">Flare (₹499/mo)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {PERKS.map((row) => (
                  <tr key={row.label}>
                    <td className="py-3.5 text-zinc-200">{row.label}</td>
                    <td className="py-3.5 text-zinc-400 font-mono-tabular text-xs">{row.free}</td>
                    <td className="py-3.5 text-zinc-200 font-mono-tabular text-xs">{row.basic}</td>
                    <td className="py-3.5 text-white font-medium font-mono-tabular text-xs">
                      {row.flare}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {onOpenContact && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onOpenContact}
                className="text-xs font-medium text-[#FF8A33] hover:text-white transition-colors cursor-pointer"
              >
                Questions about Flare launch? Contact the Owner →
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
