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
        {/* Split Bento Footer Card: Refractive Periwinkle Glass + Refractive Obsidian Glass */}
        <div data-gsap="spatial-group" className="grid grid-cols-1 lg:grid-cols-12 gap-4 xl:gap-5 items-stretch">
          {/* Left Primary Accent Card: Bio & Philosophy */}
          <TiltBentoCard maxTilt={3} className="lg:col-span-6 flex">
            <div
              data-gsap="spatial-card"
              data-cursor="bento"
              data-cursor-tone="periwinkle"
              className="w-full rounded-[30px] text-white p-6 sm:p-8 flex flex-col justify-between gap-6 liquid-glass-tint-periwinkle"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white/90">
                    {sectionCopy.footerAboutEyebrow}
                  </span>
                  <CornerBracket className="text-white/90" size={18} />
                </div>

                <h2
                  id="contact-heading"
                  data-gsap="section-heading"
                  className="text-3xl sm:text-4xl font-extrabold tracking-[-0.035em] leading-[1.08] [text-wrap:balance] drop-shadow-[0_2px_10px_rgba(0,0,0,0.18)]"
                >
                  {sectionCopy.footerAboutHeading}
                </h2>
              </div>

              <div className="liquid-glass-inner-plate rounded-[24px] p-5 sm:p-6 flex flex-col justify-between gap-5">
                <p className="text-sm sm:text-[15px] text-white/95 leading-relaxed max-w-lg whitespace-pre-line">
                  {sectionCopy.footerAboutBio}
                </p>

                <div className="pt-4 border-t border-white/25 flex flex-wrap items-center justify-between gap-3 text-xs text-white/90 font-medium">
                  <span>{profile.location}</span>
                  <span>{profile.availability}</span>
                </div>
              </div>
            </div>
          </TiltBentoCard>

          {/* Right Obsidian Card: Direct Contact Actions, Social Links & Start a Project */}
          <TiltBentoCard maxTilt={3} className="lg:col-span-6 flex">
            <div
              data-gsap="spatial-card"
              data-cursor="bento"
              data-cursor-tone="obsidian"
              className="w-full rounded-[30px] text-white p-6 sm:p-8 flex flex-col justify-between gap-6 liquid-glass-tint-obsidian"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white/75">
                    {sectionCopy.footerContactEyebrow}
                  </span>
                  <span style={{ color: 'var(--apricot)' }}>
                    <CornerBracket size={18} />
                  </span>
                </div>

                <h3 className="text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] leading-tight">
                  {sectionCopy.footerContactHeading}
                </h3>
              </div>

              {/* Nested Frosted Glass Plate for Direct Interactive Contact Controls */}
              <div className="liquid-glass-inner-plate rounded-[24px] p-5 sm:p-6 flex flex-col justify-between gap-5">
                <div className="space-y-3">
                  {/* Email Row: Copy + Mailto */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={onCopyEmail}
                      data-cursor="action"
                      data-cursor-label={copiedEmail ? 'Copied' : 'Copy'}
                      data-cursor-tone="obsidian"
                      className="liquid-glass-capsule-btn inline-flex items-center gap-2.5 px-4 py-3 text-white text-sm font-semibold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--apricot)]"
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
                      <span className="break-all sm:break-normal">{profile.email}</span>
                      <span className="text-xs text-white/75">{copiedEmail ? 'Copied!' : 'Copy'}</span>
                    </button>

                    <a
                      href={`mailto:${profile.email}`}
                      className="liquid-glass-circle-btn inline-flex items-center justify-center w-11 h-11 text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--apricot)]"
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
                      className="liquid-glass-capsule-btn inline-flex items-center gap-2.5 px-4 py-3 text-white text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--apricot)]"
                    >
                      <MessageCircle
                        className="w-4 h-4"
                        style={{ color: 'var(--apricot)' }}
                        aria-hidden="true"
                      />
                      <span className="font-mono tabular-nums">{profile.phoneDisplay}</span>
                      <span className="text-xs text-white/75">WhatsApp / Call</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-white/70" aria-hidden="true" />
                    </a>
                  </div>
                </div>

                {/* Bottom Row: Primary Start a Project Button + Social Links */}
                <div className="pt-4 border-t border-white/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={onOpenInquiry}
                    data-cursor="action"
                    data-cursor-label="Start"
                    data-cursor-tone="apricot"
                    className="liquid-glass-tint-apricot inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-full hover:opacity-95 text-[#111111] text-sm font-extrabold tracking-tight transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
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
                        className="liquid-glass-capsule-btn inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold text-white/95 whitespace-nowrap shrink-0"
                      >
                        <span>{social.label}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-white/75" aria-hidden="true" />
                      </a>
                    ))}
                  </nav>
                </div>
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

