import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiRequest, ApiError } from '@/services/api';
import type { ApplicationRecord } from '@/types/app';

interface CreateApplicationDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated: (app: ApplicationRecord) => void;
}

export function CreateApplicationDialog({
  open,
  onClose,
  onCreated,
}: CreateApplicationDialogProps) {
  const [title, setTitle] = useState('');
  const [documentType, setDocumentType] = useState('scholarship_application');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2) {
      setError('Please enter a title (at least 2 characters).');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await apiRequest<{ application: ApplicationRecord }>('/applications', {
        method: 'POST',
        body: JSON.stringify({ title: title.trim(), documentType }),
      });
      setTitle('');
      onCreated(res.application);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create application.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-app-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-lg space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="create-app-title" className="text-lg font-semibold text-[#111827]">
            New Application
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-[#64748B] hover:bg-[#F1F5F9]"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="app-title" className="block text-sm font-medium text-[#111827]">
              Application Name
            </label>
            <Input
              id="app-title"
              placeholder="e.g., HEC Undergraduate Scholarship 2026"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="app-type" className="block text-sm font-medium text-[#111827]">
              Form Category
            </label>
            <select
              id="app-type"
              value={documentType}
              onChange={(e) => setDocumentType(e.target.value)}
              className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#111827]"
            >
              <option value="scholarship_application">Scholarship Application</option>
              <option value="university_admission">University Admission</option>
              <option value="financial_aid">Financial Assistance</option>
              <option value="job_application">Job Application</option>
              <option value="other_official_form">Other Official Form</option>
            </select>
          </div>

          {error && <p className="text-sm text-[#DC2626]">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Creating...' : 'Create Application'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
