import type {
  ActivityItem,
  Application,
  EmailDetection,
  GmailConnection,
  Interview,
  NotificationItem,
  User,
} from "@/types";

export interface MockDatabase {
  users: Array<User & { password: string }>;
  activeUserId: string | null;
  applications: Application[];
  interviews: Interview[];
  notifications: NotificationItem[];
  emailDetections: EmailDetection[];
  activities: ActivityItem[];
  gmail: GmailConnection;
}

const STORAGE_KEY = "smarthire_mock_db_v1";

function createInitialDb(): MockDatabase {
  const defaultUser: User & { password: string } = {
    id: "usr-1",
    fullName: "Maya Lin",
    email: "maya.lin@university.edu",
    password: "Password123!",
    universityOrTitle: "B.S. Computer Science ’27",
    targetRole: "Frontend / Full-Stack Intern & New Grad",
    location: "San Francisco, CA",
    avatarInitials: "ML",
    createdAt: "2026-10-01T09:00:00Z",
  };

  const applications: Application[] = [
    {
      id: "app-1",
      company: "Linear",
      role: "Frontend Engineering Intern",
      location: "San Francisco, CA",
      workMode: "Hybrid",
      status: "Interview Scheduled",
      appliedDate: "2026-11-28",
      updatedAt: "2026-12-16T14:30:00Z",
      salaryRange: "$55/hr",
      jobUrl: "https://linear.app/careers",
      recruiterName: "Claire Moreau",
      recruiterEmail: "claire@linear.app",
      notes:
        "Completed take-home UI polish challenge. Review keyboard-first accessibility patterns and React performance profiling before the technical screen.",
      timeline: [
        {
          id: "tl-1",
          applicationId: "app-1",
          title: "Application submitted",
          description: "Applied via Linear careers portal with portfolio & GitHub.",
          status: "Applied",
          source: "manual",
          occurredAt: "2026-11-28T10:15:00Z",
        },
        {
          id: "tl-2",
          applicationId: "app-1",
          title: "Shortlisted for take-home",
          description: "AI detected recruiter invitation email for UI engineering challenge.",
          status: "Shortlisted",
          source: "ai_email",
          occurredAt: "2026-12-06T16:40:00Z",
        },
        {
          id: "tl-3",
          applicationId: "app-1",
          title: "Technical interview scheduled",
          description: "60-minute live React + TypeScript pairing session booked.",
          status: "Interview Scheduled",
          source: "ai_email",
          occurredAt: "2026-12-16T14:30:00Z",
        },
      ],
      relatedEmails: [
        {
          id: "em-1",
          applicationId: "app-1",
          from: "claire@linear.app",
          subject: "Linear — Technical Screen Invitation",
          snippet:
            "Hi Maya, the team loved your take-home submission! We'd like to schedule a 60-min technical pairing interview...",
          receivedAt: "2026-12-16T14:25:00Z",
          detectedStatus: "Interview Scheduled",
          confidenceScore: 0.96,
        },
      ],
    },
    {
      id: "app-2",
      company: "Stripe",
      role: "Software Engineer, University Grad",
      location: "Seattle, WA",
      workMode: "Hybrid",
      status: "Shortlisted",
      appliedDate: "2026-12-02",
      updatedAt: "2026-12-15T11:10:00Z",
      salaryRange: "$145k – $162k",
      jobUrl: "https://stripe.com/jobs",
      recruiterName: "Devon Patel",
      recruiterEmail: "dpatel@stripe.com",
      notes: "Passed HackerRank OA (all test cases). Waiting for recruiter screen slots.",
      timeline: [
        {
          id: "tl-4",
          applicationId: "app-2",
          title: "Application submitted",
          description: "Submitted university grad application with referral.",
          status: "Applied",
          source: "manual",
          occurredAt: "2026-12-02T09:00:00Z",
        },
        {
          id: "tl-5",
          applicationId: "app-2",
          title: "Shortlisted after OA",
          description: "Recruiter confirmed advancement to hiring manager review.",
          status: "Shortlisted",
          source: "ai_email",
          occurredAt: "2026-12-15T11:10:00Z",
        },
      ],
      relatedEmails: [
        {
          id: "em-2",
          applicationId: "app-2",
          from: "dpatel@stripe.com",
          subject: "Next steps for your Stripe application",
          snippet:
            "Great job on the online assessment, Maya. Your profile has been shortlisted by our University Recruiting team...",
          receivedAt: "2026-12-15T11:05:00Z",
          detectedStatus: "Shortlisted",
          confidenceScore: 0.92,
        },
      ],
    },
    {
      id: "app-3",
      company: "Vercel",
      role: "Product Engineer (DX)",
      location: "Remote",
      workMode: "Remote",
      status: "Offered",
      appliedDate: "2026-11-10",
      updatedAt: "2026-12-14T18:00:00Z",
      salaryRange: "$150k + equity",
      jobUrl: "https://vercel.com/careers",
      recruiterName: "Hannah Brooks",
      recruiterEmail: "hannah@vercel.com",
      notes: "Verbal offer received! Written offer packet arrives this Friday. Deadline Dec 28.",
      timeline: [
        {
          id: "tl-6",
          applicationId: "app-3",
          title: "Application submitted",
          description: "Applied directly on Vercel job board.",
          status: "Applied",
          source: "manual",
          occurredAt: "2026-11-10T13:20:00Z",
        },
        {
          id: "tl-7",
          applicationId: "app-3",
          title: "Final round completed",
          description: "Architecture & culture chat with engineering leads.",
          status: "Interview Scheduled",
          source: "manual",
          occurredAt: "2026-12-08T17:00:00Z",
        },
        {
          id: "tl-8",
          applicationId: "app-3",
          title: "Offer received",
          description: "Received offer letter details via email.",
          status: "Offered",
          source: "ai_email",
          occurredAt: "2026-12-14T18:00:00Z",
        },
      ],
      relatedEmails: [
        {
          id: "em-3",
          applicationId: "app-3",
          from: "hannah@vercel.com",
          subject: "Welcome to Vercel — Formal Offer Details",
          snippet:
            "Congratulations Maya! We are thrilled to extend a formal offer for the Product Engineer (DX) role...",
          receivedAt: "2026-12-14T17:55:00Z",
          detectedStatus: "Offered",
          confidenceScore: 0.99,
        },
      ],
    },
    {
      id: "app-4",
      company: "Figma",
      role: "Software Engineer Intern — Design Systems",
      location: "San Francisco, CA",
      workMode: "Hybrid",
      status: "Interview Scheduled",
      appliedDate: "2026-11-24",
      updatedAt: "2026-12-12T10:00:00Z",
      salaryRange: "$58/hr",
      jobUrl: "https://figma.com/careers",
      recruiterName: "Lucas Chen",
      recruiterEmail: "lchen@figma.com",
      notes: "Prepare ARIA combobox & keyboard navigation walkthrough.",
      timeline: [
        {
          id: "tl-9",
          applicationId: "app-4",
          title: "Application submitted",
          description: "Applied through university career fair link.",
          status: "Applied",
          source: "manual",
          occurredAt: "2026-11-24T12:00:00Z",
        },
        {
          id: "tl-10",
          applicationId: "app-4",
          title: "Recruiter phone screen scheduled",
          description: "30-minute intro chat scheduled.",
          status: "Interview Scheduled",
          source: "ai_email",
          occurredAt: "2026-12-12T10:00:00Z",
        },
      ],
      relatedEmails: [],
    },
    {
      id: "app-5",
      company: "Notion",
      role: "Full-Stack Engineer, Early Career",
      location: "New York, NY",
      workMode: "Hybrid",
      status: "Applied",
      appliedDate: "2026-12-13",
      updatedAt: "2026-12-13T15:45:00Z",
      salaryRange: "$140k – $155k",
      jobUrl: "https://notion.so/careers",
      notes: "Tailored resume highlighting collaborative editor side project.",
      timeline: [
        {
          id: "tl-11",
          applicationId: "app-5",
          title: "Application submitted",
          description: "Application confirmed via Greenhouse.",
          status: "Applied",
          source: "ai_email",
          occurredAt: "2026-12-13T15:45:00Z",
        },
      ],
      relatedEmails: [],
    },
    {
      id: "app-6",
      company: "Datadog",
      role: "Frontend Engineer I",
      location: "Boston, MA",
      workMode: "On-site",
      status: "Rejected",
      appliedDate: "2026-11-03",
      updatedAt: "2026-12-04T09:15:00Z",
      salaryRange: "$132k",
      jobUrl: "https://careers.datadoghq.com",
      notes: "Good practice on data visualization questions; reapply in 6 months.",
      timeline: [
        {
          id: "tl-12",
          applicationId: "app-6",
          title: "Application submitted",
          description: "Submitted online.",
          status: "Applied",
          source: "manual",
          occurredAt: "2026-11-03T08:30:00Z",
        },
        {
          id: "tl-13",
          applicationId: "app-6",
          title: "Application closed",
          description: "Not moving forward after technical screen.",
          status: "Rejected",
          source: "ai_email",
          occurredAt: "2026-12-04T09:15:00Z",
        },
      ],
      relatedEmails: [],
    },
    {
      id: "app-7",
      company: "Raycast",
      role: "Web Platform Engineer",
      location: "Remote",
      workMode: "Remote",
      status: "Applied",
      appliedDate: "2026-12-16",
      updatedAt: "2026-12-16T20:10:00Z",
      salaryRange: "$135k – $150k",
      jobUrl: "https://raycast.com/jobs",
      notes: "Included link to Raycast extension I built last semester.",
      timeline: [
        {
          id: "tl-14",
          applicationId: "app-7",
          title: "Application submitted",
          description: "Sent portfolio and extension demo.",
          status: "Applied",
          source: "manual",
          occurredAt: "2026-12-16T20:10:00Z",
        },
      ],
      relatedEmails: [],
    },
  ];

  const interviews: Interview[] = [
    {
      id: "int-1",
      applicationId: "app-1",
      company: "Linear",
      role: "Frontend Engineering Intern",
      round: "Technical Pairing Screen",
      scheduledAt: "2026-12-19T15:00:00Z",
      durationMinutes: 60,
      format: "Video Call",
      meetingLink: "https://meet.google.com/abc-defg-hij",
      interviewer: "Jonas Lindqvist (Staff Frontend)",
      locationOrPlatform: "Google Meet",
      notes: "Focus on state management, keyboard shortcuts, and accessible dialogs.",
      status: "upcoming",
    },
    {
      id: "int-2",
      applicationId: "app-4",
      company: "Figma",
      role: "Software Engineer Intern — Design Systems",
      round: "Recruiter Intro & Portfolio Chat",
      scheduledAt: "2026-12-22T17:30:00Z",
      durationMinutes: 30,
      format: "Phone Screen",
      interviewer: "Lucas Chen (University Recruiting)",
      locationOrPlatform: "Zoom",
      notes: "Walk through component token system & accessibility testing.",
      status: "upcoming",
    },
    {
      id: "int-3",
      applicationId: "app-3",
      company: "Vercel",
      role: "Product Engineer (DX)",
      round: "Final Architecture Panel",
      scheduledAt: "2026-12-08T17:00:00Z",
      durationMinutes: 45,
      format: "Video Call",
      interviewer: "Samira Rao & Alex Kim",
      locationOrPlatform: "Zoom",
      notes: "Completed — resulted in formal offer!",
      status: "completed",
    },
    {
      id: "int-4",
      applicationId: "app-6",
      company: "Datadog",
      role: "Frontend Engineer I",
      round: "Live Coding Screen",
      scheduledAt: "2026-11-29T16:00:00Z",
      durationMinutes: 60,
      format: "Video Call",
      interviewer: "Marcus Vance",
      locationOrPlatform: "CoderPad",
      notes: "Time-series chart rendering discussion.",
      status: "completed",
    },
  ];

  const notifications: NotificationItem[] = [
    {
      id: "not-1",
      title: "AI detected an interview update",
      message: "Linear scheduled your Technical Pairing Screen for Dec 19 at 3:00 PM UTC.",
      category: "ai_update",
      read: false,
      createdAt: "2026-12-17T15:30:00Z",
      linkTo: "/email-review",
    },
    {
      id: "not-2",
      title: "Upcoming interview in 2 days",
      message: "Prepare for Linear — Frontend Engineering Intern technical screen.",
      category: "interview",
      read: false,
      createdAt: "2026-12-17T10:00:00Z",
      linkTo: "/interviews",
    },
    {
      id: "not-3",
      title: "New AI status suggestion",
      message: "Notion recruiter email classified as Shortlisted (87% confidence). Review needed.",
      category: "ai_update",
      read: false,
      createdAt: "2026-12-16T21:15:00Z",
      linkTo: "/email-review",
    },
    {
      id: "not-4",
      title: "Offer milestone recorded",
      message: "Vercel status updated to Offered based on confirmation email.",
      category: "system",
      read: true,
      createdAt: "2026-12-14T18:05:00Z",
      linkTo: "/applications/app-3",
    },
    {
      id: "not-5",
      title: "Follow-up reminder",
      message: "It has been 10 days since your Stripe online assessment.",
      category: "reminder",
      read: true,
      createdAt: "2026-12-12T09:00:00Z",
      linkTo: "/applications/app-2",
    },
  ];

  const emailDetections: EmailDetection[] = [
    {
      id: "ed-1",
      applicationId: "app-5",
      company: "Notion",
      role: "Full-Stack Engineer, Early Career",
      senderEmail: "talent@makenotion.com",
      subject: "Notion Engineering — Next Steps with Maya Lin",
      snippet:
        "Hi Maya, thank you for applying! Our engineering team reviewed your portfolio and would love to invite you to the next stage...",
      receivedAt: "2026-12-17T14:10:00Z",
      currentStatus: "Applied",
      detectedStatus: "Shortlisted",
      confidenceScore: 0.91,
      aiSummary: "Recruiter confirmed profile review passed and invited candidate to next stage.",
      decision: "pending",
    },
    {
      id: "ed-2",
      applicationId: "app-2",
      company: "Stripe",
      role: "Software Engineer, University Grad",
      senderEmail: "dpatel@stripe.com",
      subject: "Invitation: Stripe Technical Phone Interview",
      snippet:
        "Hello Maya, please choose a 45-minute window next week using our scheduling link for your technical phone interview...",
      receivedAt: "2026-12-17T11:45:00Z",
      currentStatus: "Shortlisted",
      detectedStatus: "Interview Scheduled",
      confidenceScore: 0.84,
      extractedInterviewAt: "2026-12-23T18:00:00Z",
      aiSummary: "Scheduling invitation for a 45-minute technical phone interview.",
      decision: "pending",
    },
    {
      id: "ed-3",
      applicationId: "app-7",
      company: "Raycast",
      role: "Web Platform Engineer",
      senderEmail: "jobs@raycast.com",
      subject: "Thanks for applying to Raycast",
      snippet:
        "We received your application for Web Platform Engineer. Our hiring team reviews applications on a rolling basis...",
      receivedAt: "2026-12-16T20:15:00Z",
      currentStatus: "Applied",
      detectedStatus: "Applied",
      confidenceScore: 0.97,
      aiSummary: "Automated confirmation receipt for submitted job application.",
      decision: "confirmed",
    },
  ];

  const activities: ActivityItem[] = [
    {
      id: "act-1",
      title: "New AI email detection",
      description: "Notion email classified as Shortlisted (91% confidence).",
      timestamp: "2026-12-17T14:10:00Z",
      type: "email_detected",
      applicationId: "app-5",
    },
    {
      id: "act-2",
      title: "Interview scheduled with Linear",
      description: "Technical Pairing Screen set for Dec 19, 2026.",
      timestamp: "2026-12-16T14:30:00Z",
      type: "interview",
      applicationId: "app-1",
    },
    {
      id: "act-3",
      title: "Added application for Raycast",
      description: "Web Platform Engineer (Remote) added as Applied.",
      timestamp: "2026-12-16T20:10:00Z",
      type: "application_added",
      applicationId: "app-7",
    },
    {
      id: "act-4",
      title: "Stripe moved to Shortlisted",
      description: "Confirmed via recruiter email update.",
      timestamp: "2026-12-15T11:10:00Z",
      type: "status_change",
      applicationId: "app-2",
    },
    {
      id: "act-5",
      title: "Vercel moved to Offered",
      description: "Formal offer email received and logged.",
      timestamp: "2026-12-14T18:00:00Z",
      type: "status_change",
      applicationId: "app-3",
    },
  ];

  return {
    users: [defaultUser],
    activeUserId: null,
    applications,
    interviews,
    notifications,
    emailDetections,
    activities,
    gmail: {
      connected: true,
      email: "maya.lin@university.edu",
      lastSyncedAt: "2026-12-17T16:40:00Z",
      autoScanEnabled: true,
    },
  };
}

export function getMockDb(): MockDatabase {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    const initial = createInitialDb();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
    return initial;
  }
  try {
    return JSON.parse(raw) as MockDatabase;
  } catch {
    const initial = createInitialDb();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
    return initial;
  }
}

export function saveMockDb(db: MockDatabase): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

export function resetMockDb(): MockDatabase {
  const initial = createInitialDb();
  saveMockDb(initial);
  return initial;
}

export function simulateDelay(ms = 220): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
