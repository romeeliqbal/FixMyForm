import { useCallback, useRef, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Download,
  Edit3,
  Eye,
  FileUp,
  FolderOpen,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_MB,
  VAULT_DOCUMENT_CATEGORIES,
  VAULT_DOCUMENT_CATEGORY_LABELS,
  type VaultDocumentCategory,
} from '@fixmyform/shared';
import { apiRequest, ApiError, uploadFileWithProgress } from '@/services/api';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { DocumentPreview } from '@/components/document/DocumentPreview';
import { toast } from 'sonner';

interface VaultDocumentRecord {
  id: string;
  category: VaultDocumentCategory;
  title: string;
  original_filename: string;
  mime_type: string;
  file_size: number;
  metadata: {
    issuer?: string;
    issueDate?: string;
    notes?: string;
  };
  previewUrl: string | null;
  created_at: string;
  updated_at: string;
}

export function DocumentVaultPage() {
  const queryClient = useQueryClient();
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [replacingDocId, setReplacingDocId] = useState<string | null>(null);

  // Upload form state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [category, setCategory] = useState<VaultDocumentCategory>('cv');
  const [title, setTitle] = useState('');
  const [issuer, setIssuer] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);

  // Preview / Edit modal state
  const [previewDoc, setPreviewDoc] = useState<VaultDocumentRecord | null>(null);
  const [editingDoc, setEditingDoc] = useState<VaultDocumentRecord | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<VaultDocumentCategory>('other');
  const [editIssuer, setEditIssuer] = useState('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['vault-documents'],
    queryFn: () =>
      apiRequest<{ documents: VaultDocumentRecord[] }>('/vault/documents'),
  });

  const onDrop = useCallback((acceptedFiles: File[], rejected: unknown[]) => {
    if (Array.isArray(rejected) && rejected.length > 0) {
      toast.error(
        `Invalid file. Upload PDF, JPG, JPEG, or PNG up to ${MAX_FILE_SIZE_MB} MB.`
      );
      return;
    }
    const file = acceptedFiles[0];
    if (!file) return;
    if (!ALLOWED_MIME_TYPES.includes(file.type as (typeof ALLOWED_MIME_TYPES)[number])) {
      toast.error('Unsupported file type. Only PDF, JPG, JPEG, and PNG are allowed.');
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      toast.error(`File exceeds ${MAX_FILE_SIZE_MB} MB.`);
      return;
    }
    setSelectedFile(file);
    if (!title) {
      setTitle(file.name.replace(/\.[^/.]+$/, ''));
    }
  }, [title]);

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
    setUploading(true);
    setUploadPct(0);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('category', category);
      formData.append('title', title.trim() || selectedFile.name);
      formData.append(
        'metadata',
        JSON.stringify({
          ...(issuer.trim() ? { issuer: issuer.trim() } : {}),
          ...(issueDate.trim() ? { issueDate: issueDate.trim() } : {}),
        })
      );

      await uploadFileWithProgress('/vault/documents', formData, setUploadPct);
      setSelectedFile(null);
      setTitle('');
      setIssuer('');
      setIssueDate('');
      queryClient.invalidateQueries({ queryKey: ['vault-documents'] });
      toast.success('Document added to your vault.');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to upload document.');
    } finally {
      setUploading(false);
    }
  };

  const updateMutation = useMutation({
    mutationFn: () => {
      if (!editingDoc) throw new Error('No document selected');
      return apiRequest(`/vault/documents/${editingDoc.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: editTitle.trim(),
          category: editCategory,
          metadata: {
            ...editingDoc.metadata,
            issuer: editIssuer.trim() || undefined,
          },
        }),
      });
    },
    onSuccess: () => {
      setEditingDoc(null);
      queryClient.invalidateQueries({ queryKey: ['vault-documents'] });
      toast.success('Document updated.');
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Failed to update document.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/vault/documents/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vault-documents'] });
      toast.success('Document deleted.');
    },
    onError: () => {
      toast.error('Failed to delete document.');
    },
  });

  const handleReplaceFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !replacingDocId) return;

    try {
      const formData = new FormData();
      formData.append('file', file);
      await uploadFileWithProgress(
        `/vault/documents/${replacingDocId}/replace`,
        formData,
        () => {}
      );
      queryClient.invalidateQueries({ queryKey: ['vault-documents'] });
      toast.success('Document file replaced.');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to replace file.');
    } finally {
      setReplacingDocId(null);
    }
  };

  const handleDownload = async (doc: VaultDocumentRecord) => {
    try {
      const res = await apiRequest<{ signedUrl: string }>(
        `/vault/documents/${doc.id}/download`
      );
      window.open(res.signedUrl, '_blank', 'noopener,noreferrer');
    } catch {
      toast.error('Failed to generate secure download link.');
    }
  };

  const documents = data?.documents ?? [];

  return (
    <AppShell title="My Documents">
      <div className="mx-auto max-w-5xl p-4 sm:p-6 lg:p-8 space-y-6">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
          <div>
            <h1 className="text-xl font-bold text-[#111827]">Document Vault</h1>
            <p className="text-xs text-[#64748B] mt-1">
              Store your documents privately once and attach them to approved autofill
              sessions. Only category and metadata are used for matching—file contents are
              never sent to Gemini.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#475569]">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as VaultDocumentCategory)}
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#111827]"
              >
                {VAULT_DOCUMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {VAULT_DOCUMENT_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#475569]">Document Title</label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., BSCS Official Transcript"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#475569]">
                Issuer / Institution (Optional)
              </label>
              <Input
                value={issuer}
                onChange={(e) => setIssuer(e.target.value)}
                placeholder="e.g., NUST / NADRA"
              />
            </div>
          </div>

          <div
            {...getRootProps()}
            className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors cursor-pointer ${
              isDragActive
                ? 'border-[#2563EB] bg-[#EFF6FF]'
                : 'border-[#CBD5E1] hover:border-[#2563EB] bg-[#F8FAFC]'
            }`}
          >
            <input {...getInputProps()} aria-label="Upload vault document" />
            <FileUp className="h-8 w-8 text-[#2563EB] mx-auto mb-2" />
            {selectedFile ? (
              <p className="text-sm font-medium text-[#111827]">
                {selectedFile.name} ({(selectedFile.size / (1024 * 1024)).toFixed(2)} MB)
              </p>
            ) : (
              <p className="text-sm text-[#64748B]">
                Drag and drop a PDF, JPG, JPEG, or PNG (max {MAX_FILE_SIZE_MB} MB), or click
                to browse
              </p>
            )}
          </div>

          {uploading && <Progress value={uploadPct} />}

          <div className="flex justify-end">
            <Button
              type="button"
              onClick={handleUpload}
              disabled={!selectedFile || uploading}
            >
              {uploading ? 'Uploading...' : 'Upload to Vault'}
            </Button>
          </div>
        </div>

        {/* Hidden input for Replace action */}
        <input
          ref={replaceInputRef}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png"
          className="hidden"
          onChange={handleReplaceFileChange}
        />

        {/* Stored Documents List */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#111827]">
            Saved Documents ({documents.length})
          </h2>

          {isLoading && <p className="text-sm text-[#64748B]">Loading documents...</p>}
          {error && (
            <p className="text-sm text-[#DC2626]">
              Could not load vault documents. Ensure database migrations are applied.
            </p>
          )}

          {!isLoading && !error && documents.length === 0 && (
            <div className="py-10 text-center space-y-2">
              <FolderOpen className="h-9 w-9 text-[#94A3B8] mx-auto" />
              <p className="text-sm text-[#64748B]">No documents in your vault yet.</p>
            </div>
          )}

          <div className="divide-y divide-[#F1F5F9]">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#111827]">
                      {doc.title}
                    </span>
                    <Badge variant="default">
                      {VAULT_DOCUMENT_CATEGORY_LABELS[doc.category] ?? doc.category}
                    </Badge>
                  </div>
                  <p className="text-xs text-[#64748B]">
                    {doc.original_filename} • {(doc.file_size / 1024).toFixed(1)} KB
                    {doc.metadata?.issuer ? ` • Issuer: ${doc.metadata.issuer}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {doc.previewUrl && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setPreviewDoc(doc)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Preview
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditingDoc(doc);
                      setEditTitle(doc.title);
                      setEditCategory(doc.category);
                      setEditIssuer(doc.metadata?.issuer ?? '');
                    }}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Rename
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setReplacingDocId(doc.id);
                      replaceInputRef.current?.click();
                    }}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Replace
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleDownload(doc)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      if (window.confirm(`Delete "${doc.title}" permanently?`)) {
                        deleteMutation.mutate(doc.id);
                      }
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[#DC2626]" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Preview Modal */}
      {previewDoc && previewDoc.previewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[90vh] bg-white rounded-xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#E2E8F0]">
              <span className="font-semibold text-sm text-[#111827]">
                {previewDoc.title}
              </span>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="p-1 rounded-md hover:bg-[#F1F5F9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 overflow-auto">
              <DocumentPreview
                previewUrl={previewDoc.previewUrl}
                mimeType={previewDoc.mime_type}
                filename={previewDoc.original_filename}
              />
            </div>
          </div>
        </div>
      )}

      {/* Rename / Edit Modal */}
      {editingDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setEditingDoc(null)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white p-6 space-y-4 border border-[#E2E8F0]"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-semibold text-[#111827]">Edit Document Details</h3>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#475569]">Title</label>
                <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#475569]">Category</label>
                <select
                  value={editCategory}
                  onChange={(e) =>
                    setEditCategory(e.target.value as VaultDocumentCategory)
                  }
                  className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm"
                >
                  {VAULT_DOCUMENT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {VAULT_DOCUMENT_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#475569]">Issuer</label>
                <Input value={editIssuer} onChange={(e) => setEditIssuer(e.target.value)} />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditingDoc(null)}>
                Cancel
              </Button>
              <Button
                onClick={() => updateMutation.mutate()}
                disabled={!editTitle.trim() || updateMutation.isPending}
              >
                Save Changes
              </Button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
