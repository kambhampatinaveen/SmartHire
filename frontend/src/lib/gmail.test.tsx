import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { OpenInGmailButton } from "@/components/common/OpenInGmailButton";
import { buildGmailMessageUrl, isSafeRfc822MsgId, isValidGmailHexId } from "@/lib/gmail";

describe("Gmail reliable deep-link builder & OpenInGmailButton", () => {
  it("builds primary RFC822 Message-ID search URL with proper encoding and strict allowlist", () => {
    expect(isSafeRfc822MsgId("CAFfQ-hmZyot2OtOgsdAdUmsk-vbaExHtuDg=TxV0WS=ZYtQeEg@mail.gmail.com")).toBe(true);
    expect(isSafeRfc822MsgId("<bad/chars>")).toBe(false);
    expect(isSafeRfc822MsgId("has space@example.com")).toBe(false);
    expect(isValidGmailHexId("1a288278e6482f3c")).toBe(true);

    // Primary URL uses authuser + search/rfc822msgid:<encoded>
    expect(
      buildGmailMessageUrl({
        rfc822MessageId: "CAFfQ-hm+1=2@mail.gmail.com",
        threadId: "1a27ad319d0b185a",
        threadVerified: true,
        connectedEmail: "student.personal@gmail.com",
      }),
    ).toBe(
      "https://mail.google.com/mail/?authuser=student.personal%40gmail.com#search/rfc822msgid:CAFfQ-hm%2B1%3D2%40mail.gmail.com",
    );

    // Disallowed characters in Message-ID hide the button completely (never fall back)
    expect(
      buildGmailMessageUrl({
        rfc822MessageId: "bad<script>@gmail.com",
        threadId: "1a27ad319d0b185a",
        threadVerified: true,
        connectedEmail: "student.personal@gmail.com",
      }),
    ).toBeNull();

    // Missing Message-ID falls back ONLY when threadVerified is true
    expect(
      buildGmailMessageUrl({
        rfc822MessageId: null,
        threadId: "1a27ad319d0b185a",
        threadVerified: true,
        connectedEmail: "student.personal@gmail.com",
      }),
    ).toBe("https://mail.google.com/mail/u/student.personal%40gmail.com/#all/1a27ad319d0b185a");

    // Unverified thread without Message-ID hides the button
    expect(
      buildGmailMessageUrl({
        rfc822MessageId: null,
        threadId: "1a27ad319d0b185a",
        threadVerified: false,
        connectedEmail: "student.personal@gmail.com",
      }),
    ).toBeNull();
  });

  it("hides button when unsafe/unverified and stops card click propagation when valid", () => {
    const qc = new QueryClient();
    const cardClickSpy = vi.fn();

    const { rerender } = render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <div onClick={cardClickSpy}>
            <OpenInGmailButton
              rfc822MessageId={null}
              threadId="1a27ad319d0b185a"
              threadVerified={false}
              connectedEmail="user@gmail.com"
            />
          </div>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.queryByRole("link", { name: /open in gmail/i })).not.toBeInTheDocument();

    rerender(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <div onClick={cardClickSpy}>
            <OpenInGmailButton
              rfc822MessageId="2119545897.7919412@lor1-app82317.prod.linkedin.com"
              threadId="1a288278e6482f3c"
              threadVerified={true}
              connectedEmail="user@gmail.com"
              label="Open LinkedIn email in Gmail"
            />
          </div>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const link = screen.getByRole("link", { name: "Open LinkedIn email in Gmail" });
    expect(link).toHaveAttribute(
      "href",
      "https://mail.google.com/mail/?authuser=user%40gmail.com#search/rfc822msgid:2119545897.7919412%40lor1-app82317.prod.linkedin.com",
    );
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");

    fireEvent.click(link);
    expect(cardClickSpy).not.toHaveBeenCalled();
  });
});
