import {
  SENSITIVE_PROFILE_KEYS,
  type DetectedFormField,
  type ReviewCategoryGroup,
  type VaultDocumentCategory,
} from '@fixmyform/shared';
import { matchFieldsWithGemini } from '../gemini/semanticFieldMatcher.js';
import { decryptSensitiveValue, maskSensitiveValue } from '../../utils/encryption.js';

export interface UserVaultContext {
  profile: Record<string, unknown> | null;
  education: Array<Record<string, unknown>>;
  employment: Array<Record<string, unknown>>;
  documents: Array<{
    id: string;
    category: VaultDocumentCategory;
    title: string;
    original_filename: string;
    mime_type: string;
    file_size: number;
  }>;
}

export interface ReviewFieldItem {
  fieldId: string;
  fieldLabel: string;
  fieldType: string;
  required: boolean;
  hasExistingValue: boolean;
  framePath: string;
  profileKey: string | null;
  documentId: string | null;
  documentCategory: string | null;
  proposedValueMasked: string | null;
  proposedValuePresent: boolean;
  source: string;
  confidence: 'high' | 'medium' | 'low';
  sensitive: boolean;
  needsConfirmation: boolean;
  blockedBySafety: boolean;
  categoryGroup: ReviewCategoryGroup;
  included: boolean;
  reason: string;
  options: Array<{ value: string; label: string }>;
  maxLength?: number | null;
  accept?: string | null;
}

const BLOCKED_LABEL_PATTERNS = [
  /password/i,
  /passcode/i,
  /pin\b/i,
  /otp/i,
  /captcha/i,
  /verification code/i,
  /credit card/i,
  /card number/i,
  /\bcvv\b/i,
  /\bcvc\b/i,
  /expiry/i,
  /routing number/i,
  /bank account/i,
  /i agree/i,
  /terms and conditions/i,
  /privacy policy/i,
  /declaration/i,
  /consent/i,
  /certify that/i,
];

export function isSafetyBlockedField(field: DetectedFormField): {
  blocked: boolean;
  reason?: string;
} {
  if (field.inputType === 'password') {
    return { blocked: true, reason: 'Password fields are never autofilled for security.' };
  }
  const combined = `${field.label} ${field.name} ${field.idAttr} ${field.placeholder}`.trim();
  for (const pattern of BLOCKED_LABEL_PATTERNS) {
    if (pattern.test(combined)) {
      return {
        blocked: true,
        reason: 'Security, payment, or legal consent fields must be completed manually.',
      };
    }
  }
  return { blocked: false };
}

const DETERMINISTIC_RULES: Array<{
  pattern: RegExp;
  profileKey: string;
  confidence: 'high' | 'medium';
}> = [
  { pattern: /\bfirst\s*name\b|\bgiven\s*name\b/i, profileKey: 'firstName', confidence: 'high' },
  { pattern: /\bmiddle\s*name\b/i, profileKey: 'middleName', confidence: 'high' },
  { pattern: /\blast\s*name\b|\bfamily\s*name\b|\bsurname\b/i, profileKey: 'lastName', confidence: 'high' },
  { pattern: /\bfull\s*(legal\s*)?name\b|\bapplicant\s*name\b/i, profileKey: 'fullName', confidence: 'high' },
  { pattern: /\bdate\s*of\s*birth\b|\bdob\b|\bbirth\s*date\b/i, profileKey: 'dateOfBirth', confidence: 'high' },
  { pattern: /\bgender\b|\bsex\b/i, profileKey: 'gender', confidence: 'high' },
  { pattern: /\bnationality\b|\bcitizenship\b/i, profileKey: 'nationality', confidence: 'high' },
  { pattern: /\bcnic\b|\bnational\s*id\b|\bidentity\s*card\b/i, profileKey: 'cnic', confidence: 'high' },
  { pattern: /\bpassport\b/i, profileKey: 'passportNumber', confidence: 'high' },
  { pattern: /\bmarital\s*status\b/i, profileKey: 'maritalStatus', confidence: 'high' },
  { pattern: /\be-?mail\b/i, profileKey: 'email', confidence: 'high' },
  { pattern: /\balternate\s*(phone|mobile)\b|\bsecondary\s*phone\b/i, profileKey: 'alternatePhone', confidence: 'high' },
  { pattern: /\bphone\b|\bmobile\b|\bcontact\s*number\b|\btel\b/i, profileKey: 'phone', confidence: 'high' },
  { pattern: /\bcountry\b/i, profileKey: 'country', confidence: 'high' },
  { pattern: /\bcity\b|\btown\b/i, profileKey: 'city', confidence: 'high' },
  { pattern: /\bpostal\s*code\b|\bzip\s*code\b/i, profileKey: 'postalCode', confidence: 'high' },
  { pattern: /\b(postal|mailing|street|home)\s*address\b|\baddress\b/i, profileKey: 'postalAddress', confidence: 'medium' },
  { pattern: /\buniversity\b|\bcollege\b|\binstitution\b|\bschool\b/i, profileKey: 'education.institution', confidence: 'medium' },
  { pattern: /\bdegree\b|\bprogram\b/i, profileKey: 'education.degreeProgram', confidence: 'medium' },
  { pattern: /\bfield\s*of\s*study\b|\bmajor\b|\bdiscipline\b/i, profileKey: 'education.fieldOfStudy', confidence: 'medium' },
  { pattern: /\bcgpa\b|\bgpa\b|\bgrade\b|\bpercentage\b/i, profileKey: 'education.gradeValue', confidence: 'medium' },
  { pattern: /\bjob\s*title\b|\bdesignation\b|\bposition\b/i, profileKey: 'experience.jobTitle', confidence: 'medium' },
  { pattern: /\bemployer\b|\bcompany\b|\borganization\b/i, profileKey: 'experience.organization', confidence: 'medium' },
  { pattern: /\bemergency\s*contact\s*name\b/i, profileKey: 'emergencyContact.name', confidence: 'high' },
  { pattern: /\bemergency\s*contact\s*(phone|number)\b/i, profileKey: 'emergencyContact.phone', confidence: 'high' },
];

