import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';

interface ProfileResponse {
  profile: {
    id: string;
    email: string;
    full_name: string | null;
    preferred_language: 'en' | 'ur';
  };
}

export function SettingsPage() {
  const { user, signOut } = useAuth();
  const [fullName, setFullName] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<'en' | 'ur'>('en');
  const [saving, setSaving] = useState(false);

  const { data } = useQuery({
    queryKey: ['profile'],
    queryFn: () => apiRequest<ProfileResponse>('/profile'),
  });

  useEffect(() => {
    if (data?.profile) {
      setFullName(data.profile.full_name ?? '');
      setPreferredLanguage(data.profile.preferred_language ?? 'en');
    }
  }, [data]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/profile', {
        method: 'PUT',
        body: JSON.stringify({ fullName, preferredLanguage }),
      });
      toast.success('Settings saved.');
    } catch {
      toast.error('Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell title="Settings">
      <div className="mx-auto max-w-2xl p-4 sm:p-6 lg:p-8 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Profile & Language Preferences</CardTitle>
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

              <div className="space-y-1.5">
                <label htmlFor="settings-lang" className="text-sm font-medium text-[#111827]">
                  Default Explanation Language
                </label>
                <select
                  id="settings-lang"
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value as 'en' | 'ur')}
                  className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#111827]"
                >
                  <option value="en">English</option>
                  <option value="ur">Urdu (اردو)</option>
                </select>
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
      </div>
    </AppShell>
  );
}
