import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  HelpCircle,
  Languages,
  Sparkles,
} from 'lucide-react';
import { LANGUAGE_LABELS, type SupportedLanguage } from '@fixmyform/shared';
import { apiRequest } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import type { WorkspaceField } from '@/types/app';
import { toast } from 'sonner';

interface GuidedAssistantProps {
  applicationId: string;
  fields: WorkspaceField[];
  initialLanguage?: SupportedLanguage;
  onAnswerSaved: (fieldId: string, answerValue: string | null) => Promise<void>;
  onActivePageChange?: (page: number) => void;
  onGoToReview: () => void;
}

export function GuidedAssistant({
  fields,
  initialLanguage = 'en',
  onAnswerSaved,
  onActivePageChange,
  onGoToReview,
}: GuidedAssistantProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [language, setLanguage] = useState<SupportedLanguage>(initialLanguage);
  const [draftValue, setDraftValue] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [extraExplanation, setExtraExplanation] = useState<{
    explanation: string;
    whatIsNeeded: string;
    neutralExample?: string | null;
  } | null>(null);
  const [loadingExtra, setLoadingExtra] = useState(false);

  const currentField = fields[currentIndex];

  useEffect(() => {
    if (!currentField) return;
    setDraftValue(currentField.answer ?? '');
    setExtraExplanation(null);
    onActivePageChange?.(currentField.page);
  }, [currentIndex, currentField?.id]);

  if (!currentField) {
    return (
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 text-center space-y-3">
        <p className="text-sm text-[#64748B]">
          No form fields were extracted from this document yet.
        </p>
      </div>
    );
  }

  const answeredCount = fields.filter(
    (f) => f.answer && f.answer.trim().length > 0
  ).length;
  const progressPct = Math.round((answeredCount / fields.length) * 100);
  const isUrdu = language === 'ur';
  const explanationText = currentField.explanation[language] || currentField.explanation.en;

  const handleSaveAndNext = async () => {
    setSaving(true);
    try {
      const normalized = draftValue.trim() === '' ? null : draftValue;
      await onAnswerSaved(currentField.id, normalized);
      if (currentIndex < fields.length - 1) {
        setCurrentIndex((i) => i + 1);
      } else {
        onGoToReview();
      }
    } catch {
      toast.error('Failed to save your answer. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleAskSimplerExplanation = async () => {
    setLoadingExtra(true);
    try {
      const res = await apiRequest<{
        explanation: {
          explanation: string;
          whatIsNeeded: string;
          neutralExample?: string | null;
        };
      }>('/fields/explain', {
        method: 'POST',
        body: JSON.stringify({
          fieldLabel: currentField.label,
          instructions: currentField.instructions,
          language,
        }),
      });
      setExtraExplanation(res.explanation);
    } catch {
      toast.error('Could not load additional explanation right now.');
    } finally {
      setLoadingExtra(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-5">
      {/* Header & Progress */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#64748B]">
            Question {currentIndex + 1} of {fields.length} • {answeredCount} answered
          </span>

          {/* Language Switcher */}
          <div className="flex items-center gap-1 rounded-lg border border-[#E2E8F0] p-0.5 bg-[#F8FAFC]">
            <Languages className="h-3.5 w-3.5 text-[#64748B] ml-2 mr-1" />
            {(['en', 'ur'] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => {
                  setLanguage(lang);
                  setExtraExplanation(null);
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  language === lang
                    ? 'bg-white text-[#2563EB] shadow-2xs border border-[#E2E8F0]'
                    : 'text-[#64748B] hover:text-[#111827]'
                }`}
              >
                {LANGUAGE_LABELS[lang].nativeName}
              </button>
            ))}
          </div>
        </div>
        <Progress value={progressPct} />
      </div>

      {/* Question Metadata */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">Page {currentField.page}</Badge>
          <Badge variant="secondary" className="capitalize">
            {currentField.section.replace(/_/g, ' ')}
          </Badge>
          {currentField.required ? (
            <Badge variant="warning">Required</Badge>
          ) : (
            <Badge variant="secondary">Optional</Badge>
          )}
          {currentField.confidence < 0.75 && (
            <Badge variant="warning">Needs visual check</Badge>
          )}
        </div>

        <h2 className="text-xl font-semibold text-[#111827]">{currentField.label}</h2>

        {currentField.instructions && (
          <p className="text-xs text-[#64748B]">
            Original form instruction: {currentField.instructions}
          </p>
        )}
      </div>

      {/* Plain-Language Explanation */}
      <div
        dir={isUrdu ? 'rtl' : 'ltr'}
        className={`rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-4 space-y-2 ${
          isUrdu ? 'text-right font-urdu' : 'text-left'
        }`}
      >
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8]">
          <HelpCircle className="h-4 w-4 shrink-0" />
          <span>{isUrdu ? 'آسان وضاحت' : 'Plain-Language Explanation'}</span>
        </div>
        <p className="text-sm text-[#1E3A8A] leading-relaxed">{explanationText}</p>
      </div>

      {/* Optional Deeper AI Explanation */}
      {extraExplanation && (
        <div
          dir={isUrdu ? 'rtl' : 'ltr'}
          className={`rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1.5 text-sm ${
            isUrdu ? 'text-right font-urdu' : 'text-left'
          }`}
        >
          <p className="font-medium text-[#111827]">{extraExplanation.explanation}</p>
          <p className="text-[#475569]">{extraExplanation.whatIsNeeded}</p>
          {extraExplanation.neutralExample && (
            <p className="text-xs text-[#64748B]">
              Example: {extraExplanation.neutralExample}
            </p>
          )}
        </div>
      )}

      <div>
        <button
          type="button"
          onClick={handleAskSimplerExplanation}
          disabled={loadingExtra}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer disabled:opacity-50"
        >
          <Sparkles className="h-3.5 w-3.5" />
          {loadingExtra
            ? 'Getting simpler explanation...'
            : 'Explain this question even more simply'}
        </button>
      </div>

      {/* Answer Input */}
      <div className="space-y-2">
        <label
          htmlFor={`field-input-${currentField.id}`}
          className="block text-sm font-medium text-[#111827]"
        >
          Your Answer
        </label>

        {currentField.type === 'textarea' ? (
          <textarea
            id={`field-input-${currentField.id}`}
            rows={4}
            value={draftValue}
            onChange={(e) => setDraftValue(e.target.value)}
            placeholder="Type your answer here..."
            className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          />
        ) : currentField.type === 'select' &&
          currentField.options &&
          currentField.options.length > 0 ? (
          <select
            id={`field-input-${currentField.id}`}
            value={draftValue}
            onChange={(e) => setDraftValue(e.target.value)}
            className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            <option value="">Select an option...</option>
            {currentField.options.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        ) : currentField.type === 'checkbox' || currentField.type === 'declaration' ? (
          <label className="flex items-center gap-3 rounded-lg border border-[#E2E8F0] p-3.5 cursor-pointer">
            <input
              id={`field-input-${currentField.id}`}
              type="checkbox"
              checked={draftValue === 'yes' || draftValue === 'true'}
              onChange={(e) => setDraftValue(e.target.checked ? 'yes' : '')}
              className="h-4 w-4 rounded border-[#CBD5E1] text-[#2563EB]"
            />
            <span className="text-sm text-[#111827]">
              {currentField.type === 'declaration'
                ? 'I confirm and agree to this declaration.'
                : 'Yes / Confirmed'}
            </span>
          </label>
        ) : (
          <Input
            id={`field-input-${currentField.id}`}
            type={
              currentField.type === 'date'
                ? 'date'
                : currentField.type === 'email'
                ? 'email'
                : currentField.type === 'number'
                ? 'number'
                : currentField.type === 'phone'
                ? 'tel'
                : 'text'
            }
            value={draftValue}
            onChange={(e) => setDraftValue(e.target.value)}
            placeholder={
              currentField.type === 'email'
                ? 'name@example.com'
                : currentField.type === 'phone'
                ? '+92 300 1234567'
                : 'Enter your answer...'
            }
          />
        )}
      </div>

      {/* Navigation Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E2E8F0]">
        <Button
          type="button"
          variant="secondary"
          onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
          disabled={currentIndex === 0 || saving}
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>

        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" onClick={onGoToReview}>
            <CheckCircle2 className="h-4 w-4" />
            Review All
          </Button>
          <Button type="button" onClick={handleSaveAndNext} disabled={saving}>
            {saving
              ? 'Saving...'
              : currentIndex === fields.length - 1
              ? 'Save & Review'
              : 'Save & Continue'}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
