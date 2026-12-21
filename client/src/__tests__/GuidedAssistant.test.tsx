import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { GuidedAssistant } from '@/components/assistant/GuidedAssistant';
import type { WorkspaceField } from '@/types/app';

const sampleFields: WorkspaceField[] = [
  {
    id: 'field-1',
    label: 'Applicant Full Name',
    type: 'text',
    required: true,
    section: 'personal_information',
    page: 1,
    instructions: 'Enter legal name',
    explanation: {
      en: 'Write your full name as shown on your ID card.',
      ur: 'اپنا پورا نام لکھیں جیسا کہ شناختی کارڈ پر درج ہے۔',
    },
    confidence: 0.98,
    answer: null,
    status: 'unanswered',
  },
];

describe('GuidedAssistant', () => {
  it('renders original label and switches between English and Urdu explanations', () => {
    render(
      <GuidedAssistant
        applicationId="app-1"
        fields={sampleFields}
        onAnswerSaved={vi.fn().mockResolvedValue(undefined)}
        onGoToReview={vi.fn()}
      />
    );

    expect(screen.getByText('Applicant Full Name')).toBeInTheDocument();
    expect(
      screen.getByText('Write your full name as shown on your ID card.')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByText('اردو'));
    expect(
      screen.getByText('اپنا پورا نام لکھیں جیسا کہ شناختی کارڈ پر درج ہے۔')
    ).toBeInTheDocument();
  });
});