const DOCUMENT_RULES: Array<{ pattern: RegExp; category: VaultDocumentCategory }> = [
  { pattern: /\b(photo|photograph|picture|avatar|headshot)\b/i, category: 'profile_photo' },
  { pattern: /\b(cnic|national\s*id|passport|id\s*card)\b/i, category: 'cnic_passport' },
  { pattern: /\b(cv|resume|curriculum\s*vitae)\b/i, category: 'cv' },
  { pattern: /\b(transcript|marksheet|dmc|grade\s*sheet)\b/i, category: 'transcript' },
  { pattern: /\b(certificate|diploma|degree\s*copy)\b/i, category: 'certificate' },
  { pattern: /\b(experience\s*letter|employment\s*letter)\b/i, category: 'experience_letter' },
  { pattern: /\b(recommendation|reference\s*letter)\b/i, category: 'recommendation_letter' },
];

export function lookupVaultValue(
  profileKey: string | null,
  vault: UserVaultContext
): { value: string | null; source: string } {
  if (!profileKey) return { value: null, source: 'Unmatched' };

  const p = vault.profile ?? {};
  const latestEdu = vault.education[0] ?? {};
  const latestExp = vault.employment[0] ?? {};
  const emergency = (p.emergency_contact as Record<string, unknown> | null) ?? {};
  const firstRef =
    (Array.isArray(p.references_list)
      ? (p.references_list[0] as Record<string, unknown> | undefined)
      : undefined) ?? {};

  const map: Record<string, { val: unknown; source: string }> = {
    firstName: { val: p.first_name, source: 'Personal Profile' },
    middleName: { val: p.middle_name, source: 'Personal Profile' },
    lastName: { val: p.last_name, source: 'Personal Profile' },
    fullName: {
      val:
        p.full_name ||
        [p.first_name, p.middle_name, p.last_name].filter(Boolean).join(' ') ||
        null,
      source: 'Personal Profile',
    },
    dateOfBirth: {
      val: decryptSensitiveValue(p.dob_encrypted as string | null),
      source: 'Personal Profile (Sensitive)',
    },
    gender: { val: p.gender, source: 'Personal Profile' },
    nationality: { val: p.nationality, source: 'Personal Profile' },
    cnic: {
      val: decryptSensitiveValue(p.cnic_encrypted as string | null),
      source: 'Personal Profile (Sensitive)',
    },
    passportNumber: {
      val: decryptSensitiveValue(p.passport_encrypted as string | null),
      source: 'Personal Profile (Sensitive)',
    },
    maritalStatus: { val: p.marital_status, source: 'Personal Profile' },
    email: { val: p.email, source: 'Contact Info' },
    phone: { val: p.phone, source: 'Contact Info' },
    alternatePhone: { val: p.alternate_phone, source: 'Contact Info' },
    country: { val: p.country, source: 'Contact Info' },
    city: { val: p.city, source: 'Contact Info' },
    postalAddress: { val: p.postal_address, source: 'Contact Info' },
    postalCode: { val: p.postal_code, source: 'Contact Info' },
    'education.institution': { val: latestEdu.institution, source: 'Education Record' },
    'education.degreeProgram': { val: latestEdu.degree_program, source: 'Education Record' },
    'education.fieldOfStudy': { val: latestEdu.field_of_study, source: 'Education Record' },
    'education.startDate': { val: latestEdu.start_date, source: 'Education Record' },
    'education.completionDate': {
      val: latestEdu.completion_date,
      source: 'Education Record',
    },
    'education.gradeValue': { val: latestEdu.grade_value, source: 'Education Record' },
    'education.gradeScale': { val: latestEdu.grade_scale, source: 'Education Record' },
    'education.achievements': { val: latestEdu.achievements, source: 'Education Record' },
    'experience.jobTitle': { val: latestExp.job_title, source: 'Experience Record' },
    'experience.organization': { val: latestExp.organization, source: 'Experience Record' },
    'experience.startDate': { val: latestExp.start_date, source: 'Experience Record' },
    'experience.endDate': { val: latestExp.end_date, source: 'Experience Record' },
    'experience.responsibilities': {
      val: latestExp.responsibilities,
      source: 'Experience Record',
    },
    'emergencyContact.name': { val: emergency.name, source: 'Emergency Contact' },
    'emergencyContact.relationship': {
      val: emergency.relationship,
      source: 'Emergency Contact',
    },
    'emergencyContact.phone': { val: emergency.phone, source: 'Emergency Contact' },
    'emergencyContact.email': { val: emergency.email, source: 'Emergency Contact' },
    'reference.name': { val: firstRef.name, source: 'References' },
    'reference.title': { val: firstRef.title, source: 'References' },
    'reference.organization': { val: firstRef.organization, source: 'References' },
    'reference.email': { val: firstRef.email, source: 'References' },
    'reference.phone': { val: firstRef.phone, source: 'References' },
  };

  const entry = map[profileKey];
  if (!entry || typeof entry.val !== 'string' || entry.val.trim().length === 0) {
    return { value: null, source: entry?.source ?? 'Profile' };
  }
  return { value: entry.val.trim(), source: entry.source };
}

