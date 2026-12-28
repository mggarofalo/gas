import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import Spinner from "@/components/Spinner";

describe("Spinner", () => {
  it("renders with default classes", () => {
    const { container } = render(<Spinner />);
    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper).toHaveClass("flex", "items-center", "justify-center");
  });

  it("applies custom className", () => {
    const { container } = render(<Spinner className="mt-8" />);
    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.className).toContain("mt-8");
  });

  it("renders the spinning element", () => {
    const { container } = render(<Spinner />);
    const spinner = container.querySelector(".animate-spin");
    expect(spinner).toBeInTheDocument();
  });

  it("announces a default label to screen readers", () => {
    render(<Spinner />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
  });

  it("announces a custom label", () => {
    render(<Spinner label="Loading fill-ups" />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading fill-ups");
  });

  it("is hidden from screen readers when the label is null", () => {
    const { container } = render(<Spinner label={null} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
  });

  it("renders a small inline spinner that takes the text colour", () => {
    const { container } = render(<Spinner size="sm" />);
    expect(container.firstElementChild).toHaveClass("inline-flex");
    expect(container.querySelector(".animate-spin")).toHaveClass(
      "h-4",
      "w-4",
      "border-current"
    );
  });

  it("stops spinning for users who prefer reduced motion", () => {
    const { container } = render(<Spinner />);
    expect(container.querySelector(".animate-spin")).toHaveClass(
      "motion-reduce:animate-pulse"
    );
  });
});
