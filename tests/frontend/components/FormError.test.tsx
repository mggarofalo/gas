import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import FormError from "@/components/FormError";

describe("FormError", () => {
  it("renders nothing without a message", () => {
    const { container } = render(<FormError message={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the message as an alert and takes focus", () => {
    render(<FormError message="Odometer too low" />);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Odometer too low");
    expect(alert).toHaveFocus();
  });

  it("takes focus again when the error comes back after a new attempt", () => {
    const { rerender } = render(
      <>
        <button>Save</button>
        <FormError message="Odometer too low" />
      </>
    );
    rerender(
      <>
        <button>Save</button>
        <FormError message={null} />
      </>
    );
    screen.getByRole("button").focus();
    rerender(
      <>
        <button>Save</button>
        <FormError message="Odometer too low" />
      </>
    );
    expect(screen.getByRole("alert")).toHaveFocus();
  });

  it("scrolls itself to the middle of the screen, keeping the button under it in view", () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    try {
      render(<FormError message="Odometer too low" />);
      expect(scrollIntoView).toHaveBeenCalledWith({ block: "center" });
    } finally {
      // jsdom has none of its own.
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    }
  });
});
