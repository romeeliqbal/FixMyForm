import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  FileUp,
  Globe2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

export function LandingPage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#111827] flex flex-col">
      {/* Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-xs">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 font-semibold text-lg">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#2563EB] text-white font-bold">
              F
            </span>
            <span>FixMyForm</span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#64748B]">
            <a href="#how-it-works" className="hover:text-[#111827]">
              How It Works
            </a>
            <a href="#benefits" className="hover:text-[#111827]">
              Benefits
            </a>
            <a href="#impact" className="hover:text-[#111827]">
              Who It Helps
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <Button variant="ghost" asChild>
              <Link to="/login">Sign in</Link>
            </Button>
            <Button asChild>
              <Link to="/signup">Get Started</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 py-16 lg:py-24">
        <div className="max-w-3xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-1 text-xs font-medium text-[#1D4ED8]">
            <Sparkles className="h-3.5 w-3.5" />
            AI-Powered Form Understanding in English & Urdu
          </div>

          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-[#111827] leading-tight">
            Complicated forms. Made simple.
          </h1>

          <p className="text-lg text-[#64748B] leading-relaxed">
            Understand application forms, get clear explanations, and complete every
            section with confidence.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Button size="lg" asChild className="w-full sm:w-auto">
              <Link to="/signup">
                Get Started
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button size="lg" variant="secondary" asChild className="w-full sm:w-auto">
              <a href="#how-it-works">See How It Works</a>
            </Button>
          </div>
        </div>

        {/* Upload-focused CTA Card */}
        <div className="mt-14 max-w-4xl mx-auto rounded-2xl border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-xs">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-2 text-center md:text-left">
              <h2 className="text-xl font-semibold text-[#111827]">
                Have a scholarship or university form ready?
              </h2>
              <p className="text-sm text-[#64748B]">
                Upload a PDF or photo of your form. FixMyForm extracts every question,
                explains confusing terms in English or Urdu, and checks for missing
                documents.
              </p>
            </div>
            <Button size="lg" asChild className="shrink-0">
              <Link to="/dashboard">
                <FileUp className="h-4 w-4" />
                Upload a Form
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="border-t border-[#E2E8F0] bg-white py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <h2 className="text-2xl sm:text-3xl font-bold text-[#111827]">
              How FixMyForm works
            </h2>
            <p className="text-sm text-[#64748B]">
              AI explains; you decide. Every field and answer stays under your control.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {[
              {
                step: '1',
                title: 'Upload your form',
                desc: 'Upload any official PDF or clear photo (JPG, PNG) of a scholarship, admission, or financial aid form.',
              },
              {
                step: '2',
                title: 'Understand every question',
                desc: 'Gemini reads the form, preserves original labels, and explains confusing terminology in simple English or Urdu.',
              },
              {
                step: '3',
                title: 'Review & export draft',
                desc: 'Check missing fields, verify supporting documents, and download a completed PDF or structured answer draft.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-6 space-y-3"
              >
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#2563EB] text-white text-sm font-semibold">
                  {item.step}
                </span>
                <h3 className="text-base font-semibold text-[#111827]">{item.title}</h3>
                <p className="text-sm text-[#64748B] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Key Benefits */}
      <section id="benefits" className="py-16 mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid gap-6 md:grid-cols-3">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-2">
            <Globe2 className="h-6 w-6 text-[#2563EB]" />
            <h3 className="font-semibold text-[#111827]">English & Urdu Explanations</h3>
            <p className="text-sm text-[#64748B]">
              Switch any question explanation between simple English and right-to-left Urdu
              so nothing gets lost in translation.
            </p>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-2">
            <CheckCircle2 className="h-6 w-6 text-[#16A34A]" />
            <h3 className="font-semibold text-[#111827]">Transparent Readiness Check</h3>
            <p className="text-sm text-[#64748B]">
              Spot missing answers, invalid formats, and required supporting documents
              before you submit.
            </p>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-2">
            <ShieldCheck className="h-6 w-6 text-[#2563EB]" />
            <h3 className="font-semibold text-[#111827]">Private & Honest by Design</h3>
            <p className="text-sm text-[#64748B]">
              FixMyForm never invents personal information and never predicts admission
              outcomes. You review every single field.
            </p>
          </div>
        </div>
      </section>

      {/* Social Impact */}
      <section id="impact" className="border-t border-[#E2E8F0] bg-white py-14">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 text-center space-y-4">
          <FileCheck2 className="h-8 w-8 text-[#2563EB] mx-auto" />
          <h2 className="text-2xl font-bold text-[#111827]">
            Built for students and first-time applicants
          </h2>
          <p className="text-sm text-[#64748B] leading-relaxed">
            No student should miss a scholarship or university deadline because an official
            form used confusing legal or administrative jargon.
          </p>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#E2E8F0] bg-[#F8FAFC] py-8 mt-auto">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B]">
          <span>FixMyForm — Upload a form. Understand every question. Complete it confidently.</span>
          <span>Powered by Google Gemini API & Supabase</span>
        </div>
      </footer>
    </div>
  );
}
