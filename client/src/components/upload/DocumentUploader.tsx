import { useCallback, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { AlertCircle, FileUp, ShieldCheck } from 'lucide-react';
import {
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_MB,
} from '@fixmyform/shared';
import { uploadFileWithProgress, ApiError } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import type { DocumentRecord } from '@/types/app';

interface DocumentUploaderProps {
  applicationId: string;
  onUploaded: (result: { document: DocumentRecord; previewUrl: string }) => void;
}

export function DocumentUploader({ applicationId, onUploaded }: DocumentUploaderProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [consentGiven, setConsentGiven] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const onDrop = useCallback((acceptedFiles: File[], rejectedFiles: unknown[]) => {
    setError(null);
    if (Array.isArray(rejectedFiles) && rejectedFiles.length > 0) {
      setError(
        `Invalid file. Please upload a PDF, JPG, JPEG, or PNG under ${MAX_FILE_SIZE_MB} MB.`
      );
      return;
    }
    const file = acceptedFiles[0];
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.includes(file.type as (typeof ALLOWED_MIME_TYPES)[number])) {
      setError('Unsupported file type. Only PDF, JPG, JPEG, and PNG are allowed.');
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setError(`File is too large. Maximum size is ${MAX_FILE_SIZE_MB} MB.`);
      return;
    }
    setSelectedFile(file);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    multiple: false,
    maxSize: MAX_FILE_SIZE_BYTES,
    accept: {
      'application/pdf': ['.pdf'],
      'image/jpeg': ['.jpg', '.jpeg'],
      'image/png': ['.png'],
    },
  });

  const handleUpload = async () => {
    if (!selectedFile) return;
    if (!consentGiven) {
      setError('Please confirm the AI processing consent before uploading.');
      return;
    }

    setUploading(true);
    setProgress(0);
    setError(null);

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('applicationId', applicationId);

      const res = await uploadFileWithProgress<{
        document: DocumentRecord;
        previewUrl: string;
      }>('/documents/upload', formData, (pct) => setProgress(pct));

      onUploaded(res);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Failed to upload document. Please try again.';
      setError(message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-[#111827]">Upload Official Form</h2>
        <p className="text-sm text-[#64748B] mt-1">
          Upload a PDF or clear photo (JPG, JPEG, PNG) up to {MAX_FILE_SIZE_MB} MB.
        </p>
      </div>

      <div
        {...getRootProps()}
        className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer ${
          isDragActive
            ? 'border-[#2563EB] bg-[#EFF6FF]'
            : 'border-[#CBD5E1] hover:border-[#2563EB] bg-[#F8FAFC]'
        }`}
      >
        <input {...getInputProps()} aria-label="Upload form document" />
        <FileUp className="h-10 w-10 text-[#2563EB] mx-auto mb-3" />
        {selectedFile ? (
          <div className="space-y-1">
            <p className="text-sm font-medium text-[#111827]">{selectedFile.name}</p>
            <p className="text-xs text-[#64748B]">
              {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB — Click or drag to replace
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            <p className="text-sm font-medium text-[#111827]">
              Drag and drop your form here, or click to browse
            </p>
            <p className="text-xs text-[#64748B]">
              Supports multi-page PDFs and scanned form images
            </p>
          </div>
        )}
      </div>

      <label className="flex items-start gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-sm cursor-pointer">
        <input
          type="checkbox"
          checked={consentGiven}
          onChange={(e) => setConsentGiven(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#2563EB] focus:ring-[#2563EB]"
        />
        <span className="text-[#475569] leading-relaxed">
          <ShieldCheck className="inline h-4 w-4 text-[#2563EB] mr-1 -mt-0.5" />
          I understand that this document will be stored privately and analyzed by Google
          Gemini AI to extract form questions and explanations. I will review all extracted
          information before final use.
        </span>
      </label>

      {uploading && (
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs text-[#64748B]">
            <span>Uploading document...</span>
            <span>{progress}%</span>
          </div>
          <Progress value={progress} />
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-sm text-[#DC2626]"
        >
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex justify-end">
        <Button
          type="button"
          onClick={handleUpload}
          disabled={!selectedFile || uploading}
          size="lg"
        >
          {uploading ? 'Uploading...' : 'Upload & Continue'}
        </Button>
      </div>
    </div>
  );
}
