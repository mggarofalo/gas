import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import SyncBadge from "@/components/SyncBadge";
import YnabStatusFlag from "@/components/YnabStatusFlag";

describe("SyncBadge", () => {
  it.each([
    ["synced", "bg-green-100"],
    ["pending", "bg-yellow-100"],
    ["failed", "bg-red-100"],
    ["none", "bg-gray-100"],
  ])("colours %s", (status, colour) => {
    render(<SyncBadge status={status} />);
    expect(screen.getByText(status)).toHaveClass(colour);
  });

  it("shows a label and title when given", () => {
    render(<SyncBadge status="failed" label="YNAB failed" title="Token revoked" />);
    expect(screen.getByText("YNAB failed")).toHaveAttribute("title", "Token revoked");
  });
});

describe("YnabStatusFlag", () => {
  it.each(["synced", "none"])("shows nothing for %s", (status) => {
    const { container } = render(<YnabStatusFlag status={status} error={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("flags a pending send", () => {
    render(<YnabStatusFlag status="pending" error={null} />);
    expect(screen.getByText("YNAB pending")).toHaveClass("bg-yellow-100");
  });
});