export async function matchDetectedFields(params: {
  fields: DetectedFormField[];
  vault: UserVaultContext;
  useGemini?: boolean;
}): Promise<ReviewFieldItem[]> {
  const { fields, vault, useGemini = true } = params;

  const deterministicResults = new Map<
    string,
    {
      profileKey: string | null;
      documentCategory: VaultDocumentCategory | null;
      confidence: 'high' | 'medium' | 'low';
      reason: string;
    }
  >();

  const needsGemini: DetectedFormField[] = [];

  for (const field of fields) {
    const safety = isSafetyBlockedField(field);
    if (safety.blocked) {
      continue;
    }

    const searchText = `${field.label} ${field.placeholder} ${field.name} ${field.idAttr}`;

    if (field.inputType === 'file') {
      const docMatch = DOCUMENT_RULES.find((r) => r.pattern.test(searchText));
      if (docMatch) {
        deterministicResults.set(field.fieldId, {
          profileKey: null,
          documentCategory: docMatch.category,
          confidence: 'high',
          reason: `Matched file input label to document category "${docMatch.category}".`,
        });
      } else {
        needsGemini.push(field);
      }
      continue;
    }

    const detMatch = DETERMINISTIC_RULES.find((r) => r.pattern.test(searchText));
    if (detMatch) {
      deterministicResults.set(field.fieldId, {
        profileKey: detMatch.profileKey,
        documentCategory: null,
        confidence: detMatch.confidence,
        reason: `Deterministic label match to "${detMatch.profileKey}".`,
      });
    } else if (field.inputType === 'email') {
      deterministicResults.set(field.fieldId, {
        profileKey: 'email',
        documentCategory: null,
        confidence: 'high',
        reason: 'Matched email input type.',
      });
    } else if (field.inputType === 'tel') {
      deterministicResults.set(field.fieldId, {
        profileKey: 'phone',
        documentCategory: null,
        confidence: 'medium',
        reason: 'Matched telephone input type.',
      });
    } else {
      needsGemini.push(field);
    }
  }

  const geminiMap = new Map<
    string,
    {
      profileKey: string | null;
      documentCategory: string | null;
      confidence: 'high' | 'medium' | 'low';
      reason: string;
    }
  >();

  if (useGemini && needsGemini.length > 0) {
    const aiMatches = await matchFieldsWithGemini(needsGemini);
    for (const m of aiMatches) {
      geminiMap.set(m.fieldId, m);
    }
  }

  return fields.map((field) => {
    const safety = isSafetyBlockedField(field);
    if (safety.blocked) {
      return {
        fieldId: field.fieldId,
        fieldLabel: field.label || field.name || field.fieldId,
        fieldType: field.inputType,
        required: field.required,
        hasExistingValue: field.hasExistingValue,
        framePath: field.framePath ?? 'main',
        profileKey: null,
        documentId: null,
        documentCategory: null,
        proposedValueMasked: null,
        proposedValuePresent: false,
        source: 'Manual Only',
        confidence: 'low',
        sensitive: true,
        needsConfirmation: true,
        blockedBySafety: true,
        categoryGroup: 'needs_review',
        included: false,
        reason: safety.reason!,
        options: field.options ?? [],
        maxLength: field.maxLength ?? null,
        accept: field.accept ?? null,
      };
    }

    const match = deterministicResults.get(field.fieldId) ?? geminiMap.get(field.fieldId);
    const profileKey = match?.profileKey ?? null;
    const docCategory = (match?.documentCategory as VaultDocumentCategory | null) ?? null;
    const confidence = match?.confidence ?? 'low';
    const reason = match?.reason ?? 'No confident match found.';

    if (field.inputType === 'file') {
      const matchedDoc = docCategory
        ? vault.documents.find((d) => d.category === docCategory) ?? null
        : null;
      return {
        fieldId: field.fieldId,
        fieldLabel: field.label || field.name || 'File Upload',
        fieldType: 'file',
        required: field.required,
        hasExistingValue: field.hasExistingValue,
        framePath: field.framePath ?? 'main',
        profileKey: null,
        documentId: matchedDoc?.id ?? null,
        documentCategory: docCategory,
        proposedValueMasked: matchedDoc ? matchedDoc.title : null,
        proposedValuePresent: Boolean(matchedDoc),
        source: matchedDoc ? `Document Vault (${matchedDoc.category})` : 'Document Vault',
        confidence,
        sensitive: false,
        needsConfirmation: true,
        blockedBySafety: false,
        categoryGroup: 'documents',
        included: Boolean(matchedDoc),
        reason,
        options: [],
        maxLength: null,
        accept: field.accept ?? null,
      };
    }

    const isSensitive = profileKey ? SENSITIVE_PROFILE_KEYS.has(profileKey) : false;
    const lookup = lookupVaultValue(profileKey, vault);

    const hasVal = Boolean(lookup.value);
    const maskedDisplay = hasVal
      ? isSensitive
        ? maskSensitiveValue(lookup.value)
        : lookup.value
      : null;

    let categoryGroup: ReviewCategoryGroup = 'missing';
    if (hasVal) {
      if (
        confidence === 'high' &&
        !isSensitive &&
        !field.hasExistingValue &&
        field.tagName !== 'select'
      ) {
        categoryGroup = 'verified';
      } else {
        categoryGroup = 'needs_review';
      }
    }

    const needsConfirmation =
      isSensitive || confidence !== 'high' || field.hasExistingValue || !hasVal;

    return {
      fieldId: field.fieldId,
      fieldLabel: field.label || field.placeholder || field.name || field.fieldId,
      fieldType: field.inputType,
      required: field.required,
      hasExistingValue: field.hasExistingValue,
      framePath: field.framePath ?? 'main',
      profileKey,
      documentId: null,
      documentCategory: null,
      proposedValueMasked: maskedDisplay,
      proposedValuePresent: hasVal,
      source: lookup.source,
      confidence,
      sensitive: isSensitive,
      needsConfirmation,
      blockedBySafety: false,
      categoryGroup,
      included: hasVal && confidence !== 'low' && !field.hasExistingValue,
      reason,
      options: field.options ?? [],
      maxLength: field.maxLength ?? null,
      accept: null,
    };
  });
}
