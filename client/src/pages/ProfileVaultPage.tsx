import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Briefcase,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  Plus,
  Save,
  Trash2,
  User,
} from 'lucide-react';
import { apiRequest, ApiError } from '@/services/api';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { toast } from 'sonner';

interface VaultProfileData {
  profile: {
    id: string;
    email: string;
    firstName: string | null;
    middleName: string | null;
    lastName: string | null;
    fullName: string | null;
    gender: string | null;
    nationality: string | null;
    maritalStatus: string | null;
    hasDateOfBirth: boolean;
    dateOfBirthMasked: string | null;
    hasCnic: boolean;
    cnicMasked: string | null;
    hasPassport: boolean;
    passportMasked: string | null;
    phone: string | null;
    alternatePhone: string | null;
    country: string | null;
    city: string | null;
    postalAddress: string | null;
    postalCode: string | null;
    emergencyContact: {
      name?: string;
      relationship?: string;
      phone?: string;
      email?: string;
    } | null;
    referencesList: Array<{
      id: string;
      name: string;
      title?: string;
      organization?: string;
      email?: string;
      phone?: string;
      relationship?: string;
    }>;
    commonAnswers: Array<{
      id: string;
      label: string;
      value: string;
    }>;
  };
  education: Array<{
    id: string;
    institution: string;
    degree_program: string;
    field_of_study: string | null;
    start_date: string | null;
    completion_date: string | null;
    is_current: boolean;
    grade_value: string | null;
    grade_scale: string | null;
    achievements: string | null;
  }>;
  employment: Array<{
    id: string;
    job_title: string;
    organization: string;
    start_date: string | null;
    end_date: string | null;
    is_current: boolean;
    responsibilities: string | null;
    skills: string[];
    certifications: string[];
  }>;
  completeness: {
    percentage: number;
    missingSections: string[];
  };
}

