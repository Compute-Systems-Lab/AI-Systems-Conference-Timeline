import { useState, type ChangeEvent, type DragEvent } from 'react';
import { FileUp, RotateCcw, Upload, X } from 'lucide-react';
import { parseConferenceMarkdown } from '../utils/markdownParser';

interface UploadMarkdownModalProps {
  isOpen: boolean;
  currentMarkdown: string;
  onClose: () => void;
  onApplyMarkdown: (markdown: string) => void;
  onResetDefault: () => void;
}

export function UploadMarkdownModal({
  isOpen,
  currentMarkdown,
  onClose,
  onApplyMarkdown,
  onResetDefault,
}: UploadMarkdownModalProps) {
  const [draft, setDraft] = useState(currentMarkdown);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const preview = parseConferenceMarkdown(draft);

  const handleFile = async (file: File) => {
    if (!file.name.endsWith('.md') && !file.type.includes('markdown') && !file.type.includes('text')) {
      setError('Please select a valid .md Markdown file.');
      return;
    }
    const text = await file.text();
    setDraft(text);
    setError(null);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const handleApply = () => {
    if (preview.conferences.length === 0) {
      setError('No conference tables could be parsed from this Markdown.');
      return;
    }
    onApplyMarkdown(draft);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-md-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="upload-md-title"
              className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white"
            >
              <FileUp className="h-5 w-5 text-indigo-500" />
              Upload or Edit Conference Markdown
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Update conference tables in-browser without modifying source code (stored in localStorage). To update permanently for everyone, edit <code className="font-mono">ConferenceTimeline.md</code> and push to <code className="font-mono">main</code>.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upload modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Drag & Drop Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`mt-4 flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-5 text-center transition ${
            isDragging
              ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
              : 'border-slate-300 bg-slate-50/60 dark:border-slate-700 dark:bg-slate-950/50'
          }`}
        >
          <Upload className="h-6 w-6 text-indigo-500" />
          <p className="mt-2 text-xs font-medium text-slate-700 dark:text-slate-200">
            Drag & drop a <code className="font-mono">.md</code> file here, or
          </p>
          <label className="mt-2 cursor-pointer rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700">
            Browse Markdown File
            <input
              type="file"
              accept=".md,text/markdown,text/plain"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
        </div>

        {/* Live Parser Preview Stats */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60">
          <span>
            Parsed{' '}
            <strong className="text-indigo-600 dark:text-indigo-400">
              {preview.conferences.length}
            </strong>{' '}
            unique conferences ({preview.sourceInfo.totalRowsParsed} table rows,{' '}
            {preview.sourceInfo.mergedDuplicates} merged)
          </span>
          <span className="text-slate-400">
            {preview.warnings.length} warning note(s)
          </span>
        </div>

        {error && (
          <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
            {error}
          </p>
        )}

        {/* Raw Markdown Editor */}
        <textarea
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setError(null);
          }}
          rows={10}
          aria-label="Markdown source editor"
          className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
        />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onResetDefault();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restore Default Source
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              Apply Markdown ({preview.conferences.length})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
