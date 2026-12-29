import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Button from "@/components/Button";

describe("Button", () => {
  it("renders its children and defaults to type=button", () => {
    render(<Button>Sync Now</Button>);
    const button = screen.getByRole("button", { name: "Sync Now" });
    expect(button).toHaveAttribute("type", "button");
    expect(button).toBeEnabled();
  });

  it("passes type and other attributes through", () => {
    render(
      <Button type="submit" aria-describedby="hint">
        Save
      </Button>
    );
    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toHaveAttribute("type", "submit");
    expect(button).toHaveAttribute("aria-describedby", "hint");
  });

  it("applies the variant, size and extra classes", () => {
    render(
      <Button variant="danger-outline" size="sm" className="w-full">
        Dismiss
      </Button>
    );
    expect(screen.getByRole("button")).toHaveClass(
      "border-red-300",
      "px-3",
      "py-1.5",
      "w-full"
    );
  });

  it("calls onClick", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Approve</Button>);
    await userEvent.click(screen.getByRole("button"));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("shows the pending label and ignores clicks while pending", async () => {
    const onClick = vi.fn();
    render(
      <Button pending pendingLabel="Saving..." onClick={onClick}>
        Save
      </Button>
    );
    const button = screen.getByRole("button", { name: "Saving..." });
    expect(button).toBeDisabled();
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("keeps its children while pending when there is no pending label", () => {
    render(<Button pending>Approve</Button>);
    expect(screen.getByRole("button", { name: "Approve" })).toBeDisabled();
  });

  it("can be disabled without being pending", () => {
    render(<Button disabled>Approve</Button>);
    expect(screen.getByRole("button", { name: "Approve" })).toBeDisabled();
  });
});
