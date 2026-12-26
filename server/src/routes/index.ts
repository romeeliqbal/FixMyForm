import express, { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { isGeminiConfigured, isSupabaseConfigured } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';
import { uploadMiddleware } from '../middleware/upload.js';
import {
  createApplication,
  deleteApplication,
  getApplication,
  listApplications,
} from '../controllers/applicationsController.js';
import {
  deleteDocument,
  getDocument,
  uploadDocument,
} from '../controllers/documentsController.js';
import {
  explainField,
  getApplicationFields,
  getApplicationRequirements,
  getJobStatus,
  startAnalysis,
} from '../controllers/analysisController.js';
import {
  getReadiness,
  updateAnswer,
  updateRequirementStatus,
  validateApplication,
} from '../controllers/answersController.js';
import { generateDraft, listExports } from '../controllers/exportsController.js';
import { getProfile, updateProfile } from '../controllers/profileController.js';
import {
  createEducationRecord,
  createEmploymentRecord,
  deleteEducationRecord,
  deleteEmploymentRecord,
  getVaultProfile,
  revealSensitiveFields,
  updateEducationRecord,
  updateEmploymentRecord,
  updateVaultProfile,
} from '../controllers/vaultController.js';
import {
  deleteVaultDocument,
  getVaultDocumentDownloadUrl,
  listVaultDocuments,
  replaceVaultDocumentFile,
  updateVaultDocument,
  uploadVaultDocument,
} from '../controllers/documentVaultController.js';
import { requireExtensionAuth, type ExtensionAuthRequest } from '../middleware/extensionAuth.js';
import {
  analyzeDetectedPage,
  approveAutofillSession,
  cancelAutofillSession,
  completeAutofillSession,
  deleteAutofillHistoryItem,
  getAutofillSession,
  getDashboardSummary,
  listAutofillHistory,
  validateTargetUrl,
} from '../controllers/autofillController.js';
import {
  createPairingCode,
  exchangePairingCode,
  getExtensionStatus,
  listPairings,
  revokePairing,
  unpairExtension,
} from '../controllers/extensionPairingController.js';

export const apiRouter = Router();

const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many AI requests. Please wait a minute and try again.',
    },
  },
});

// Public health check
apiRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'fixmyform-api',
    geminiConfigured: isGeminiConfigured(),
    supabaseConfigured: isSupabaseConfigured(),
    timestamp: new Date().toISOString(),
  });
});

// Extension token exchange & extension-authenticated routes
apiRouter.post('/extension/pair', aiRateLimiter, exchangePairingCode);
apiRouter.get('/extension/status', requireExtensionAuth, getExtensionStatus);
apiRouter.post('/extension/unpair', requireExtensionAuth, unpairExtension);

// Autofill page analysis & session lifecycle (accepts extension bearer token or web JWT)
const requireWebOrExtensionAuth = (
  req: ExtensionAuthRequest,
  res: express.Response,
  next: express.NextFunction
) => {
  const authHeader = req.headers.authorization ?? '';
  if (authHeader.startsWith('Bearer fmf_ext_')) {
    return requireExtensionAuth(req, res, next);
  }
  return requireAuth(req, res, next);
};

apiRouter.post('/autofill/analyze', aiRateLimiter, requireWebOrExtensionAuth, analyzeDetectedPage);
apiRouter.get('/autofill/sessions/:id', requireWebOrExtensionAuth, getAutofillSession);
apiRouter.post('/autofill/sessions/:id/approve', requireWebOrExtensionAuth, approveAutofillSession);
apiRouter.post('/autofill/sessions/:id/complete', requireWebOrExtensionAuth, completeAutofillSession);
apiRouter.post('/autofill/sessions/:id/cancel', requireWebOrExtensionAuth, cancelAutofillSession);

// Protected web routes (Supabase JWT)
apiRouter.use(requireAuth);

// Dashboard & Autofill URL / History (web auth)
apiRouter.get('/dashboard/summary', getDashboardSummary);
apiRouter.post('/autofill/validate-url', validateTargetUrl);
apiRouter.get('/autofill/history', listAutofillHistory);
apiRouter.delete('/autofill/history/:id', deleteAutofillHistoryItem);

// Extension pairing management (web user)
apiRouter.post('/extension/pair-code', createPairingCode);
apiRouter.get('/extension/pairings', listPairings);
apiRouter.post('/extension/revoke/:id', revokePairing);

// Profile
apiRouter.get('/profile', getProfile);
apiRouter.put('/profile', updateProfile);

// Personal Information Vault
apiRouter.get('/vault/profile', getVaultProfile);
apiRouter.put('/vault/profile', updateVaultProfile);
apiRouter.post('/vault/profile/reveal', revealSensitiveFields);
apiRouter.post('/vault/education', createEducationRecord);
apiRouter.put('/vault/education/:id', updateEducationRecord);
apiRouter.delete('/vault/education/:id', deleteEducationRecord);
apiRouter.post('/vault/experience', createEmploymentRecord);
apiRouter.put('/vault/experience/:id', updateEmploymentRecord);
apiRouter.delete('/vault/experience/:id', deleteEmploymentRecord);

// Document Vault
apiRouter.get('/vault/documents', listVaultDocuments);
apiRouter.post('/vault/documents', uploadMiddleware.single('file'), uploadVaultDocument);
apiRouter.put('/vault/documents/:id', updateVaultDocument);
apiRouter.post('/vault/documents/:id/replace', uploadMiddleware.single('file'), replaceVaultDocumentFile);
apiRouter.get('/vault/documents/:id/download', getVaultDocumentDownloadUrl);
apiRouter.delete('/vault/documents/:id', deleteVaultDocument);

// Applications
apiRouter.post('/applications', createApplication);
apiRouter.get('/applications', listApplications);
apiRouter.get('/applications/:id', getApplication);
apiRouter.delete('/applications/:id', deleteApplication);

// Documents
apiRouter.post('/documents/upload', uploadMiddleware.single('file'), uploadDocument);
apiRouter.get('/documents/:id', getDocument);
apiRouter.delete('/documents/:id', deleteDocument);

// Analysis & Jobs
apiRouter.post('/applications/:id/analyze', aiRateLimiter, startAnalysis);
apiRouter.get('/jobs/:jobId', getJobStatus);
apiRouter.get('/applications/:id/fields', getApplicationFields);
apiRouter.get('/applications/:id/requirements', getApplicationRequirements);
apiRouter.put('/applications/:id/requirements/:reqId', updateRequirementStatus);
apiRouter.post('/fields/explain', aiRateLimiter, explainField);

// Answers, Validation & Readiness
apiRouter.put('/applications/:id/answers/:fieldId', updateAnswer);
apiRouter.post('/applications/:id/validate', validateApplication);
apiRouter.get('/applications/:id/readiness', getReadiness);

// PDF Draft Generation & Exports
apiRouter.post('/applications/:id/generate', generateDraft);
apiRouter.get('/applications/:id/exports', listExports);
