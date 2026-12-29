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

  it("shows a spinner and the pending label, and ignores clicks, while pending", async () => {
    const onClick = vi.fn();
    const { container } = render(
      <Button pending pendingLabel="Saving..." onClick={onClick}>
        Save
      </Button>
    );
    const button = screen.getByRole("button", { name: "Saving..." });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).not.toBeDisabled();
    expect(container.querySelector(".animate-spin")).toBeInTheDocument();
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("keeps focus when it becomes pending", () => {
    const { rerender } = render(<Button pendingLabel="Saving...">Save</Button>);
    screen.getByRole("button").focus();
    rerender(
      <Button pending pendingLabel="Saving...">
        Save
      </Button>
    );
    expect(screen.getByRole("button", { name: "Saving..." })).toHaveFocus();
  });

  it("does not submit its form while pending, by click or by Enter", async () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <input aria-label="Name" />
        <Button type="submit" pending pendingLabel="Saving...">
          Save
        </Button>
      </form>
    );
    await userEvent.click(screen.getByRole("button"));
    await userEvent.type(screen.getByLabelText("Name"), "x{Enter}");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("keeps its children while pending when there is no pending label", () => {
    render(<Button pending>Approve</Button>);
    expect(screen.getByRole("button", { name: "Approve" })).toHaveAttribute(
      "aria-disabled",
      "true"
    );
  });

  it("has no aria-disabled when idle", () => {
    render(<Button>Approve</Button>);
    expect(screen.getByRole("button")).not.toHaveAttribute("aria-disabled");
  });

  it("can be disabled without being pending", () => {
    render(<Button disabled>Approve</Button>);
    expect(screen.getByRole("button", { name: "Approve" })).toBeDisabled();
  });
});
