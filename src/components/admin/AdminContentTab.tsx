import React, { useState } from 'react';
import { FolderOpen, Loader2, Save } from 'lucide-react';
import type { MediaItem, MediaKind, SiteConfig } from '../../types/portfolio';
import { MediaPickerModal } from '../media/MediaPickerModal';
import { AdminBeforeAfterPreview, ThemeAwareImageField } from './AdminSharedControls';

interface AdminContentTabProps {
  draftConfig: SiteConfig;
  mediaItems: MediaItem[];
  saving: boolean;
  onUpdateConfig: (updater: (prev: SiteConfig) => SiteConfig) => void;
  onSaveConfig: () => Promise<void>;
  onNotify: (text: string, isError?: boolean) => void;
}

type PickerTarget =
  | null
  | { field: 'portrait'; kinds: MediaKind[] }
  | { field: 'showreelThumb'; kinds: MediaKind[] }
  | { field: 'showreelVideo'; kinds: MediaKind[] }
  | { field: 'retouchAfter'; kinds: MediaKind[] }
  | { field: 'retouchBefore'; kinds: MediaKind[] };

export function AdminContentTab({
  draftConfig,
  mediaItems,
  saving,
  onUpdateConfig,
  onSaveConfig,
  onNotify,
}: AdminContentTabProps) {
  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);

  const handlePickerSelect = (item: MediaItem) => {
    if (!pickerTarget) return;
    if (pickerTarget.field === 'portrait') {
      const url = item.playbackUrl || item.thumbnailUrl;
      onUpdateConfig((prev) => ({
        ...prev,
        profile: { ...prev.profile, portraitUrl: url },
      }));
    } else if (pickerTarget.field === 'showreelThumb') {
      const url = item.thumbnailUrl || item.playbackUrl;
      onUpdateConfig((prev) => ({
        ...prev,
        showreel: { ...prev.showreel, thumbnailUrl: url },
      }));
    } else if (pickerTarget.field === 'showreelVideo') {
      const url = item.originalUrl || item.playbackUrl;
      onUpdateConfig((prev) => ({
        ...prev,
        showreel: { ...prev.showreel, videoUrl: url },
      }));
    } else if (pickerTarget.field === 'retouchAfter') {
      const url = item.playbackUrl || item.thumbnailUrl;
      onUpdateConfig((prev) => ({
        ...prev,
        retouching: { ...prev.retouching, imageUrl: url },
      }));
    } else if (pickerTarget.field === 'retouchBefore') {
      const url = item.playbackUrl || item.thumbnailUrl;
      onUpdateConfig((prev) => ({
        ...prev,
        retouching: { ...prev.retouching, beforeImageUrl: url },
      }));
    }
    onNotify(`Inserted "${item.title}" from Media Library.`);
    setPickerTarget(null);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-[24px] bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight">Profile, Hero &amp; Showreel</h2>
          <p className="text-xs text-[var(--ink-secondary)]">
            Edit identity details, hero tiles, showreel links, section headlines, and editorial retouching showcase.
          </p>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={onSaveConfig}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-white text-xs font-extrabold cursor-pointer disabled:opacity-60 shrink-0"
          style={{ backgroundColor: 'var(--obsidian)' }}
        >
          {saving ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>{saving ? 'Saving…' : 'Save Site Content'}</span>
        </button>
      </div>

      {/* 1. Profile & Contact */}
      <section className="rounded-[24px] bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-4">
        <h3 className="text-base font-extrabold tracking-tight">Profile &amp; Contact</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ThemeAwareImageField
            label="Studio Portrait"
            value={draftConfig.profile.portraitUrl}
            onChange={(url) =>
              onUpdateConfig((prev) => ({
                ...prev,
                profile: { ...prev.profile, portraitUrl: url },
              }))
            }
            previewAspectClass="aspect-square"
            onOpenMediaPicker={() => setPickerTarget({ field: 'portrait', kinds: ['image'] })}
            onError={(msg) => onNotify(msg, true)}
          />

          <div className="space-y-3">
            <div>
              <label className="text-xs font-bold block mb-1">Full Name</label>
              <input
                type="text"
                value={draftConfig.profile.name}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    profile: { ...prev.profile, name: e.target.value },
                  }))
                }
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              />
            </div>

            <div>
              <label className="text-xs font-bold block mb-1">Role / Headline</label>
              <input
                type="text"
                value={draftConfig.profile.role}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    profile: { ...prev.profile, role: e.target.value },
                  }))
                }
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold block mb-1">Email</label>
                <input
                  type="email"
                  value={draftConfig.profile.email}
                  onChange={(e) =>
                    onUpdateConfig((prev) => ({
                      ...prev,
                      profile: { ...prev.profile, email: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-bold block mb-1">Phone Display</label>
                <input
                  type="text"
                  value={draftConfig.profile.phoneDisplay}
                  onChange={(e) =>
                    onUpdateConfig((prev) => ({
                      ...prev,
                      profile: { ...prev.profile, phoneDisplay: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold block mb-1">Location</label>
                <input
                  type="text"
                  value={draftConfig.profile.location}
                  onChange={(e) =>
                    onUpdateConfig((prev) => ({
                      ...prev,
                      profile: { ...prev.profile, location: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-bold block mb-1">Availability</label>
                <input
                  type="text"
                  value={draftConfig.profile.availability}
                  onChange={(e) =>
                    onUpdateConfig((prev) => ({
                      ...prev,
                      profile: { ...prev.profile, availability: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
          <div>
            <label className="text-xs font-bold block mb-1">Instagram URL</label>
            <input
              type="url"
              value={draftConfig.profile.instagramUrl}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  profile: { ...prev.profile, instagramUrl: e.target.value },
                }))
              }
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-bold block mb-1">Behance URL</label>
            <input
              type="url"
              value={draftConfig.profile.behanceUrl}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  profile: { ...prev.profile, behanceUrl: e.target.value },
                }))
              }
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-bold block mb-1">Gumroad URL</label>
            <input
              type="url"
              value={draftConfig.profile.gumroadUrl}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  profile: { ...prev.profile, gumroadUrl: e.target.value },
                }))
              }
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-bold block mb-1">WhatsApp URL</label>
            <input
              type="url"
              value={draftConfig.profile.whatsappUrl}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  profile: { ...prev.profile, whatsappUrl: e.target.value },
                }))
              }
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
            />
          </div>
        </div>
      </section>

      {/* 2. Hero Bento Copy */}
      <section className="rounded-[24px] bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-4">
        <h3 className="text-base font-extrabold tracking-tight">Hero Bento Tiles Copy</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {(
            [
              ['greetingPrefix', 'Greeting Prefix'],
              ['displayTitle', 'Display Title'],
              ['worksLabel', 'Works Label'],
              ['worksSublabel', 'Works Sublabel'],
              ['showreelLabel', 'Showreel CTA Label'],
              ['ugcTileTitle', 'UGC Tile Title'],
              ['ugcTileSubtitle', 'UGC Tile Subtitle'],
              ['brandTileTitle', 'Brand Tile Title'],
              ['brandTileSubtitle', 'Brand Tile Subtitle'],
              ['clientsTileTitle', 'Clients Tile Title'],
              ['aiTileTitle', 'AI & Editorial Tile Title'],
              ['aiTileSubtitle', 'AI & Editorial Subtitle'],
            ] as const
          ).map(([key, label]) => (
            <div key={key}>
              <label className="text-xs font-bold block mb-1">{label}</label>
              <input
                type="text"
                value={draftConfig.hero[key]}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    hero: { ...prev.hero, [key]: e.target.value },
                  }))
                }
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              />
            </div>
          ))}
        </div>
      </section>

      {/* 3. Featured Showreel */}
      <section className="rounded-[24px] bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-4">
        <h3 className="text-base font-extrabold tracking-tight">Featured Hero Showreel</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ThemeAwareImageField
            label="Showreel Cover Thumbnail"
            value={draftConfig.showreel.thumbnailUrl}
            onChange={(url) =>
              onUpdateConfig((prev) => ({
                ...prev,
                showreel: { ...prev.showreel, thumbnailUrl: url },
              }))
            }
            onOpenMediaPicker={() => setPickerTarget({ field: 'showreelThumb', kinds: ['image'] })}
            onError={(msg) => onNotify(msg, true)}
          />

          <div className="space-y-3">
            <div>
              <label className="text-xs font-bold block mb-1">Showreel Title</label>
              <input
                type="text"
                value={draftConfig.showreel.title}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    showreel: { ...prev.showreel, title: e.target.value },
                  }))
                }
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold">
                  Showreel Video URL (MP4, Drive, Instagram Reel, or Media Library)
                </label>
                <button
                  type="button"
                  onClick={() => setPickerTarget({ field: 'showreelVideo', kinds: ['video'] })}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[11px] font-bold cursor-pointer"
                >
                  <FolderOpen className="w-3 h-3" aria-hidden="true" />
                  <span>Pick Video</span>
                </button>
              </div>
              <input
                type="text"
                value={draftConfig.showreel.videoUrl}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    showreel: { ...prev.showreel, videoUrl: e.target.value },
                  }))
                }
                placeholder="/api/media/file/... or https://..."
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold block mb-1">Duration (sec)</label>
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={draftConfig.showreel.durationSeconds}
                  onChange={(e) =>
                    onUpdateConfig((prev) => ({
                      ...prev,
                      showreel: {
                        ...prev.showreel,
                        durationSeconds: Number(e.target.value) || 30,
                      },
                    }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-bold block mb-1">Client Label</label>
                <input
                  type="text"
                  value={draftConfig.showreel.client}
                  onChange={(e) =>
                    onUpdateConfig((prev) => ({
                      ...prev,
                      showreel: { ...prev.showreel, client: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Editorial Retouching Showcase Card */}
      <section className="rounded-[24px] bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-4">
        <h3 className="text-base font-extrabold tracking-tight">Editorial Retouching Showcase</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ThemeAwareImageField
            label="Retouched (After) Portrait"
            value={draftConfig.retouching.imageUrl}
            onChange={(url) =>
              onUpdateConfig((prev) => ({
                ...prev,
                retouching: { ...prev.retouching, imageUrl: url },
              }))
            }
            onOpenMediaPicker={() => setPickerTarget({ field: 'retouchAfter', kinds: ['image'] })}
            onError={(msg) => onNotify(msg, true)}
          />
          <ThemeAwareImageField
            label="Original (Before) Portrait (optional)"
            value={draftConfig.retouching.beforeImageUrl || ''}
            onChange={(url) =>
              onUpdateConfig((prev) => ({
                ...prev,
                retouching: { ...prev.retouching, beforeImageUrl: url },
              }))
            }
            onOpenMediaPicker={() => setPickerTarget({ field: 'retouchBefore', kinds: ['image'] })}
            onError={(msg) => onNotify(msg, true)}
          />
        </div>

        <AdminBeforeAfterPreview
          beforeUrl={draftConfig.retouching.beforeImageUrl}
          afterUrl={draftConfig.retouching.imageUrl}
          title={draftConfig.retouching.title}
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-bold block mb-1">Retouching Title</label>
            <input
              type="text"
              value={draftConfig.retouching.title}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  retouching: { ...prev.retouching, title: e.target.value },
                }))
              }
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-bold block mb-1">Tools Summary</label>
            <input
              type="text"
              value={draftConfig.retouching.toolsSummary}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  retouching: { ...prev.retouching, toolsSummary: e.target.value },
                }))
              }
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
            />
          </div>
        </div>
        <div>
          <label className="text-xs font-bold block mb-1">Description</label>
          <textarea
            rows={2}
            value={draftConfig.retouching.subtitle}
            onChange={(e) =>
              onUpdateConfig((prev) => ({
                ...prev,
                retouching: { ...prev.retouching, subtitle: e.target.value },
              }))
            }
            className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
          />
        </div>
      </section>

      {/* 5. Section Copy & Footer */}
      <section className="rounded-[24px] bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-4">
        <h3 className="text-base font-extrabold tracking-tight">Section Headlines &amp; Footer</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {(
            [
              ['ugcHeading', 'UGC Section Heading'],
              ['designHeading', 'Design Section Heading'],
              ['footerAboutHeading', 'Footer About Heading'],
              ['footerContactHeading', 'Footer Contact Heading'],
              ['copyrightText', 'Copyright Text'],
              ['footerTagline', 'Footer Tagline'],
            ] as const
          ).map(([key, label]) => (
            <div key={key}>
              <label className="text-xs font-bold block mb-1">{label}</label>
              <input
                type="text"
                value={draftConfig.sections[key]}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    sections: { ...prev.sections, [key]: e.target.value },
                  }))
                }
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              />
            </div>
          ))}
        </div>
        <div>
          <label className="text-xs font-bold block mb-1">About Bio</label>
          <textarea
            rows={3}
            value={draftConfig.sections.footerAboutBio}
            onChange={(e) =>
              onUpdateConfig((prev) => ({
                ...prev,
                sections: { ...prev.sections, footerAboutBio: e.target.value },
              }))
            }
            className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
          />
        </div>
      </section>

      <MediaPickerModal
        isOpen={Boolean(pickerTarget)}
        mediaItems={mediaItems}
        allowedKinds={pickerTarget?.kinds}
        onSelect={handlePickerSelect}
        onClose={() => setPickerTarget(null)}
      />
    </div>
  );
}