export function ProfileVaultPage() {
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ['vault-profile'],
    queryFn: () => apiRequest<VaultProfileData>('/vault/profile'),
  });

  // Personal & Contact state
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [lastName, setLastName] = useState('');
  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState('');
  const [nationality, setNationality] = useState('');
  const [maritalStatus, setMaritalStatus] = useState('');

  // Sensitive fields (only populated when revealed or edited)
  const [sensitiveRevealed, setSensitiveRevealed] = useState(false);
  const [sensitiveDirty, setSensitiveDirty] = useState(false);
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [cnic, setCnic] = useState('');
  const [passportNumber, setPassportNumber] = useState('');

  // Contact
  const [phone, setPhone] = useState('');
  const [alternatePhone, setAlternatePhone] = useState('');
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');
  const [postalAddress, setPostalAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');

  // Additional
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyRel, setEmergencyRel] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [emergencyEmail, setEmergencyEmail] = useState('');
  const [referencesList, setReferencesList] = useState<
    VaultProfileData['profile']['referencesList']
  >([]);
  const [commonAnswers, setCommonAnswers] = useState<
    VaultProfileData['profile']['commonAnswers']
  >([]);

  // New Education form
  const [showEduForm, setShowEduForm] = useState(false);
  const [eduInstitution, setEduInstitution] = useState('');
  const [eduDegree, setEduDegree] = useState('');
  const [eduField, setEduField] = useState('');
  const [eduStart, setEduStart] = useState('');
  const [eduEnd, setEduEnd] = useState('');
  const [eduGrade, setEduGrade] = useState('');
  const [eduScale, setEduScale] = useState('4.0');
  const [eduAchievements, setEduAchievements] = useState('');

  // New Employment form
  const [showExpForm, setShowExpForm] = useState(false);
  const [expTitle, setExpTitle] = useState('');
  const [expOrg, setExpOrg] = useState('');
  const [expStart, setExpStart] = useState('');
  const [expEnd, setExpEnd] = useState('');
  const [expResp, setExpResp] = useState('');
  const [expSkills, setExpSkills] = useState('');
  const [expCerts, setExpCerts] = useState('');

  useEffect(() => {
    if (!data?.profile) return;
    const p = data.profile;
    setFirstName(p.firstName ?? '');
    setMiddleName(p.middleName ?? '');
    setLastName(p.lastName ?? '');
    setFullName(p.fullName ?? '');
    setGender(p.gender ?? '');
    setNationality(p.nationality ?? '');
    setMaritalStatus(p.maritalStatus ?? '');
    setPhone(p.phone ?? '');
    setAlternatePhone(p.alternatePhone ?? '');
    setCountry(p.country ?? '');
    setCity(p.city ?? '');
    setPostalAddress(p.postalAddress ?? '');
    setPostalCode(p.postalCode ?? '');
    setEmergencyName(p.emergencyContact?.name ?? '');
    setEmergencyRel(p.emergencyContact?.relationship ?? '');
    setEmergencyPhone(p.emergencyContact?.phone ?? '');
    setEmergencyEmail(p.emergencyContact?.email ?? '');
    setReferencesList(p.referencesList ?? []);
    setCommonAnswers(p.commonAnswers ?? []);
  }, [data]);

  const handleToggleRevealSensitive = async () => {
    if (sensitiveRevealed) {
      setSensitiveRevealed(false);
      setDateOfBirth('');
      setCnic('');
      setPassportNumber('');
      setSensitiveDirty(false);
      return;
    }

    try {
      const revealed = await apiRequest<{
        dateOfBirth: string;
        cnic: string;
        passportNumber: string;
      }>('/vault/profile/reveal', { method: 'POST' });
      setDateOfBirth(revealed.dateOfBirth);
      setCnic(revealed.cnic);
      setPassportNumber(revealed.passportNumber);
      setSensitiveRevealed(true);
      setSensitiveDirty(false);
    } catch {
      toast.error('Could not reveal sensitive fields.');
    }
  };

  const saveProfileMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {
        firstName: firstName || null,
        middleName: middleName || null,
        lastName: lastName || null,
        fullName: fullName || null,
        gender: gender || null,
        nationality: nationality || null,
        maritalStatus: maritalStatus || null,
        phone: phone || null,
        alternatePhone: alternatePhone || null,
        country: country || null,
        city: city || null,
        postalAddress: postalAddress || null,
        postalCode: postalCode || null,
        emergencyContact: {
          name: emergencyName,
          relationship: emergencyRel,
          phone: emergencyPhone,
          email: emergencyEmail,
        },
        referencesList,
        commonAnswers,
      };

      if (sensitiveDirty) {
        payload.dateOfBirth = dateOfBirth || null;
        payload.cnic = cnic || null;
        payload.passportNumber = passportNumber || null;
      }

      return apiRequest('/vault/profile', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      setSensitiveDirty(false);
      queryClient.invalidateQueries({ queryKey: ['vault-profile'] });
      toast.success('Profile vault saved.');
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save profile.');
    },
  });

  const addEduMutation = useMutation({
    mutationFn: () =>
      apiRequest('/vault/education', {
        method: 'POST',
        body: JSON.stringify({
          institution: eduInstitution,
          degreeProgram: eduDegree,
          fieldOfStudy: eduField || null,
          startDate: eduStart || null,
          completionDate: eduEnd || null,
          gradeValue: eduGrade || null,
          gradeScale: eduScale || null,
          achievements: eduAchievements || null,
        }),
      }),
    onSuccess: () => {
      setShowEduForm(false);
      setEduInstitution('');
      setEduDegree('');
      setEduField('');
      setEduStart('');
      setEduEnd('');
      setEduGrade('');
      setEduAchievements('');
      queryClient.invalidateQueries({ queryKey: ['vault-profile'] });
      toast.success('Education record added.');
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Failed to add education record.');
    },
  });

  const deleteEduMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/vault/education/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vault-profile'] });
      toast.success('Education record deleted.');
    },
  });

  const addExpMutation = useMutation({
    mutationFn: () =>
      apiRequest('/vault/experience', {
        method: 'POST',
        body: JSON.stringify({
          jobTitle: expTitle,
          organization: expOrg,
          startDate: expStart || null,
          endDate: expEnd || null,
          responsibilities: expResp || null,
          skills: expSkills
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          certifications: expCerts
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      }),
    onSuccess: () => {
      setShowExpForm(false);
      setExpTitle('');
      setExpOrg('');
      setExpStart('');
      setExpEnd('');
      setExpResp('');
      setExpSkills('');
      setExpCerts('');
      queryClient.invalidateQueries({ queryKey: ['vault-profile'] });
      toast.success('Experience record added.');
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Failed to add experience record.');
    },
  });

  const deleteExpMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/vault/experience/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vault-profile'] });
      toast.success('Experience record deleted.');
    },
  });

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    saveProfileMutation.mutate();
  };

  return (
    <AppShell
      title="My Profile"
      actions={
        <Button
          size="sm"
          onClick={() => saveProfileMutation.mutate()}
          disabled={saveProfileMutation.isPending}
        >
          <Save className="h-4 w-4" />
          {saveProfileMutation.isPending ? 'Saving...' : 'Save Profile'}
        </Button>
      }
    >
      <div className="mx-auto max-w-4xl p-4 sm:p-6 lg:p-8 space-y-6">
        {isLoading && (
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
            Loading your Personal Information Vault...
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#DC2626]">
            Failed to load your profile vault. Please ensure database migrations have been
            applied.
          </div>
        )}

        {data && (
          <>
            {/* Completeness Banner */}
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="text-xl font-bold text-[#111827]">
                    Personal Information Vault
                  </h1>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Save your details once. Optional and sensitive fields are never forced.
                  </p>
                </div>
                <Badge variant={data.completeness.percentage >= 80 ? 'success' : 'default'}>
                  {data.completeness.percentage}% Complete
                </Badge>
              </div>
              <Progress value={data.completeness.percentage} />
              {data.completeness.missingSections.length > 0 && (
                <p className="text-xs text-[#64748B]">
                  Suggested additions: {data.completeness.missingSections.join(', ')}
                </p>
              )}
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-6">
              {/* Personal Details */}
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
                <h2 className="text-base font-semibold text-[#111827] flex items-center gap-2">
                  <User className="h-4 w-4 text-[#2563EB]" />
                  Personal Information
                </h2>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#475569]">First Name</label>
                    <Input
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="First name"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#475569]">Middle Name</label>
                    <Input
                      value={middleName}
                      onChange={(e) => setMiddleName(e.target.value)}
                      placeholder="Optional"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#475569]">Last Name</label>
                    <Input
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Last name"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#475569]">
                      Full Legal Name
                    </label>
                    <Input
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="As shown on official ID"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#475569]">Nationality</label>
                    <Input
                      value={nationality}
                      onChange={(e) => setNationality(e.target.value)}
                      placeholder="e.g., Pakistani"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#475569]">
                      Gender (Optional)
                    </label>
                    <Input
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      placeholder="Optional"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#475569]">
                      Marital Status (Optional)
                    </label>
                    <Input
                      value={maritalStatus}
                      onChange={(e) => setMaritalStatus(e.target.value)}
                      placeholder="Optional"
                    />
                  </div>
                </div>

                {/* Encrypted Sensitive Fields */}
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#111827]">
                      <Lock className="h-3.5 w-3.5 text-[#2563EB]" />
                      Sensitive Fields (Encrypted at Rest & Masked)
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={handleToggleRevealSensitive}
                    >
                      {sensitiveRevealed ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" />
                          Hide Values
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          Reveal / Edit
                        </>
                      )}
                    </Button>
                  </div>

                  {sensitiveRevealed ? (
                    <div className="grid gap-4 sm:grid-cols-3">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-[#475569]">
                          Date of Birth
                        </label>
                        <Input
                          type="date"
                          value={dateOfBirth}
                          onChange={(e) => {
                            setDateOfBirth(e.target.value);
                            setSensitiveDirty(true);
                          }}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-[#475569]">
                          CNIC / National ID
                        </label>
                        <Input
                          value={cnic}
                          onChange={(e) => {
                            setCnic(e.target.value);
                            setSensitiveDirty(true);
                          }}
                          placeholder="12345-1234567-1"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-[#475569]">
                          Passport Number
                        </label>
                        <Input
                          value={passportNumber}
                          onChange={(e) => {
                            setPassportNumber(e.target.value);
                            setSensitiveDirty(true);
                          }}
                          placeholder="Optional"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-3 text-xs text-[#64748B]">
                      <div>
                        <span className="font-medium text-[#111827]">Date of Birth: </span>
                        {data.profile.dateOfBirthMasked ?? 'Not set'}
                      </div>
                      <div>
                        <span className="font-medium text-[#111827]">CNIC: </span>
                        {data.profile.cnicMasked ?? 'Not set'}
                      </div>
                      <div>
                        <span className="font-medium text-[#111827]">Passport: </span>
                        {data.profile.passportMasked ?? 'Not set'}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Contact Information */}
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
                <h2 className="text-base font-semibold text-[#111827]">
                  Contact Information
                </h2>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#475569]">Email</label>
                    <Input value={data.profile.email} disabled className="bg-[#F8FAFC]" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#475569]">Phone</label>
                    <Input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+92 300 1234567"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#475569]">
                      Alternate Phone
                    </label>
                    <Input
                      value={alternatePhone}
                      onChange={(e) => setAlternatePhone(e.target.value)}
                      placeholder="Optional"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#475569]">Country</label>
                    <Input
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      placeholder="Pakistan"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#475569]">City</label>
                    <Input
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Lahore"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#475569]">Postal Code</label>
                    <Input
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      placeholder="54000"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#475569]">
                    Postal Address
                  </label>
                  <Input
                    value={postalAddress}
                    onChange={(e) => setPostalAddress(e.target.value)}
                    placeholder="Street, sector/block, area"
                  />
                </div>
              </div>

              {/* Additional: Emergency Contact, References & Common Answers */}
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-5">
                <h2 className="text-base font-semibold text-[#111827]">
                  Additional Information
                </h2>

                <div className="space-y-3">
                  <h3 className="text-sm font-medium text-[#111827]">Emergency Contact</h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      value={emergencyName}
                      onChange={(e) => setEmergencyName(e.target.value)}
                      placeholder="Contact name"
                    />
                    <Input
                      value={emergencyRel}
                      onChange={(e) => setEmergencyRel(e.target.value)}
                      placeholder="Relationship"
                    />
                    <Input
                      value={emergencyPhone}
                      onChange={(e) => setEmergencyPhone(e.target.value)}
                      placeholder="Phone"
                    />
                    <Input
                      value={emergencyEmail}
                      onChange={(e) => setEmergencyEmail(e.target.value)}
                      placeholder="Email"
                    />
                  </div>
                </div>

                <div className="space-y-3 pt-3 border-t border-[#F1F5F9]">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-medium text-[#111827]">References</h3>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setReferencesList((prev) => [
                          ...prev,
                          {
                            id: crypto.randomUUID(),
                            name: '',
                            title: '',
                            organization: '',
                            email: '',
                            phone: '',
                          },
                        ])
                      }
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Reference
                    </Button>
                  </div>
                  {referencesList.map((refItem, idx) => (
                    <div
                      key={refItem.id}
                      className="rounded-lg border border-[#E2E8F0] p-3 space-y-2"
                    >
                      <div className="grid gap-2 sm:grid-cols-3">
                        <Input
                          value={refItem.name}
                          onChange={(e) =>
                            setReferencesList((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, name: e.target.value } : r
                              )
                            )
                          }
                          placeholder="Full name"
                        />
                        <Input
                          value={refItem.title ?? ''}
                          onChange={(e) =>
                            setReferencesList((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, title: e.target.value } : r
                              )
                            )
                          }
                          placeholder="Title / Role"
                        />
                        <Input
                          value={refItem.organization ?? ''}
                          onChange={(e) =>
                            setReferencesList((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, organization: e.target.value } : r
                              )
                            )
                          }
                          placeholder="Organization"
                        />
                        <Input
                          value={refItem.email ?? ''}
                          onChange={(e) =>
                            setReferencesList((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, email: e.target.value } : r
                              )
                            )
                          }
                          placeholder="Email"
                        />
                        <Input
                          value={refItem.phone ?? ''}
                          onChange={(e) =>
                            setReferencesList((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, phone: e.target.value } : r
                              )
                            )
                          }
                          placeholder="Phone"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            setReferencesList((prev) => prev.filter((_, i) => i !== idx))
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5 text-[#DC2626]" />
                          Remove
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-3 pt-3 border-t border-[#F1F5F9]">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-medium text-[#111827]">
                      Common Application Answers
                    </h3>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setCommonAnswers((prev) => [
                          ...prev,
                          { id: crypto.randomUUID(), label: '', value: '' },
                        ])
                      }
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Answer
                    </Button>
                  </div>
                  {commonAnswers.map((item, idx) => (
                    <div key={item.id} className="grid gap-2 sm:grid-cols-12 items-center">
                      <Input
                        className="sm:col-span-4"
                        value={item.label}
                        onChange={(e) =>
                          setCommonAnswers((prev) =>
                            prev.map((c, i) =>
                              i === idx ? { ...c, label: e.target.value } : c
                            )
                          )
                        }
                        placeholder="Field label (e.g., LinkedIn URL)"
                      />
                      <Input
                        className="sm:col-span-7"
                        value={item.value}
                        onChange={(e) =>
                          setCommonAnswers((prev) =>
                            prev.map((c, i) =>
                              i === idx ? { ...c, value: e.target.value } : c
                            )
                          )
                        }
                        placeholder="Your saved answer"
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() =>
                          setCommonAnswers((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="Remove answer"
                      >
                        <Trash2 className="h-4 w-4 text-[#DC2626]" />
                      </Button>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end pt-2">
                  <Button type="submit" disabled={saveProfileMutation.isPending}>
                    <Save className="h-4 w-4" />
                    {saveProfileMutation.isPending ? 'Saving...' : 'Save All Profile Changes'}
                  </Button>
                </div>
              </div>
            </form>

            {/* Education Records */}
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#111827] flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 text-[#2563EB]" />
                  Education ({data.education.length})
                </h2>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setShowEduForm((v) => !v)}
                >
                  <Plus className="h-4 w-4" />
                  Add Education
                </Button>
              </div>

              {showEduForm && (
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      value={eduInstitution}
                      onChange={(e) => setEduInstitution(e.target.value)}
                      placeholder="Institution name *"
                    />
                    <Input
                      value={eduDegree}
                      onChange={(e) => setEduDegree(e.target.value)}
                      placeholder="Degree or program *"
                    />
                    <Input
                      value={eduField}
                      onChange={(e) => setEduField(e.target.value)}
                      placeholder="Field of study"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        value={eduGrade}
                        onChange={(e) => setEduGrade(e.target.value)}
                        placeholder="CGPA / %"
                      />
                      <Input
                        value={eduScale}
                        onChange={(e) => setEduScale(e.target.value)}
                        placeholder="Scale (e.g., 4.0)"
                      />
                    </div>
                    <Input
                      value={eduStart}
                      onChange={(e) => setEduStart(e.target.value)}
                      placeholder="Start date (YYYY-MM)"
                    />
                    <Input
                      value={eduEnd}
                      onChange={(e) => setEduEnd(e.target.value)}
                      placeholder="Completion date (YYYY-MM)"
                    />
                  </div>
                  <Input
                    value={eduAchievements}
                    onChange={(e) => setEduAchievements(e.target.value)}
                    placeholder="Achievements / honors (optional)"
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setShowEduForm(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => addEduMutation.mutate()}
                      disabled={!eduInstitution || !eduDegree || addEduMutation.isPending}
                    >
                      Save Education
                    </Button>
                  </div>
                </div>
              )}

              <div className="divide-y divide-[#F1F5F9]">
                {data.education.map((edu) => (
                  <div key={edu.id} className="py-3 flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-[#111827]">
                        {edu.degree_program}
                        {edu.field_of_study ? ` — ${edu.field_of_study}` : ''}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        {edu.institution} • {edu.start_date || 'N/A'} to{' '}
                        {edu.completion_date || 'Present'}
                        {edu.grade_value
                          ? ` • ${edu.grade_value}${edu.grade_scale ? ` / ${edu.grade_scale}` : ''}`
                          : ''}
                      </p>
                      {edu.achievements && (
                        <p className="text-xs text-[#475569] mt-1">{edu.achievements}</p>
                      )}
                    </div>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => deleteEduMutation.mutate(edu.id)}
                      aria-label="Delete education record"
                    >
                      <Trash2 className="h-4 w-4 text-[#DC2626]" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            {/* Professional Experience */}
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#111827] flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-[#2563EB]" />
                  Professional Experience ({data.employment.length})
                </h2>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setShowExpForm((v) => !v)}
                >
                  <Plus className="h-4 w-4" />
                  Add Experience
                </Button>
              </div>

              {showExpForm && (
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      value={expTitle}
                      onChange={(e) => setExpTitle(e.target.value)}
                      placeholder="Job title *"
                    />
                    <Input
                      value={expOrg}
                      onChange={(e) => setExpOrg(e.target.value)}
                      placeholder="Organization *"
                    />
                    <Input
                      value={expStart}
                      onChange={(e) => setExpStart(e.target.value)}
                      placeholder="Start date (YYYY-MM)"
                    />
                    <Input
                      value={expEnd}
                      onChange={(e) => setExpEnd(e.target.value)}
                      placeholder="End date (YYYY-MM or Present)"
                    />
                  </div>
                  <Input
                    value={expResp}
                    onChange={(e) => setExpResp(e.target.value)}
                    placeholder="Key responsibilities"
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      value={expSkills}
                      onChange={(e) => setExpSkills(e.target.value)}
                      placeholder="Skills (comma-separated)"
                    />
                    <Input
                      value={expCerts}
                      onChange={(e) => setExpCerts(e.target.value)}
                      placeholder="Certifications (comma-separated)"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setShowExpForm(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => addExpMutation.mutate()}
                      disabled={!expTitle || !expOrg || addExpMutation.isPending}
                    >
                      Save Experience
                    </Button>
                  </div>
                </div>
              )}

              <div className="divide-y divide-[#F1F5F9]">
                {data.employment.map((exp) => (
                  <div key={exp.id} className="py-3 flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-[#111827]">
                        {exp.job_title} — {exp.organization}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        {exp.start_date || 'N/A'} to {exp.end_date || 'Present'}
                      </p>
                      {exp.responsibilities && (
                        <p className="text-xs text-[#475569] mt-1">
                          {exp.responsibilities}
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => deleteExpMutation.mutate(exp.id)}
                      aria-label="Delete experience record"
                    >
                      <Trash2 className="h-4 w-4 text-[#DC2626]" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
