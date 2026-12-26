import React, { useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Globe,
  Laptop,
  Puzzle,
  ShieldAlert,
} from 'lucide-react';
import { apiRequest, ApiError } from '@/services/api';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Link } from 'react-router-dom';

export function AutoFillPage() {
  const [urlInput, setUrlInput] = useState('');
  const [validating, setValidating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [validated, setValidated] = useState<{
    url: string;
    origin: string;
    isInsecureHttp: boolean;
  } | null>(null);
  const [confirmInsecureHttp, setConfirmInsecureHttp] = useState(false);
  const [openedInNewTab, setOpenedInNewTab] = useState(false);

  const handleValidate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setValidated(null);
    setConfirmInsecureHttp(false);
    setOpenedInNewTab(false);

    if (!urlInput.trim()) {
      setError('Please paste the application URL.');
      return;
    }

    setValidating(true);
    try {
      const res = await apiRequest<{
        valid: boolean;
        origin: string;
        isInsecureHttp: boolean;
      }>('/autofill/validate-url', {
        method: 'POST',
        body: JSON.stringify({ url: urlInput.trim() }),
      });

      setValidated({
        url: urlInput.trim(),
        origin: res.origin,
        isInsecureHttp: res.isInsecureHttp,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Invalid application URL.');
    } finally {
      setValidating(false);
    }
  };

  const handleOpenNewTab = () => {
    if (!validated) return;
    if (validated.isInsecureHttp && !confirmInsecureHttp) {
      setError('Please confirm that you understand this site uses unencrypted HTTP.');
      return;
    }
    window.open(validated.url, '_blank', 'noopener,noreferrer');
    setOpenedInNewTab(true);
  };

  return (
    <AppShell title="Auto Fill Application">
      <div className="mx-auto max-w-3xl p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Mobile notice */}
        <div className="md:hidden rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-4 flex items-start gap-2.5 text-xs text-[#1E3A8A]">
          <Laptop className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            You can manage your profile, documents, and history on mobile, but browser
            autofill requires <strong>desktop Chrome</strong> with the FixMyForm
            extension.
          </span>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-5">
          <div>
            <h1 className="text-xl font-bold text-[#111827]">Auto Fill Application</h1>
            <p className="text-sm text-[#64748B] mt-1">
              Paste the official application URL below. FixMyForm never crawls or fetches
              external pages from the server—the Chrome extension opens it in a new tab
              and analyzes the form only when you click &ldquo;Analyze This Page&rdquo;.
            </p>
          </div>

          <form onSubmit={handleValidate} className="space-y-3">
            <label htmlFor="autofill-url" className="block text-sm font-medium text-[#111827]">
              Application Website URL
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <Input
                id="autofill-url"
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://portal.university.edu/apply"
                required
              />
              <Button type="submit" disabled={validating} className="shrink-0">
                {validating ? 'Checking...' : 'Check URL'}
              </Button>
            </div>
          </form>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-sm text-[#DC2626]"
            >
              <ShieldAlert className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {validated && (
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Globe className="h-4 w-4 text-[#2563EB]" />
                  <span className="text-sm font-medium text-[#111827]">
                    Destination Domain: <strong>{validated.origin}</strong>
                  </span>
                </div>
                <Badge variant={validated.isInsecureHttp ? 'warning' : 'success'}>
                  {validated.isInsecureHttp ? 'Plain HTTP (Unencrypted)' : 'HTTPS'}
                </Badge>
              </div>

              {validated.isInsecureHttp && (
                <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-3.5 space-y-2 text-xs text-[#92400E]">
                  <p className="font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    Warning: Unencrypted HTTP Website
                  </p>
                  <p>
                    This website does not use HTTPS encryption. Any personal details
                    entered on this page are transmitted in plain text.
                  </p>
                  <label className="flex items-center gap-2 cursor-pointer font-medium">
                    <input
                      type="checkbox"
                      checked={confirmInsecureHttp}
                      onChange={(e) => setConfirmInsecureHttp(e.target.checked)}
                      className="h-4 w-4 rounded border-[#CBD5E1]"
                    />
                    I understand the risk and still want to open this HTTP page.
                  </label>
                </div>
              )}

              <Button
                type="button"
                onClick={handleOpenNewTab}
                disabled={validated.isInsecureHttp && !confirmInsecureHttp}
              >
                <ExternalLink className="h-4 w-4" />
                Open Application in New Tab
              </Button>
            </div>
          )}

          {openedInNewTab && (
            <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-5 space-y-3 text-sm text-[#166534]">
              <h2 className="font-semibold flex items-center gap-2">
                <Puzzle className="h-4 w-4" />
                Next Steps in the New Tab
              </h2>
              <ol className="list-decimal list-inside space-y-1.5 text-xs leading-relaxed">
                <li>
                  Log in to the application website and complete any CAPTCHA or OTP
                  personally.
                </li>
                <li>
                  Click the <strong>FixMyForm Assistant</strong> Chrome extension icon and
                  choose <strong>Analyze This Page</strong>.
                </li>
                <li>
                  Review the proposed fields and documents on the FixMyForm Review screen
                  before approving autofill.
                </li>
                <li>
                  Review the filled form on the website and click Submit personally when
                  ready.
                </li>
              </ol>
              <p className="text-xs pt-1">
                Need to pair your extension first?{' '}
                <Link to="/settings" className="font-semibold underline">
                  Go to Settings
                </Link>
              </p>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
