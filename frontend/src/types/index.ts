export const APPLICATION_STATUSES = [
  "Applied",
  "Shortlisted",
  "Interview Scheduled",
  "Offered",
  "Rejected",
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export interface User {
  id: string;
  fullName: string;
  email: string;
  universityOrTitle: string;
  targetRole: string;
  location: string;
  avatarInitials: string;
  emailVerified?: boolean;
  createdAt: string;
}

export interface AuthSession {
  user: User;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput {
  fullName: string;
  email: string;
  password: string;
  universityOrTitle?: string;
  targetRole?: string;
}

export interface ProfileUpdateInput {
  fullName: string;
  email: string;
  universityOrTitle: string;
  targetRole: string;
  location: string;
}

export interface ApplicationTimelineEvent {
  id: string;
  applicationId: string;
  title: string;
  description: string;
  status?: ApplicationStatus;
  source: "manual" | "ai_email" | "system";
  occurredAt: string;
}

export interface RelatedEmail {
  id: string;
  applicationId: string;
  from: string;
  subject: string;
  snippet: string;
  receivedAt: string;
  detectedStatus?: ApplicationStatus;
  confidenceScore?: number;
  gmailMessageId?: string | null;
  gmailThreadId?: string | null;
  rfc822MessageId?: string | null;
  gmailThreadVerified?: boolean;
}

export interface Application {
  id: string;
  company: string;
  role: string;
  location: string;
  workMode: "Remote" | "Hybrid" | "On-site";
  status: ApplicationStatus;
  appliedDate: string;
  updatedAt: string;
  salaryRange?: string;
  jobUrl?: string;
  recruiterName?: string;
  recruiterEmail?: string;
  source?: string;
  gmailMessageId?: string | null;
  gmailThreadId?: string | null;
  rfc822MessageId?: string | null;
  gmailThreadVerified?: boolean;
  notes: string;
  timeline: ApplicationTimelineEvent[];
  relatedEmails: RelatedEmail[];
}

export interface CreateApplicationInput {
  company: string;
  role: string;
  location: string;
  workMode: "Remote" | "Hybrid" | "On-site";
  status: ApplicationStatus;
  appliedDate: string;
  salaryRange?: string;
  jobUrl?: string;
  recruiterName?: string;
  recruiterEmail?: string;
  notes?: string;
}

export type UpdateApplicationInput = Partial<CreateApplicationInput>;

export interface Interview {
  id: string;
  applicationId: string;
  company: string;
  role: string;
  round: string;
  scheduledAt: string;
  durationMinutes: number;
  format: "Video Call" | "Phone Screen" | "On-site";
  meetingLink?: string;
  interviewer?: string;
  locationOrPlatform: string;
  notes?: string;
  status: "upcoming" | "completed" | "cancelled";
  gmailMessageId?: string | null;
  gmailThreadId?: string | null;
  rfc822MessageId?: string | null;
  gmailThreadVerified?: boolean;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: "interview" | "ai_update" | "reminder" | "system";
  read: boolean;
  createdAt: string;
  linkTo?: string;
  gmailMessageId?: string | null;
  gmailThreadId?: string | null;
  rfc822MessageId?: string | null;
  gmailThreadVerified?: boolean;
}

export type EmailReviewDecision = "pending" | "confirmed" | "edited" | "rejected";

export interface EmailDetection {
  id: string;
  applicationId?: string;
  company: string;
  role: string;
  senderEmail: string;
  subject: string;
  snippet: string;
  receivedAt: string;
  currentStatus?: ApplicationStatus;
  detectedStatus: ApplicationStatus;
  confidenceScore: number; // 0 to 1
  extractedInterviewAt?: string;
  aiSummary: string;
  decision: EmailReviewDecision;
  gmailMessageId?: string | null;
  gmailThreadId?: string | null;
  rfc822MessageId?: string | null;
  gmailThreadVerified?: boolean;
}

export interface ActivityItem {
  id: string;
  title: string;
  description: string;
  timestamp: string;
  type: "status_change" | "application_added" | "interview" | "email_detected";
  applicationId?: string;
}

export interface DashboardSummary {
  totalApplications: number;
  countsByStatus: Record<ApplicationStatus, number>;
  upcomingInterviews: Interview[];
  recentActivity: ActivityItem[];
  pendingEmailReviews: number;
  newJobOpeningsCount?: number;
  gmailHealth?: GmailConnection | null;
}

export interface GmailConnection {
  connected: boolean;
  connectionStatus?: "connected" | "needs_reconnect" | "revoked" | "disconnected";
  email: string | null;
  previousEmail?: string | null;
  scopes?: string | null;
  lastSyncedAt: string | null;
  autoScanEnabled: boolean;
  privacyConsentedAt?: string | null;
  backfillStatus?:
    | "not_started"
    | "running"
    | "paused_rate_limit"
    | "completed"
    | "failed"
    | "needs_reconnect";
  backfillTotalEstimate?: number;
  backfillScannedCount?: number;
  backfillFoundCount?: number;
  backfillStartedAt?: string | null;
  backfillCompletedAt?: string | null;
  backfillLastHeartbeat?: string | null;
  rateLimitResetAt?: string | null;
  lastErrorCode?: string | null;
  lastError?: string | null;
}

export type JobOpeningSource = "linkedin" | "naukri" | "unstop" | "other";
export type JobOpeningStatus = "new" | "saved" | "dismissed" | "applied";

export interface JobOpening {
  id: string;
  source: JobOpeningSource;
  title: string;
  company: string;
  location?: string | null;
  applyUrl: string;
  postedAt?: string | null;
  deadlineAt?: string | null;
  confidenceScore: number;
  status: JobOpeningStatus;
  applicationId?: string | null;
  gmailMessageId?: string | null;
  gmailThreadId?: string | null;
  rfc822MessageId?: string | null;
  gmailThreadVerified?: boolean;
  createdAt: string;
}

export interface DataDeletionResult {
  disconnected: boolean;
  deletedProcessedEmails: number;
  deletedDetections: number;
  deletedJobOpenings: number;
  deletedGmailApplications: number;
  deletedNotifications: number;
}
