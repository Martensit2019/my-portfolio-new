import type { leadStatuses, leadPriorities, leadSources } from './admin'
export type LeadStatus = typeof leadStatuses[number]
export type LeadPriority = typeof leadPriorities[number]
export type LeadSource = typeof leadSources[number]
export interface AdminSession { user: { id: string; login: string; role: string }; csrfToken: string }
export interface LeadRow { id: string; number: string; name: string; contact: string; preferredContactMethod: 'email' | 'phone' | 'telegram' | 'max'; serviceType: string; source: LeadSource; status: LeadStatus; priority: LeadPriority; createdAt: string; processingState: string; retentionUntil: string }
export interface LeadSearch { items: LeadRow[]; total: number; page: number; pageSize: number }
export interface LeadDetail extends LeadRow {
  updatedAt: string; formId: string; pagePath: string; message: string; projectType: string; legalBasis: string; legalEvidence: string; processingBlocked: boolean;
  utm: Record<string, string>; quiz: { questions: { title: string; answer: string }[]; recommendation: string } | null;
  consents: { version: string; status: string; acceptedAt: string; revokedAt: string | null; contentHash: string; documentContent: string }[];
  notes: { id: string; content: string; createdAt: string; updatedAt: string }[];
  history: { id: string; eventType: string; createdAt: string; changes: Record<string, string> }[];
}
export interface Dashboard { stats: { total: number; new: number; viewed: number; inDiscussion: number; accepted: number; week: number; month: number; expiring: number }; sources: { source: LeadSource; count: number }[]; notifications: { status: string; count: number }[]; latest: { id: string; number: string; createdAt: string; status: LeadStatus;priority:LeadPriority;name:string;source:LeadSource;serviceType:string }[];trend:{date:string;count:number}[];period:7|30|90;timeZone:string }
export interface PrivacyRequest { id: string; leadId: string | null;number?:number|null; requestType: 'access' | 'rectification' | 'withdrawal' | 'restriction' | 'erasure'; identityVerification: string; basisReview: string; otherBasis: boolean; status: 'open' | 'completed'; createdAt: string }
export interface PrivacyOverview { requests: PrivacyRequest[]; expiring: { id: string; number: number; retentionUntil: string; processingState: string; legalBasis: string }[]; pageSize: number; pages: { openPage: number; historyPage: number; retentionPage: number }; counts: { open: number; completed: number; expiring: number; expired: number } }
export interface NotificationOverview { mode: string;configured:boolean;counts:{status:string;count:number}[];lastProcessedAt:string|null; settings: { enabled: boolean }; items: { id: string; status: string; attempts: number; createdAt: string;updatedAt:string; nextAttemptAt: string; lastErrorCode: string | null }[] }
