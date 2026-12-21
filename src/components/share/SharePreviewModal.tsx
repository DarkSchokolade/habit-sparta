import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  MessageCircle,
  QrCode,
  Share2,
  Smartphone,
  Square,
  X,
} from 'lucide-react';
import {
  buildHabitSharePayload,
  buildInviteLandingUrl,
  buildOverallSharePayload,
  buildShareTextMessage,
  buildShareUrl,
  formatDisplayAppUrl,
} from '../../domain/share';
import { useHabits } from '../../state/HabitContext';
import type { Habit } from '../../types/habit';
import type {
  ShareAspectRatio,
  ShareCardRenderOptions,
  ShareSnapshotPayload,
  ShareWeeks,
} from '../../types/share';
import { getHabitColor } from '../../utils/colors';
import {
  buildWhatsAppChatHref,
  copyTextToClipboard,
  sharePngViaWebShare,
  supportsNativeFileShare,
  triggerPngDownload,
} from './shareActions';
import { exportShareCardPngBlob, renderShareCardToCanvas } from './shareCardRenderer';

function buildShareFilename(payload: ShareSnapshotPayload, aspectRatio: ShareAspectRatio): string {
  if (payload.scope === 'habit' && payload.habit) {
    const slug = payload.habit.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 28);
    return `habit-sparta-${slug || 'habit'}-${aspectRatio}-${payload.endDateKey}.png`;
  }
  return `habit-sparta-progress-${aspectRatio}-${payload.endDateKey}.png`;
}

export function SharePreviewModal() {
  const { shareModal, closeShareModal, habits, logs, todayKey } = useHabits();

  if (!shareModal) return null;

  const targetHabit =
    shareModal.scope === 'habit'
      ? habits.find((h) => h.id === shareModal.habitId) ?? null
      : null;

  if (shareModal.scope === 'habit' && !targetHabit) return null;

  const modalKey =
    shareModal.scope === 'habit' ? `habit:${shareModal.habitId}` : 'overall';

  return (
    <SharePreviewDialog
      key={modalKey}
      scope={shareModal.scope}
      targetHabit={targetHabit}
      habits={habits}
      logs={logs}
      todayKey={todayKey}
      onClose={closeShareModal}
    />
  );
}

interface SharePreviewDialogProps {
  scope: 'overall' | 'habit';
  targetHabit: Habit | null;
  habits: Habit[];
  logs: ReturnType<typeof useHabits>['logs'];
  todayKey: string;
  onClose: () => void;
}

