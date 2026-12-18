import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { MobileBottomNav } from "./MobileBottomNav";

describe("MobileBottomNav", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders main mobile tabs and opens the More drawer with secondary pages", () => {
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <MobileBottomNav unreadCount={3} />
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: "Dashboard" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Apps" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Openings" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Interviews" })).toBeInTheDocument();

    const moreBtn = screen.getByRole("button", { name: "Open more navigation pages" });
    fireEvent.click(moreBtn);

    expect(screen.getByRole("link", { name: "Email Review" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Notifications/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Settings" })).toBeInTheDocument();
  });
});
