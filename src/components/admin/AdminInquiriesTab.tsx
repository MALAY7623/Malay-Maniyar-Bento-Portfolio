import React, { useMemo, useState } from 'react';
import { CheckCircle2, Mail, Trash2 } from 'lucide-react';
import {
  bulkUpdateInquiryStatus,
  deleteInquiry,
  updateInquiryStatus,
} from '../../services/portfolioStore';
import type { InquiryStatus, ProjectInquiryRecord } from '../../types/portfolio';
import { ConfirmActionModal } from './AdminSharedControls';

interface AdminInquiriesTabProps {
  inquiries: ProjectInquiryRecord[];
  saving: boolean;
  setSaving: (val: boolean) => void;
  onNotify: (text: string, isError?: boolean) => void;
}

const STATUS_STYLE: Record<InquiryStatus, string> = {
  new: 'bg-[#FFC966]/30 text-[#7A4D00] dark:text-[#FFC966]',
  reviewed: 'bg-[#8A85E8]/20 text-[#4943A8] dark:text-[#B9B6FF]',
  replied: 'bg-[#82D1AA]/25 text-[#115E3B] dark:text-[#82D1AA]',
};

export function AdminInquiriesTab({
  inquiries,
  saving,
  setSaving,
  onNotify,
}: AdminInquiriesTabProps) {
  const [filter, setFilter] = useState<'all' | InquiryStatus>('all');
  const [deleteTarget, setDeleteTarget] = useState<ProjectInquiryRecord | null>(null);

  const filtered = useMemo(() => {
    if (filter === 'all') return inquiries;
    return inquiries.filter((i) => i.status === filter);
  }, [inquiries, filter]);

  const unreadIds = useMemo(
    () => inquiries.filter((i) => i.status === 'new').map((i) => i.id),
    [inquiries],
  );

  const handleStatusChange = async (id: string, status: InquiryStatus) => {
    setSaving(true);
    try {
      await updateInquiryStatus(id, status);
      onNotify(`Inquiry marked as "${status}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update status.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleMarkAllReviewed = async () => {
    if (unreadIds.length === 0) return;
    setSaving(true);
    try {
      await bulkUpdateInquiryStatus(unreadIds, 'reviewed');
      onNotify(`Marked ${unreadIds.length} inquiries as reviewed.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bulk update failed.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteInquiry(deleteTarget.id);
      onNotify(`Deleted inquiry from ${deleteTarget.name}.`);
      setDeleteTarget(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete inquiry.', true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-[24px] bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight">Client Inquiries Inbox</h2>
          <p className="text-xs text-[var(--ink-secondary)]">
            Track leads submitted through your portfolio inquiry drawer.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'new', 'reviewed', 'replied'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setFilter(status)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize cursor-pointer border ${
                filter === status
                  ? 'bg-[var(--periwinkle)] text-white border-transparent'
                  : 'bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--ink-secondary)]'
              }`}
            >
              {status}
            </button>
          ))}

          {unreadIds.length > 0 && (
            <button
              type="button"
              disabled={saving}
              onClick={handleMarkAllReviewed}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Mark New Reviewed</span>
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-[24px] bg-[var(--surface-card)] border border-dashed border-[var(--border-subtle)] p-12 text-center space-y-1">
          <p className="text-sm font-extrabold">No inquiries in this filter</p>
          <p className="text-xs text-[var(--ink-secondary)]">
            New project messages from prospective clients appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-extrabold">{item.name}</h3>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                        STATUS_STYLE[item.status]
                      }`}
                    >
                      {item.status}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-[var(--surface-elevated)] text-[10px] font-bold text-[var(--ink-secondary)]">
                      {item.projectType}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--ink-secondary)] flex flex-wrap items-center gap-2">
                    <a
                      href={`mailto:${item.email}`}
                      className="inline-flex items-center gap-1 hover:underline text-[var(--periwinkle)] font-semibold"
                    >
                      <Mail className="w-3 h-3" aria-hidden="true" />
                      <span>{item.email}</span>
                    </a>
                    <span>·</span>
                    <span>{new Date(item.createdAtMs).toLocaleDateString()}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={item.status}
                    aria-label={`Status for inquiry from ${item.name}`}
                    disabled={saving}
                    onChange={(e) =>
                      handleStatusChange(item.id, e.target.value as InquiryStatus)
                    }
                    className="px-2.5 py-1.5 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold outline-none"
                  >
                    <option value="new">New</option>
                    <option value="reviewed">Reviewed</option>
                    <option value="replied">Replied</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    aria-label={`Delete inquiry from ${item.name}`}
                    className="p-2 rounded-xl text-[#E5484D] hover:bg-[#E5484D]/12 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <p className="text-xs text-[var(--ink)] leading-relaxed whitespace-pre-wrap bg-[var(--surface-elevated)] rounded-xl p-3.5 border border-[var(--border-subtle)]">
                {item.message}
              </p>
            </article>
          ))}
        </div>
      )}

      <ConfirmActionModal
        isOpen={Boolean(deleteTarget)}
        title={`Delete inquiry from ${deleteTarget?.name || 'client'}?`}
        description="This permanently deletes the inquiry record from Cloud Firestore."
        busy={saving}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
