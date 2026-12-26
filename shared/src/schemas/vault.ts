import { z } from 'zod';

export const ReferenceItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, 'Reference name is required').max(120),
  title: z.string().trim().max(120).optional().default(''),
  organization: z.string().trim().max(160).optional().default(''),
  email: z.string().trim().max(160).optional().default(''),
  phone: z.string().trim().max(40).optional().default(''),
  relationship: z.string().trim().max(100).optional().default(''),
});

export type ReferenceItem = z.infer<typeof ReferenceItemSchema>;

export const EmergencyContactSchema = z.object({
  name: z.string().trim().max(120).optional().default(''),
  relationship: z.string().trim().max(80).optional().default(''),
  phone: z.string().trim().max(40).optional().default(''),
  email: z.string().trim().max(160).optional().default(''),
});

export type EmergencyContact = z.infer<typeof EmergencyContactSchema>;

export const CommonAnswerItemSchema = z.object({
  id: z.string().min(1),
  label: z.string().trim().min(1, 'Label is required').max(120),
  value: z.string().trim().max(2000).default(''),
});

export type CommonAnswerItem = z.infer<typeof CommonAnswerItemSchema>;

export const UpdateVaultProfileSchema = z.object({
  firstName: z.string().trim().max(80).nullable().optional(),
  middleName: z.string().trim().max(80).nullable().optional(),
  lastName: z.string().trim().max(80).nullable().optional(),
  fullName: z.string().trim().max(160).nullable().optional(),
  gender: z.string().trim().max(40).nullable().optional(),
  nationality: z.string().trim().max(80).nullable().optional(),
  maritalStatus: z.string().trim().max(40).nullable().optional(),
  // Sensitive fields: optional; null clears them, undefined leaves unchanged
  dateOfBirth: z.string().trim().max(20).nullable().optional(),
  cnic: z.string().trim().max(40).nullable().optional(),
  passportNumber: z.string().trim().max(40).nullable().optional(),
  // Contact
  phone: z.string().trim().max(40).nullable().optional(),
  alternatePhone: z.string().trim().max(40).nullable().optional(),
  country: z.string().trim().max(80).nullable().optional(),
  city: z.string().trim().max(80).nullable().optional(),
  postalAddress: z.string().trim().max(300).nullable().optional(),
  postalCode: z.string().trim().max(30).nullable().optional(),
  // Additional
  emergencyContact: EmergencyContactSchema.nullable().optional(),
  referencesList: z.array(ReferenceItemSchema).max(10).optional(),
  commonAnswers: z.array(CommonAnswerItemSchema).max(30).optional(),
});

export type UpdateVaultProfileInput = z.infer<typeof UpdateVaultProfileSchema>;

export const EducationRecordInputSchema = z.object({
  institution: z.string().trim().min(1, 'Institution name is required').max(180),
  degreeProgram: z.string().trim().min(1, 'Degree or program is required').max(160),
  fieldOfStudy: z.string().trim().max(160).nullable().optional(),
  startDate: z.string().trim().max(30).nullable().optional(),
  completionDate: z.string().trim().max(30).nullable().optional(),
  isCurrent: z.boolean().optional().default(false),
  gradeValue: z.string().trim().max(30).nullable().optional(),
  gradeScale: z.string().trim().max(30).nullable().optional(),
  achievements: z.string().trim().max(1000).nullable().optional(),
});

export type EducationRecordInput = z.infer<typeof EducationRecordInputSchema>;

export const EmploymentRecordInputSchema = z.object({
  jobTitle: z.string().trim().min(1, 'Job title is required').max(160),
  organization: z.string().trim().min(1, 'Organization is required').max(180),
  startDate: z.string().trim().max(30).nullable().optional(),
  endDate: z.string().trim().max(30).nullable().optional(),
  isCurrent: z.boolean().optional().default(false),
  responsibilities: z.string().trim().max(2000).nullable().optional(),
  skills: z.array(z.string().trim().max(60)).max(30).optional().default([]),
  certifications: z.array(z.string().trim().max(120)).max(20).optional().default([]),
});

export type EmploymentRecordInput = z.infer<typeof EmploymentRecordInputSchema>;
