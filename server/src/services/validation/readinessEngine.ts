import {
  COMPLETENESS_DISCLAIMER,
  READINESS_WEIGHTS,
  type ExtractedField,
  type ExtractedRequirement,
  type ReadinessReport,
  type ValidationIssue,
} from '@fixmyform/shared';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[+]?[\d\s\-().]{7,20}$/;

function isNonEmpty(val: string | null | undefined): boolean {
  return typeof val === 'string' && val.trim().length > 0;
}

function isValidDateString(val: string): boolean {
  const trimmed = val.trim();
  const parsed = Date.parse(trimmed);
  return !Number.isNaN(parsed);
}

export function evaluateApplicationReadiness(params: {
  fields: ExtractedField[];
  requirements: ExtractedRequirement[];
}): ReadinessReport {
  const { fields, requirements } = params;

  const warnings: ValidationIssue[] = [];
  const needsReviewItems: ValidationIssue[] = [];
  const completedItems: string[] = [];
  const missingItems: string[] = [];

  const declarationFields = fields.filter((f) => f.type === 'declaration');
  const nonDeclarationRequired = fields.filter(
    (f) => f.required && f.type !== 'declaration'
  );

  // 1. Required fields (40%)
  let completedRequiredCount = 0;
  for (const field of nonDeclarationRequired) {
    if (isNonEmpty(field.answer)) {
      completedRequiredCount++;
    } else {
      missingItems.push(`${field.label} (Page ${field.page})`);
      warnings.push({
        id: `missing_${field.id}`,
        category: 'missing_information',
        severity: 'error',
        fieldId: field.id,
        fieldLabel: field.label,
        message: `"${field.label}" is required but has not been answered yet.`,
        suggestion: `Go to Page ${field.page} in the Guided Assistant to complete this field.`,
      });
    }
  }

  // Track section completion summary
  const sectionGroups = new Map<string, ExtractedField[]>();
  for (const f of fields) {
    const list = sectionGroups.get(f.section) ?? [];
    list.push(f);
    sectionGroups.set(f.section, list);
  }
  for (const [sectionName, sectionFields] of sectionGroups.entries()) {
    const reqInSection = sectionFields.filter((f) => f.required);
    if (
      reqInSection.length > 0 &&
      reqInSection.every((f) => isNonEmpty(f.answer))
    ) {
      completedItems.push(`Section: ${sectionName.replace(/_/g, ' ')}`);
    }
  }

  // 2. Format & Consistency checks (25%)
  const answeredFields = fields.filter((f) => isNonEmpty(f.answer));
  let formatPassedCount = 0;

  for (const field of answeredFields) {
    const val = field.answer!.trim();
    let hasFormatError = false;

    if (field.type === 'email' && !EMAIL_REGEX.test(val)) {
      hasFormatError = true;
      warnings.push({
        id: `invalid_email_${field.id}`,
        category: 'invalid_information',
        severity: 'error',
        fieldId: field.id,
        fieldLabel: field.label,
        message: `"${field.label}" does not look like a valid email address.`,
        suggestion: 'Use a standard email format like name@example.com.',
      });
    } else if (field.type === 'phone' && !PHONE_REGEX.test(val)) {
      hasFormatError = true;
      warnings.push({
        id: `invalid_phone_${field.id}`,
        category: 'invalid_information',
        severity: 'error',
        fieldId: field.id,
        fieldLabel: field.label,
        message: `"${field.label}" has an invalid phone number format.`,
        suggestion: 'Enter digits with optional country code (e.g., +92 300 1234567).',
      });
    } else if (field.type === 'date' && !isValidDateString(val)) {
      hasFormatError = true;
      warnings.push({
        id: `invalid_date_${field.id}`,
        category: 'invalid_information',
        severity: 'error',
        fieldId: field.id,
        fieldLabel: field.label,
        message: `"${field.label}" is not a recognized date.`,
        suggestion: 'Use YYYY-MM-DD format.',
      });
    } else if (field.type === 'number' && Number.isNaN(Number(val.replace(/,/g, '')))) {
      hasFormatError = true;
      warnings.push({
        id: `invalid_number_${field.id}`,
        category: 'invalid_information',
        severity: 'error',
        fieldId: field.id,
        fieldLabel: field.label,
        message: `"${field.label}" should be a numeric value.`,
      });
    }

    if (!hasFormatError) {
      formatPassedCount++;
    }

    // Flag low-confidence AI extractions or manual review status
    if (field.confidence < 0.75 || field.status === 'needs_review') {
      needsReviewItems.push({
        id: `review_${field.id}`,
        category: 'needs_human_verification',
        severity: 'info',
        fieldId: field.id,
        fieldLabel: field.label,
        message: `"${field.label}" has lower extraction confidence (${Math.round(
          field.confidence * 100
        )}%) or is marked for review.`,
        suggestion: 'Compare this field against the original PDF page to confirm accuracy.',
      });
    }
  }

  // Deterministic cross-field consistency check: Date of Birth vs Graduation/Enrollment Date
  const dobField = answeredFields.find(
    (f) =>
      f.type === 'date' &&
      (f.label.toLowerCase().includes('birth') || f.id.includes('dob'))
  );
  if (dobField && isValidDateString(dobField.answer!)) {
    const dobYear = new Date(dobField.answer!).getFullYear();
    const currentYear = new Date().getFullYear();
    if (dobYear > currentYear - 10 || dobYear < 1920) {
      warnings.push({
        id: `inconsistent_dob_${dobField.id}`,
        category: 'potential_inconsistency',
        severity: 'warning',
        fieldId: dobField.id,
        fieldLabel: dobField.label,
        message: `Date of birth year (${dobYear}) looks unusual for an applicant.`,
        suggestion: 'Double-check your date of birth.',
      });
    }

    const gradField = answeredFields.find(
      (f) =>
        f.label.toLowerCase().includes('graduation') ||
        f.label.toLowerCase().includes('passing year')
    );
    if (gradField) {
      const gradYearMatch = gradField.answer!.match(/\b(19|20)\d{2}\b/);
      if (gradYearMatch) {
        const gradYear = Number(gradYearMatch[0]);
        if (gradYear <= dobYear + 10) {
          warnings.push({
            id: `inconsistent_grad_${gradField.id}`,
            category: 'potential_inconsistency',
            severity: 'warning',
            fieldId: gradField.id,
            fieldLabel: gradField.label,
            message: `Graduation year (${gradYear}) is too close to or before your birth year (${dobYear}).`,
            suggestion: 'Verify both your Date of Birth and Graduation Year.',
          });
        }
      }
    }
  }

  // 3. Required supporting documents (25%)
  const mandatoryReqs = requirements.filter((r) => r.required);
  let providedReqCount = 0;
  for (const req of mandatoryReqs) {
    if (req.status === 'provided' || req.status === 'verified') {
      providedReqCount++;
      completedItems.push(`Document: ${req.name}`);
    } else if (req.status !== 'not_applicable') {
      missingItems.push(`Supporting document: ${req.name} (Page ${req.page})`);
      warnings.push({
        id: `missing_req_${req.id}`,
        category: 'missing_information',
        severity: 'warning',
        requirementId: req.id,
        message: `Required document "${req.name}" is not marked as ready.`,
        suggestion: `Evidence on page ${req.page}: "${req.evidence}"`,
      });
    }
  }

  // 4. Declarations & confirmations (10%)
  let confirmedDeclCount = 0;
  for (const decl of declarationFields) {
    const val = (decl.answer ?? '').trim().toLowerCase();
    if (val === 'true' || val === 'yes' || val === 'confirmed' || val.length > 0) {
      confirmedDeclCount++;
    } else {
      missingItems.push(`Declaration: ${decl.label} (Page ${decl.page})`);
      warnings.push({
        id: `missing_decl_${decl.id}`,
        category: 'missing_information',
        severity: 'error',
        fieldId: decl.id,
        fieldLabel: decl.label,
        message: `Declaration "${decl.label}" requires your confirmation.`,
      });
    }
  }

  // Calculate deterministic weighted scores
  const reqFieldScore =
    nonDeclarationRequired.length === 0
      ? READINESS_WEIGHTS.requiredFields
      : Math.round(
          (completedRequiredCount / nonDeclarationRequired.length) *
            READINESS_WEIGHTS.requiredFields
        );

  const formatTotal = answeredFields.length;
  const formatScore =
    formatTotal === 0
      ? fields.length === 0
        ? READINESS_WEIGHTS.formatAndConsistency
        : 0
      : Math.round(
          (formatPassedCount / formatTotal) * READINESS_WEIGHTS.formatAndConsistency
        );

  const activeMandatoryReqs = mandatoryReqs.filter((r) => r.status !== 'not_applicable');
  const docScore =
    activeMandatoryReqs.length === 0
      ? READINESS_WEIGHTS.requiredDocuments
      : Math.round(
          (providedReqCount / activeMandatoryReqs.length) *
            READINESS_WEIGHTS.requiredDocuments
        );

  const declScore =
    declarationFields.length === 0
      ? READINESS_WEIGHTS.declarations
      : Math.round(
          (confirmedDeclCount / declarationFields.length) *
            READINESS_WEIGHTS.declarations
        );

  const completenessPercentage = Math.min(
    100,
    Math.max(0, reqFieldScore + formatScore + docScore + declScore)
  );

  return {
    completenessPercentage,
    breakdown: {
      requiredFields: {
        completed: completedRequiredCount,
        total: nonDeclarationRequired.length,
        score: reqFieldScore,
        maxScore: READINESS_WEIGHTS.requiredFields,
      },
      formatAndConsistency: {
        passed: formatPassedCount,
        total: formatTotal,
        score: formatScore,
        maxScore: READINESS_WEIGHTS.formatAndConsistency,
      },
      requiredDocuments: {
        provided: providedReqCount,
        total: activeMandatoryReqs.length,
        score: docScore,
        maxScore: READINESS_WEIGHTS.requiredDocuments,
      },
      declarations: {
        confirmed: confirmedDeclCount,
        total: declarationFields.length,
        score: declScore,
        maxScore: READINESS_WEIGHTS.declarations,
      },
    },
    completedItems,
    missingItems,
    warnings,
    needsReviewItems,
    disclaimer: COMPLETENESS_DISCLAIMER,
  };
}
