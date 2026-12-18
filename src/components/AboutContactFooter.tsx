import { ArrowUpRight, Check, Copy, Mail, MessageCircle, Send } from 'lucide-react';
import type { ProfileConfig, SectionCopyConfig } from '../types/portfolio';
import { CornerBracket, SectionParallaxTilt, TiltBentoCard } from './BentoPrimitives';

interface AboutContactFooterProps {
  profile: ProfileConfig;
  sectionCopy: SectionCopyConfig;
  copiedEmail: boolean;
  onCopyEmail: () => void;
  onOpenInquiry: () => void;
}

export function AboutContactFooter({
  profile,
  sectionCopy,
  copiedEmail,
  onCopyEmail,
  onOpenInquiry,
}: AboutContactFooterProps) {
  const socials = [
    { label: 'Instagram', href: profile.instagramUrl },
    { label: 'Behance', href: profile.behanceUrl },
    { label: 'Gumroad', href: profile.gumroadUrl },
  ].filter((s) => Boolean(s.href && s.href.trim()));

  return (
    <footer
      id="contact"
      tabIndex={-1}
      aria-labelledby="contact-heading"
      className="scroll-mt-16 lg:scroll-mt-6 pt-10 pb-6 sm:pt-14 sm:pb-8 outline-none theme-surface"
    >
      <SectionParallaxTilt maxTilt={1.3} maxShift={5}>
        {/* Split Bento Footer Card: Solid Periwinkle + Obsidian */}
        <div data-gsap="spatial-group" className="grid grid-cols-1 lg:grid-cols-12 gap-4 xl:gap-5 items-stretch">
          {/* Left Primary Accent Card: Bio & Philosophy */}
          <TiltBentoCard maxTilt={3} className="lg:col-span-6 flex">
            <div
              data-gsap="spatial-card"
              data-cursor="bento"
              data-cursor-tone="periwinkle"
              style={{ backgroundColor: 'var(--periwinkle)' }}
              className="w-full rounded-[30px] text-white p-7 sm:p-9 flex flex-col justify-between gap-8 shadow-[0_20px_48px_-14px_rgba(72,64,160,0.28)]"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white/85">
                    {sectionCopy.footerAboutEyebrow}
                  </span>
                  <CornerBracket className="text-white/90" size={18} />
                </div>

                <h2
                  id="contact-heading"
                  data-gsap="section-heading"
                  className="text-3xl sm:text-4xl font-extrabold tracking-[-0.035em] leading-[1.08] [text-wrap:balance]"
                >
                  {sectionCopy.footerAboutHeading}
                </h2>

                <p className="text-sm sm:text-[15px] text-white/90 leading-relaxed max-w-lg whitespace-pre-line pt-1">
                  {sectionCopy.footerAboutBio}
                </p>
              </div>

              <div className="pt-5 border-t border-white/20 flex flex-wrap items-center justify-between gap-3 text-xs text-white/85 font-medium">
                <span>{profile.location}</span>
                <span>{profile.availability}</span>
              </div>
            </div>
          </TiltBentoCard>

          {/* Right Obsidian Card: Direct Contact Actions, Social Links & Start a Project */}
          <TiltBentoCard maxTilt={3} className="lg:col-span-6 flex">
            <div
              data-gsap="spatial-card"
              data-cursor="bento"
              data-cursor-tone="obsidian"
              style={{ backgroundColor: 'var(--obsidian)' }}
              className="w-full rounded-[30px] text-white p-7 sm:p-9 flex flex-col justify-between gap-8 shadow-[0_22px_52px_-14px_rgba(0,0,0,0.42)]"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white/65">
                    {sectionCopy.footerContactEyebrow}
                  </span>
                  <span style={{ color: 'var(--apricot)' }}>
                    <CornerBracket size={18} />
                  </span>
                </div>

                <h3 className="text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] leading-tight text-white">
                  {sectionCopy.footerContactHeading}
                </h3>
              </div>

              <div className="space-y-3">
                {/* Email Row: Copy + Mailto */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onCopyEmail}
                    data-cursor="action"
                    data-cursor-label={copiedEmail ? 'Copied' : 'Copy'}
                    data-cursor-tone="obsidian"
                    className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-white text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--apricot)]"
                    aria-label={`Copy ${profile.email}`}
                  >
                    {copiedEmail ? (
                      <Check
                        className="w-4 h-4"
                        style={{ color: 'var(--mint)' }}
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy
                        className="w-4 h-4"
                        style={{ color: 'var(--mint)' }}
                        aria-hidden="true"
                      />
                    )}
                    <span className="truncate max-w-[205px] sm:max-w-none">{profile.email}</span>
                    <span className="text-xs text-white/65 shrink-0">{copiedEmail ? 'Copied!' : 'Copy'}</span>
                  </button>

                  <a
                    href={`mailto:${profile.email}`}
                    className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--apricot)]"
                    aria-label={`Send email to ${profile.email}`}
                    title="Open in Mail app"
                  >
                    <Mail className="w-4 h-4" aria-hidden="true" />
                  </a>
                </div>

                {/* WhatsApp / Direct Call Row */}
                <div>
                  <a
                    href={profile.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 sm:gap-2.5 px-4 py-2.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--apricot)]"
                  >
                    <MessageCircle
                      className="w-4 h-4 shrink-0"
                      style={{ color: 'var(--apricot)' }}
                      aria-hidden="true"
                    />
                    <span className="font-mono tabular-nums whitespace-nowrap">{profile.phoneDisplay}</span>
                    <span className="text-xs text-white/65 whitespace-nowrap">WhatsApp / Call</span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-white/65 shrink-0" aria-hidden="true" />
                  </a>
                </div>
              </div>

              {/* Bottom Row: Primary Start a Project Button + Social Links */}
              <div className="pt-5 border-t border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={onOpenInquiry}
                  data-cursor="action"
                  data-cursor-label="Start"
                  data-cursor-tone="apricot"
                  style={{ backgroundColor: 'var(--apricot)' }}
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-full hover:brightness-105 text-[#111111] text-sm font-extrabold tracking-tight transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span>Start a Project</span>
                </button>

                <nav aria-label="Social links" className="flex flex-wrap items-center gap-2">
                  {socials.map((social) => (
                    <a
                      key={social.label}
                      href={social.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-xs font-semibold text-white/90 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--apricot)]"
                    >
                      <span>{social.label}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-white/65" aria-hidden="true" />
                    </a>
                  ))}
                </nav>
              </div>
            </div>
          </TiltBentoCard>
        </div>
      </SectionParallaxTilt>

      {/* Quiet Editorial Copyright Strip */}
      <div
        className="mt-6 px-1 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs"
        style={{ color: 'var(--ink-muted)' }}
      >
        <span>{sectionCopy.copyrightText}</span>
        <span>{sectionCopy.footerTagline}</span>
      </div>
    </footer>
  );
}

