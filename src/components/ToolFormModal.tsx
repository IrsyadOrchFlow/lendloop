import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import {
  TOOL_CATEGORIES,
  TOOL_CONDITIONS,
  type ToolCategory,
  type ToolCondition,
  type ToolListing,
} from '../lib/types';

interface ToolFormModalProps {
  open: boolean;
  editingTool: ToolListing | null;
  submitting: boolean;
  onSubmit: (values: {
    name: string;
    category: ToolCategory;
    condition: ToolCondition;
    description: string;
  }) => Promise<void>;
  onClose: () => void;
}

export function ToolFormModal({
  open,
  editingTool,
  submitting,
  onSubmit,
  onClose,
}: ToolFormModalProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ToolCategory>('Power tools');
  const [condition, setCondition] = useState<ToolCondition>('Like new');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (editingTool) {
      setName(editingTool.name);
      setCategory(editingTool.category);
      setCondition(editingTool.condition);
      setDescription(editingTool.description);
    } else {
      setName('');
      setCategory('Power tools');
      setCondition('Like new');
      setDescription('');
    }
  }, [open, editingTool]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (name.trim().length < 2) {
      setFormError('Please enter a tool name (at least 2 characters).');
      return;
    }
    if (description.trim().length < 6) {
      setFormError('Please add a short description (at least 6 characters).');
      return;
    }

    try {
      await onSubmit({
        name: name.trim(),
        category,
        condition,
        description: description.trim(),
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save listing.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tool-form-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="tool-form-title" className="text-lg font-semibold text-slate-900">
              {editingTool ? 'Edit tool listing' : 'List a tool'}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {editingTool
                ? 'Update details for neighbors viewing your listing.'
                : 'Share a tool with your block. Only tool name and category appear publicly.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tool listing form"
            className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {formError}
            </div>
          )}

          <div>
            <label htmlFor="tool-name-input" className="block text-sm font-medium text-slate-800">
              Tool name
            </label>
            <input
              id="tool-name-input"
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. 12-Inch Miter Saw"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#14532D] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="tool-category-select" className="block text-sm font-medium text-slate-800">
                Category
              </label>
              <select
                id="tool-category-select"
                value={category}
                onChange={(e) => setCategory(e.target.value as ToolCategory)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
              >
                {TOOL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="tool-condition-select" className="block text-sm font-medium text-slate-800">
                Condition
              </label>
              <select
                id="tool-condition-select"
                value={condition}
                onChange={(e) => setCondition(e.target.value as ToolCondition)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
              >
                {TOOL_CONDITIONS.map((cond) => (
                  <option key={cond} value={cond}>
                    {cond}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="tool-description-input" className="block text-sm font-medium text-slate-800">
              Short description
            </label>
            <textarea
              id="tool-description-input"
              required
              rows={3}
              maxLength={280}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Included accessories, pickup notes, or basic care instructions."
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#14532D] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#14532D] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#166534] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {submitting ? 'Saving...' : editingTool ? 'Save changes' : 'Create listing'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