function SharePreviewDialog({
  scope,
  targetHabit,
  habits,
  logs,
  todayKey,
  onClose,
}: SharePreviewDialogProps) {
  const [aspectRatio, setAspectRatio] = useState<ShareAspectRatio>('status');
  const [weeks, setWeeks] = useState<ShareWeeks>(24);
  const [displayName, setDisplayName] = useState('');
  const [includeHighlights, setIncludeHighlights] = useState(true);
  const [showQrCode, setShowQrCode] = useState(true);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const canNativeShare = useMemo(() => supportsNativeFileShare(), []);
  const canvasSupported = useMemo(() => {
    if (typeof document === 'undefined') return false;
    try {
      return Boolean(document.createElement('canvas').getContext('2d'));
    } catch {
      return false;
    }
  }, []);

  const currentHref = typeof window !== 'undefined' ? window.location.href : undefined;
  const inviteUrl = useMemo(() => buildInviteLandingUrl(currentHref), [currentHref]);
  const displayUrl = useMemo(() => formatDisplayAppUrl(currentHref), [currentHref]);

  const payload = useMemo<ShareSnapshotPayload>(() => {
    if (scope === 'habit' && targetHabit) {
      return buildHabitSharePayload(targetHabit, logs, todayKey, {
        weeks,
        displayName,
      });
    }
    return buildOverallSharePayload(habits, logs, todayKey, {
      weeks,
      displayName,
      includeHighlights,
    });
  }, [scope, targetHabit, habits, logs, todayKey, weeks, displayName, includeHighlights]);

  const renderOptions = useMemo<ShareCardRenderOptions>(
    () => ({
      aspectRatio,
      showQrCode,
      inviteUrl,
      displayUrl,
    }),
    [aspectRatio, showQrCode, inviteUrl, displayUrl],
  );

  const shareUrl = useMemo(
    () => buildShareUrl(payload, currentHref),
    [payload, currentHref],
  );
  const copiedLink = copiedUrl === shareUrl;
  const shareCaption = useMemo(
    () => buildShareTextMessage(payload, shareUrl),
    [payload, shareUrl],
  );
  const whatsAppChatHref = useMemo(
    () => buildWhatsAppChatHref(shareCaption),
    [shareCaption],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canvasSupported) return;
    renderShareCardToCanvas(canvas, payload, renderOptions);
  }, [canvasSupported, payload, renderOptions]);

  useEffect(() => {
    if (!copiedUrl) return;
    const timer = window.setTimeout(() => setCopiedUrl(null), 2200);
    return () => window.clearTimeout(timer);
  }, [copiedUrl]);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 3500);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const accent = getHabitColor(targetHabit?.color ?? 'crimson');

  const handleDownloadPng = async () => {
    setIsExporting(true);
    try {
      const blob = await exportShareCardPngBlob(payload, renderOptions, canvasRef.current);
      if (!blob) {
        setFeedback('Unable to export PNG in this browser.');
        return;
      }
      triggerPngDownload(blob, buildShareFilename(payload, aspectRatio));
      setFeedback('PNG downloaded — ready to post on WhatsApp Status.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleNativeShare = async () => {
    setIsExporting(true);
    try {
      const blob = await exportShareCardPngBlob(payload, renderOptions, canvasRef.current);
      if (!blob) {
        setFeedback('Unable to prepare image for sharing.');
        return;
      }
      const filename = buildShareFilename(payload, aspectRatio);
      const title =
        payload.scope === 'habit' && payload.habit
          ? `${payload.habit.name} · Habit Sparta`
          : 'My Habit Sparta Progress';
      const outcome = await sharePngViaWebShare({
        blob,
        filename,
        title,
        text: shareCaption,
      });
      if (outcome === 'shared') {
        setFeedback('Shared card successfully!');
      } else if (outcome === 'unsupported' || outcome === 'failed') {
        triggerPngDownload(blob, filename);
        setFeedback('Saved PNG — pick it in WhatsApp → My Status to post.');
      }
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopyLink = async () => {
    const ok = await copyTextToClipboard(shareUrl);
    if (ok) {
      setCopiedUrl(shareUrl);
      setFeedback('Interactive snapshot link copied!');
    } else {
      setFeedback('Could not access clipboard.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-preview-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[94dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-white/10 bg-[#121216] p-4 sm:p-5 shadow-2xl space-y-3.5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="share-preview-title" className="text-base font-semibold text-white">
              {scope === 'habit' && targetHabit
                ? `Share ${targetHabit.name}`
                : 'Share Progress Card'}
            </h2>
            <p className="text-xs text-zinc-400">
              Export your heatmap card for WhatsApp Status or send an interactive link
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share preview"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/8 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Live Card Preview */}
        <div className="rounded-2xl border border-white/8 bg-[#09090B] p-2.5 sm:p-3">
          <canvas
            ref={canvasRef}
            aria-label="Share card preview"
            className={
              canvasSupported
                ? aspectRatio === 'status'
                  ? 'mx-auto h-[320px] sm:h-[400px] max-h-[48dvh] w-auto max-w-full rounded-2xl border border-white/10 shadow-xl'
                  : 'mx-auto h-[260px] sm:h-[320px] max-h-[42dvh] w-auto max-w-full rounded-2xl border border-white/10 shadow-xl'
                : 'hidden'
            }
          />
          {!canvasSupported && (
            <div className="rounded-xl border border-white/10 bg-[#121216] p-4 text-center space-y-1.5">
              <p className="text-sm font-semibold text-white">
                {payload.scope === 'habit' && payload.habit
                  ? payload.habit.name
                  : payload.displayName
                    ? `${payload.displayName}'s Consistency`
                    : 'Consistency Snapshot'}
              </p>
              <p className="text-xs text-zinc-400">
                {aspectRatio === 'status' ? '9:16 Status' : '1:1 Square'} · {payload.weeks} weeks ·{' '}
                {payload.stats.primaryStreak}d streak · {payload.stats.adherence30d}% 30d
                {payload.scope === 'overall' && payload.highlights && payload.highlights.length > 0
                  ? ` · ${payload.highlights.length} ${payload.highlights.length === 1 ? 'habit' : 'habits'}${payload.moreHabitsCount ? ` (+${payload.moreHabitsCount} more)` : ''}`
                  : ''}
              </p>
            </div>
          )}
        </div>

        {/* Format & Range Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <span className="mb-1 block text-[11px] font-medium text-zinc-400">Format</span>
            <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Card aspect ratio">
              <button
                type="button"
                aria-pressed={aspectRatio === 'status'}
                onClick={() => setAspectRatio('status')}
                className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                  aspectRatio === 'status'
                    ? 'border-white/25 bg-white text-zinc-950'
                    : 'border-white/8 bg-[#18181E] text-zinc-300 hover:bg-white/[0.06]'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                Status 9:16
              </button>
              <button
                type="button"
                aria-pressed={aspectRatio === 'square'}
                onClick={() => setAspectRatio('square')}
                className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                  aspectRatio === 'square'
                    ? 'border-white/25 bg-white text-zinc-950'
                    : 'border-white/8 bg-[#18181E] text-zinc-300 hover:bg-white/[0.06]'
                }`}
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                Square 1:1
              </button>
            </div>
          </div>

          <div>
            <span className="mb-1 block text-[11px] font-medium text-zinc-400">
              Heatmap Window
            </span>
            <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Heatmap timeframe">
              <button
                type="button"
                aria-pressed={weeks === 12}
                onClick={() => setWeeks(12)}
                className={`h-9 rounded-xl border text-xs font-semibold transition-colors ${
                  weeks === 12
                    ? 'border-white/25 bg-white text-zinc-950'
                    : 'border-white/8 bg-[#18181E] text-zinc-300 hover:bg-white/[0.06]'
                }`}
              >
                12 Weeks
              </button>
              <button
                type="button"
                aria-pressed={weeks === 24}
                onClick={() => setWeeks(24)}
                className={`h-9 rounded-xl border text-xs font-semibold transition-colors ${
                  weeks === 24
                    ? 'border-white/25 bg-white text-zinc-950'
                    : 'border-white/8 bg-[#18181E] text-zinc-300 hover:bg-white/[0.06]'
                }`}
              >
                24 Weeks
              </button>
            </div>
          </div>
        </div>

        {/* Display Name & Privacy / QR Toggles */}
        <div className="space-y-2.5">
          <div>
            <label
              htmlFor="share-display-name"
              className="mb-1 block text-[11px] font-medium text-zinc-400"
            >
              Your Name (optional)
            </label>
            <input
              id="share-display-name"
              type="text"
              maxLength={24}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Leave blank to share anonymously"
              className="h-10 w-full rounded-xl border border-white/10 bg-[#18181E] px-3 text-xs text-white placeholder:text-zinc-500 focus:border-white/30 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              role="switch"
              aria-checked={showQrCode}
              onClick={() => setShowQrCode((v) => !v)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors ${
                showQrCode
                  ? 'border-white/20 bg-white/[0.09] text-white'
                  : 'border-white/8 bg-[#18181E] text-zinc-400'
              }`}
            >
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
              QR Code {showQrCode ? 'On' : 'Off'}
            </button>

            {scope === 'overall' && (
              <button
                type="button"
                role="switch"
                aria-checked={includeHighlights}
                onClick={() => setIncludeHighlights((v) => !v)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors ${
                  includeHighlights
                    ? 'border-white/20 bg-white/[0.09] text-white'
                    : 'border-white/8 bg-[#18181E] text-zinc-400'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: includeHighlights ? accent.hex : '#71717A' }}
                  aria-hidden="true"
                />
                Show Habits {includeHighlights ? 'On' : 'Off'}
              </button>
            )}
          </div>
        </div>

        {/* Action Bar */}
        <div className="space-y-2 border-t border-white/8 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            {canNativeShare ? (
              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleNativeShare()}
                className="inline-flex h-11 flex-1 min-w-[140px] items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-60 transition-colors"
              >
                <Share2 className="h-4 w-4" aria-hidden="true" />
                Share Card
              </button>
            ) : (
              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleDownloadPng()}
                className="inline-flex h-11 flex-1 min-w-[140px] items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-60 transition-colors"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download PNG
              </button>
            )}

            {canNativeShare && (
              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleDownloadPng()}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.05] px-3.5 text-xs font-semibold text-zinc-200 hover:bg-white/[0.1] disabled:opacity-60 transition-colors"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                PNG
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.05] px-3.5 text-xs font-semibold text-zinc-200 hover:bg-white/[0.1] transition-colors"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy Link
                </>
              )}
            </button>

            <a
              href={whatsAppChatHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-3.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 transition-colors"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              WhatsApp Chat
            </a>
          </div>

          {feedback ? (
            <p role="status" className="text-xs font-medium text-emerald-300">
              {feedback}
            </p>
          ) : (
            <p className="text-[11px] text-zinc-500">
              {canNativeShare
                ? 'Tip: Tap Share Card → WhatsApp → My Status to post your heatmap.'
                : 'Tip: Download the 9:16 PNG to post on WhatsApp Status, or share the snapshot link in WhatsApp Chat.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
