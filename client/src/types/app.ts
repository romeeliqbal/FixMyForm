import type {
  ApplicationStatus,
  ExtractedDeadline,
  ExtractedField,
  ExtractedRequirement,
  FormSection,
  JobStage,
} from '@fixmyform/shared';

export interface ApplicationRecord {
  id: string;
  user_id: string;
  title: string;
  document_type: string | null;
  status: ApplicationStatus;
  completeness_percentage: number;
  summary: string | null;
  sections: FormSection[];
  deadlines: ExtractedDeadline[];
  warnings: string[];
  created_at: string;
  updated_at: string;
}

export interface DocumentRecord {
  id: string;
  application_id: string;
  user_id: string;
  original_filename: string;
  storage_path: string;
  mime_type: string;
  file_size: number;
  page_count: number;
  document_kind: string;
  processing_status: 'uploaded' | 'processing' | 'analyzed' | 'failed';
  created_at: string;
}

export interface AnalysisJobRecord {
  id: string;
  application_id: string;
  document_id: string;
  status: JobStage;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface ExportRecord {
  id: string;
  application_id: string;
  export_type: 'filled_pdf' | 'answer_document';
  filename: string;
  created_at: string;
  downloadUrl: string | null;
}

export type WorkspaceField = ExtractedField & { fieldKey?: string };
export type WorkspaceRequirement = ExtractedRequirement;
