import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, KeyRound, Puzzle, ShieldOff } from 'lucide-react';
import { apiRequest, ApiError } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';

interface ProfileResponse {
  profile: {
    id: string;
    email: string;
    full_name: string | null;
  };
}

interface PairingRow {
  id: string;
  extension_label: string;
  token_expires_at: string | null;
  revoked_at: string | null;
  last_used_at: string | null;
  created_at: string;
  code_expires_at: string | null;
}

export function SettingsPage() {
  const { user, signOut } = useAuth();
  const queryClient = useQueryClient();
  const [fullName, setFullName] = useState('');
  const [saving, setSaving] = useState(false);
  const [generatedCode, setGeneratedCode] = useState<{
    code: string;
    expiresAt: string;
  } | null>(null);

  const { data } = useQuery({
    queryKey: ['profile'],
    queryFn: () => apiRequest<ProfileResponse>('/profile'),
  });

  const { data: pairingsData } = useQuery({
    queryKey: ['extension-pairings'],
    queryFn: () => apiRequest<{ pairings: PairingRow[] }>('/extension/pairings'),
  });

  useEffect(() => {
    if (data?.profile) {
      setFullName(data.profile.full_name ?? '');
    }
  }, [data]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/profile', {
        method: 'PUT',
        body: JSON.stringify({ fullName }),
      });
      toast.success('Settings saved.');
    } catch {
      toast.error('Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const generateCodeMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ pairingId: string; code: string; expiresAt: string }>(
        '/extension/pair-code',
        { method: 'POST' }
      ),
    onSuccess: (res) => {
      setGeneratedCode({ code: res.code, expiresAt: res.expiresAt });
      queryClient.invalidateQueries({ queryKey: ['extension-pairings'] });
      toast.success('Single-use pairing code generated (valid for 5 minutes).');
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Failed to generate code.');
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/extension/revoke/${id}`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['extension-pairings'] });
      toast.success('Extension pairing revoked.');
    },
    onError: () => {
      toast.error('Failed to revoke pairing.');
    },
  });

  const pairings = pairingsData?.pairings ?? [];

  return (
    <AppShell title="Settings">
      <div className="mx-auto max-w-2xl p-4 sm:p-6 lg:p-8 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Profile Settings</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="settings-email" className="text-sm font-medium text-[#111827]">
                  Email
                </label>
                <Input
                  id="settings-email"
                  value={user?.email ?? ''}
                  disabled
                  className="bg-[#F8FAFC]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="settings-name" className="text-sm font-medium text-[#111827]">
                  Full Name
                </label>
                <Input
                  id="settings-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your full name"
                />
              </div>

              <div className="flex justify-between items-center pt-3 border-t border-[#E2E8F0]">
                <Button type="button" variant="outline" onClick={signOut}>
                  Sign out
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Chrome Extension Pairing */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Puzzle className="h-5 w-5 text-[#2563EB]" />
              Chrome Extension Pairing
            </CardTitle>
            <p className="text-sm text-[#64748B]">
              Pair the FixMyForm Chrome extension using a single-use code. You can revoke
              any paired extension at any time.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button
              type="button"
              onClick={() => generateCodeMutation.mutate()}
              disabled={generateCodeMutation.isPending}
            >
              <KeyRound className="h-4 w-4" />
              {generateCodeMutation.isPending
                ? 'Generating...'
                : 'Generate Pairing Code'}
            </Button>

            {generatedCode && (
              <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#1D4ED8]">
                    Single-Use Pairing Code (expires{' '}
                    {new Date(generatedCode.expiresAt).toLocaleTimeString()})
                  </p>
                  <p className="text-2xl font-bold tracking-wider text-[#1E3A8A] mt-1 font-mono">
                    {generatedCode.code}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    navigator.clipboard.writeText(generatedCode.code);
                    toast.success('Pairing code copied.');
                  }}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </Button>
              </div>
            )}

            <div className="divide-y divide-[#F1F5F9]">
              {pairings.map((p) => {
                const isRevoked = Boolean(p.revoked_at);
                const isPaired = Boolean(p.token_expires_at) && !isRevoked;
                return (
                  <div
                    key={p.id}
                    className="py-3 flex items-center justify-between gap-3 text-sm"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-[#111827]">
                          {p.extension_label}
                        </span>
                        <Badge
                          variant={
                            isRevoked
                              ? 'destructive'
                              : isPaired
                              ? 'success'
                              : 'secondary'
                          }
                        >
                          {isRevoked ? 'Revoked' : isPaired ? 'Active' : 'Pending Code'}
                        </Badge>
                      </div>
                      <p className="text-xs text-[#64748B]">
                        Created {new Date(p.created_at).toLocaleString()}
                        {p.last_used_at
                          ? ` • Last used ${new Date(p.last_used_at).toLocaleString()}`
                          : ''}
                      </p>
                    </div>

                    {!isRevoked && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => revokeMutation.mutate(p.id)}
                      >
                        <ShieldOff className="h-3.5 w-3.5 text-[#DC2626]" />
                        Revoke
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
