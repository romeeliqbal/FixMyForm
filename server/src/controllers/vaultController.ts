import type { Response, NextFunction } from 'express';
import {
  EducationRecordInputSchema,
  EmploymentRecordInputSchema,
  UpdateVaultProfileSchema,
} from '@fixmyform/shared';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { getSupabaseUserClient } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { mapDatabaseError } from '../utils/dbError.js';
import {
  decryptSensitiveValue,
  encryptSensitiveValue,
  maskSensitiveValue,
} from '../utils/encryption.js';

export function calculateProfileCompleteness(params: {
  profile: Record<string, unknown> | null;
  educationCount: number;
  employmentCount: number;
}): { percentage: number; missingSections: string[] } {
  const p = params.profile ?? {};
  const hasVal = (v: unknown) => typeof v === 'string' && v.trim().length > 0;

  const checks: Array<{ label: string; done: boolean }> = [
    {
      label: 'Full legal name',
      done: hasVal(p.full_name) || (hasVal(p.first_name) && hasVal(p.last_name)),
    },
    { label: 'Nationality', done: hasVal(p.nationality) },
    { label: 'Email', done: hasVal(p.email) },
    { label: 'Phone number', done: hasVal(p.phone) },
    { label: 'Country', done: hasVal(p.country) },
    { label: 'City', done: hasVal(p.city) },
    { label: 'Postal address', done: hasVal(p.postal_address) },
    { label: 'Education record', done: params.educationCount > 0 },
    {
      label: 'Professional experience or reference',
      done:
        params.employmentCount > 0 ||
        (Array.isArray(p.references_list) && p.references_list.length > 0),
    },
  ];

  const completed = checks.filter((c) => c.done).length;
  const percentage = Math.round((completed / checks.length) * 100);
  const missingSections = checks.filter((c) => !c.done).map((c) => c.label);
  return { percentage, missingSections };
}

function formatMaskedProfile(
  row: Record<string, unknown> | null,
  fallbackUser: { id: string; email: string }
) {
  const r = row ?? {};
  const dobPlain = decryptSensitiveValue(r.dob_encrypted as string | null);
  const cnicPlain = decryptSensitiveValue(r.cnic_encrypted as string | null);
  const passportPlain = decryptSensitiveValue(r.passport_encrypted as string | null);

  return {
    id: (r.id as string) ?? fallbackUser.id,
    email: (r.email as string) ?? fallbackUser.email,
    firstName: (r.first_name as string | null) ?? null,
    middleName: (r.middle_name as string | null) ?? null,
    lastName: (r.last_name as string | null) ?? null,
    fullName: (r.full_name as string | null) ?? null,
    gender: (r.gender as string | null) ?? null,
    nationality: (r.nationality as string | null) ?? null,
    maritalStatus: (r.marital_status as string | null) ?? null,
    hasDateOfBirth: Boolean(dobPlain),
    dateOfBirthMasked: dobPlain ? '••••-••-••' : null,
    hasCnic: Boolean(cnicPlain),
    cnicMasked: maskSensitiveValue(cnicPlain),
    hasPassport: Boolean(passportPlain),
    passportMasked: maskSensitiveValue(passportPlain),
    phone: (r.phone as string | null) ?? null,
    alternatePhone: (r.alternate_phone as string | null) ?? null,
    country: (r.country as string | null) ?? null,
    city: (r.city as string | null) ?? null,
    postalAddress: (r.postal_address as string | null) ?? null,
    postalCode: (r.postal_code as string | null) ?? null,
    emergencyContact: r.emergency_contact ?? null,
    referencesList: Array.isArray(r.references_list) ? r.references_list : [],
    commonAnswers: Array.isArray(r.common_answers) ? r.common_answers : [],
  };
}

