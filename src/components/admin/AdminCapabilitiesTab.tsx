import React, { useState } from 'react';
import { Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { CAPABILITIES } from '../../data/portfolioData';
import {
  batchSaveCapabilities,
  deleteCapability,
  saveCapability,
} from '../../services/portfolioStore';
import type { CapabilityItem } from '../../types/portfolio';
import { ConfirmActionModal } from './AdminSharedControls';

interface AdminCapabilitiesTabProps {
  capabilities: CapabilityItem[];
  isUnseeded: boolean;
  saving: boolean;
  setSaving: (val: boolean) => void;
  onNotify: (text: string, isError?: boolean) => void;
}

const EMPTY_CAPABILITY: Omit<CapabilityItem, 'id'> = {
  number: '04',
  title: '',
  summary: '',
  deliverables: [],
  accentBg: '#8A85E8',
  accentText: '#FFFFFF',
};

export function AdminCapabilitiesTab({
  capabilities,
  isUnseeded,
  saving,
  setSaving,
  onNotify,
}: AdminCapabilitiesTabProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Omit<CapabilityItem, 'id'>>(EMPTY_CAPABILITY);
  const [deliverablesText, setDeliverablesText] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<CapabilityItem | null>(null);

  const ensureCloudSeeded = async () => {
    if (!isUnseeded) return;
    await batchSaveCapabilities(CAPABILITIES);
  };

  const handleSelectEdit = (cap: CapabilityItem, idx: number) => {
    setEditingId(cap.id || `cap-${idx + 1}`);
    setDraft({
      number: cap.number,
      title: cap.title,
      summary: cap.summary,
      deliverables: [...cap.deliverables],
      accentBg: cap.accentBg,
      accentText: cap.accentText,
      sortOrder: cap.sortOrder ?? idx,
    });
    setDeliverablesText(cap.deliverables.join('\n'));
  };

  const handleNew = () => {
    setEditingId(null);
    setDraft({
      ...EMPTY_CAPABILITY,
      number: `0${capabilities.length + 1}`,
      sortOrder: capabilities.length,
    });
    setDeliverablesText('');
  };

  const handleSave = async () => {
    if (!draft.title.trim()) {
      onNotify('Please enter a capability title.', true);
      return;
    }
    setSaving(true);
    try {
      await ensureCloudSeeded();
      const deliverables = deliverablesText
        .split('\n')
        .map((d) => d.trim())
        .filter(Boolean)
        .slice(0, 8);
      await saveCapability(
        {
          ...draft,
          id: editingId || undefined,
          deliverables,
        },
        draft.sortOrder ?? capabilities.length,
      );
      onNotify(`Saved capability "${draft.title.trim()}".`);
      handleNew();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save capability.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget?.id) {
      setDeleteTarget(null);
      return;
    }
    setSaving(true);
    try {
      await ensureCloudSeeded();
      await deleteCapability(deleteTarget.id);
      onNotify(`Deleted capability "${deleteTarget.title}".`);
      if (editingId === deleteTarget.id) handleNew();
      setDeleteTarget(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete capability.', true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-[24px] bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight">Capabilities &amp; Service Pillars</h2>
          <p className="text-xs text-[var(--ink-secondary)]">
            Manage the structured capability cards displayed in the Clients &amp; Capabilities section.
          </p>
        </div>
        <button
          type="button"
          onClick={handleNew}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-extrabold cursor-pointer"
          style={{ backgroundColor: 'var(--periwinkle)' }}
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>New Capability</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 space-y-3">
          {capabilities.map((cap, idx) => {
            const key = cap.id || `cap-${idx + 1}`;
            const active = editingId === key;
            return (
              <div
                key={key}
                className={`rounded-2xl p-4 border transition-all flex items-start justify-between gap-3 ${
                  active
                    ? 'bg-[var(--periwinkle)]/12 border-[var(--periwinkle)]'
                    : 'bg-[var(--surface-card)] border-[var(--border-subtle)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelectEdit(cap, idx)}
                  className="text-left flex-1 min-w-0 cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="px-2 py-0.5 rounded-md text-[10px] font-extrabold"
                      style={{ backgroundColor: cap.accentBg, color: cap.accentText }}
                    >
                      {cap.number}
                    </span>
                    <span className="text-xs font-extrabold truncate">{cap.title}</span>
                  </div>
                  <p className="text-[11px] text-[var(--ink-secondary)] line-clamp-2 mt-1">
                    {cap.summary}
                  </p>
                </button>
                {cap.id && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(cap)}
                    aria-label={`Delete ${cap.title}`}
                    className="p-2 rounded-xl text-[#E5484D] hover:bg-[#E5484D]/12 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="lg:col-span-7 rounded-[24px] bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-4">
          <h3 className="text-base font-extrabold">
            {editingId ? 'Edit Capability' : 'Add New Capability'}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="text-xs font-bold block mb-1">Number</label>
              <input
                type="text"
                value={draft.number}
                onChange={(e) => setDraft((d) => ({ ...d, number: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="text-xs font-bold block mb-1">Title</label>
              <input
                type="text"
                value={draft.title}
                onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                placeholder="Brand & Packaging Systems"
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold block mb-1">Summary</label>
            <textarea
              rows={3}
              value={draft.summary}
              onChange={(e) => setDraft((d) => ({ ...d, summary: e.target.value }))}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-bold block mb-1">Deliverables (one per line)</label>
            <textarea
              rows={4}
              value={deliverablesText}
              onChange={(e) => setDeliverablesText(e.target.value)}
              placeholder={'Visual Identity Suites\nPackaging & Label Architecture'}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={draft.accentBg}
                aria-label="Capability card background color"
                onChange={(e) => setDraft((d) => ({ ...d, accentBg: e.target.value.toUpperCase() }))}
                className="w-9 h-9 rounded-lg border border-[var(--border-subtle)] cursor-pointer"
              />
              <span className="text-xs font-bold">Card Accent Fill</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={draft.accentText}
                aria-label="Capability card text color"
                onChange={(e) =>
                  setDraft((d) => ({ ...d, accentText: e.target.value.toUpperCase() }))
                }
                className="w-9 h-9 rounded-lg border border-[var(--border-subtle)] cursor-pointer"
              />
              <span className="text-xs font-bold">Card Text Color</span>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: 'var(--obsidian)' }}
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{saving ? 'Saving…' : 'Save Capability'}</span>
            </button>
          </div>
        </div>
      </div>

      <ConfirmActionModal
        isOpen={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.title || 'capability'}"?`}
        description="This removes this capability card from your live portfolio."
        busy={saving}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
