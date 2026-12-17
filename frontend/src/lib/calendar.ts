import type { Interview } from "@/types";

export function buildGoogleCalendarUrl(interview: Interview): string {
  const start = new Date(interview.scheduledAt);
  const end = new Date(start.getTime() + interview.durationMinutes * 60_000);

  const toGoogleDate = (date: Date) =>
    date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `${interview.company} — ${interview.round} (${interview.role})`,
    dates: `${toGoogleDate(start)}/${toGoogleDate(end)}`,
    details: [
      `Role: ${interview.role}`,
      `Format: ${interview.format}`,
      interview.interviewer ? `Interviewer: ${interview.interviewer}` : "",
      interview.meetingLink ? `Meeting Link: ${interview.meetingLink}` : "",
      interview.notes ? `Notes: ${interview.notes}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
    location: interview.meetingLink || interview.locationOrPlatform,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