export async function getVaultProfile(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const supabase = getSupabaseUserClient(req.accessToken!);

    const [{ data: profile, error: pErr }, { data: education, error: edErr }, { data: employment, error: emErr }] =
      await Promise.all([
        supabase.from('profiles').select('*').eq('id', req.user!.id).maybeSingle(),
        supabase
          .from('education_records')
          .select('*')
          .eq('user_id', req.user!.id)
          .order('start_date', { ascending: false }),
        supabase
          .from('employment_records')
          .select('*')
          .eq('user_id', req.user!.id)
          .order('start_date', { ascending: false }),
      ]);

    if (pErr) throw mapDatabaseError(pErr, 'getVaultProfile.profiles');
    if (edErr) throw mapDatabaseError(edErr, 'getVaultProfile.education');
    if (emErr) throw mapDatabaseError(emErr, 'getVaultProfile.employment');

    const educationList = education ?? [];
    const employmentList = employment ?? [];
    const completeness = calculateProfileCompleteness({
      profile,
      educationCount: educationList.length,
      employmentCount: employmentList.length,
    });

    res.json({
      profile: formatMaskedProfile(profile, req.user!),
      education: educationList,
      employment: employmentList,
      completeness,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateVaultProfile(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = UpdateVaultProfileSchema.parse(req.body);
    const supabase = getSupabaseUserClient(req.accessToken!);

    const updatePayload: Record<string, unknown> = {
      id: req.user!.id,
      email: req.user!.email,
    };

    const assignIfDefined = (col: string, val: unknown) => {
      if (val !== undefined) {
        updatePayload[col] = val === '' ? null : val;
      }
    };

    assignIfDefined('first_name', input.firstName);
    assignIfDefined('middle_name', input.middleName);
    assignIfDefined('last_name', input.lastName);
    assignIfDefined('full_name', input.fullName);
    assignIfDefined('gender', input.gender);
    assignIfDefined('nationality', input.nationality);
    assignIfDefined('marital_status', input.maritalStatus);
    assignIfDefined('phone', input.phone);
    assignIfDefined('alternate_phone', input.alternatePhone);
    assignIfDefined('country', input.country);
    assignIfDefined('city', input.city);
    assignIfDefined('postal_address', input.postalAddress);
    assignIfDefined('postal_code', input.postalCode);

    if (input.emergencyContact !== undefined) {
      updatePayload.emergency_contact = input.emergencyContact;
    }
    if (input.referencesList !== undefined) {
      updatePayload.references_list = input.referencesList;
    }
    if (input.commonAnswers !== undefined) {
      updatePayload.common_answers = input.commonAnswers;
    }

    // Encrypt sensitive fields only when explicitly provided
    if (input.dateOfBirth !== undefined) {
      updatePayload.dob_encrypted =
        input.dateOfBirth && input.dateOfBirth.trim()
          ? encryptSensitiveValue(input.dateOfBirth.trim())
          : null;
    }
    if (input.cnic !== undefined) {
      updatePayload.cnic_encrypted =
        input.cnic && input.cnic.trim()
          ? encryptSensitiveValue(input.cnic.trim())
          : null;
    }
    if (input.passportNumber !== undefined) {
      updatePayload.passport_encrypted =
        input.passportNumber && input.passportNumber.trim()
          ? encryptSensitiveValue(input.passportNumber.trim())
          : null;
    }

    const { data, error } = await supabase
      .from('profiles')
      .upsert(updatePayload)
      .select()
      .single();

    if (error) throw mapDatabaseError(error, 'updateVaultProfile');
    if (!data) throw new AppError(500, 'DB_ERROR', 'Failed to update profile.');

    res.json({ profile: formatMaskedProfile(data, req.user!) });
  } catch (err) {
    next(err);
  }
}

export async function revealSensitiveFields(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const supabase = getSupabaseUserClient(req.accessToken!);
    const { data, error } = await supabase
      .from('profiles')
      .select('dob_encrypted, cnic_encrypted, passport_encrypted')
      .eq('id', req.user!.id)
      .maybeSingle();

    if (error) throw mapDatabaseError(error, 'revealSensitiveFields');

    res.json({
      dateOfBirth: decryptSensitiveValue(data?.dob_encrypted) ?? '',
      cnic: decryptSensitiveValue(data?.cnic_encrypted) ?? '',
      passportNumber: decryptSensitiveValue(data?.passport_encrypted) ?? '',
    });
  } catch (err) {
    next(err);
  }
}

export async function createEducationRecord(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = EducationRecordInputSchema.parse(req.body);
    const supabase = getSupabaseUserClient(req.accessToken!);

    const { data, error } = await supabase
      .from('education_records')
      .insert({
        user_id: req.user!.id,
        institution: input.institution,
        degree_program: input.degreeProgram,
        field_of_study: input.fieldOfStudy ?? null,
        start_date: input.startDate ?? null,
        completion_date: input.completionDate ?? null,
        is_current: input.isCurrent,
        grade_value: input.gradeValue ?? null,
        grade_scale: input.gradeScale ?? null,
        achievements: input.achievements ?? null,
      })
      .select()
      .single();

    if (error) throw mapDatabaseError(error, 'createEducationRecord');
    res.status(201).json({ record: data });
  } catch (err) {
    next(err);
  }
}

export async function updateEducationRecord(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const input = EducationRecordInputSchema.parse(req.body);
    const supabase = getSupabaseUserClient(req.accessToken!);

    const { data, error } = await supabase
      .from('education_records')
      .update({
        institution: input.institution,
        degree_program: input.degreeProgram,
        field_of_study: input.fieldOfStudy ?? null,
        start_date: input.startDate ?? null,
        completion_date: input.completionDate ?? null,
        is_current: input.isCurrent,
        grade_value: input.gradeValue ?? null,
        grade_scale: input.gradeScale ?? null,
        achievements: input.achievements ?? null,
      })
      .eq('id', id)
      .eq('user_id', req.user!.id)
      .select()
      .maybeSingle();

    if (error) throw mapDatabaseError(error, 'updateEducationRecord');
    if (!data) throw new AppError(404, 'NOT_FOUND', 'Education record not found.');

    res.json({ record: data });
  } catch (err) {
    next(err);
  }
}

export async function deleteEducationRecord(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const supabase = getSupabaseUserClient(req.accessToken!);

    const { data, error } = await supabase
      .from('education_records')
      .delete()
      .eq('id', id)
      .eq('user_id', req.user!.id)
      .select('id')
      .maybeSingle();

    if (error) throw mapDatabaseError(error, 'deleteEducationRecord');
    if (!data) throw new AppError(404, 'NOT_FOUND', 'Education record not found.');

    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
}

export async function createEmploymentRecord(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = EmploymentRecordInputSchema.parse(req.body);
    const supabase = getSupabaseUserClient(req.accessToken!);

    const { data, error } = await supabase
      .from('employment_records')
      .insert({
        user_id: req.user!.id,
        job_title: input.jobTitle,
        organization: input.organization,
        start_date: input.startDate ?? null,
        end_date: input.endDate ?? null,
        is_current: input.isCurrent,
        responsibilities: input.responsibilities ?? null,
        skills: input.skills,
        certifications: input.certifications,
      })
      .select()
      .single();

    if (error) throw mapDatabaseError(error, 'createEmploymentRecord');
    res.status(201).json({ record: data });
  } catch (err) {
    next(err);
  }
}

export async function updateEmploymentRecord(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const input = EmploymentRecordInputSchema.parse(req.body);
    const supabase = getSupabaseUserClient(req.accessToken!);

    const { data, error } = await supabase
      .from('employment_records')
      .update({
        job_title: input.jobTitle,
        organization: input.organization,
        start_date: input.startDate ?? null,
        end_date: input.endDate ?? null,
        is_current: input.isCurrent,
        responsibilities: input.responsibilities ?? null,
        skills: input.skills,
        certifications: input.certifications,
      })
      .eq('id', id)
      .eq('user_id', req.user!.id)
      .select()
      .maybeSingle();

    if (error) throw mapDatabaseError(error, 'updateEmploymentRecord');
    if (!data) throw new AppError(404, 'NOT_FOUND', 'Employment record not found.');

    res.json({ record: data });
  } catch (err) {
    next(err);
  }
}

export async function deleteEmploymentRecord(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const supabase = getSupabaseUserClient(req.accessToken!);

    const { data, error } = await supabase
      .from('employment_records')
      .delete()
      .eq('id', id)
      .eq('user_id', req.user!.id)
      .select('id')
      .maybeSingle();

    if (error) throw mapDatabaseError(error, 'deleteEmploymentRecord');
    if (!data) throw new AppError(404, 'NOT_FOUND', 'Employment record not found.');

    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
}
