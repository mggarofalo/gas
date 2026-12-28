import { screen, waitFor } from "@testing-library/react";

/**
 * The page's own alert (a form error or a failed-load panel), leaving out the
 * toast region, which has role="alert" and is always on the page.
 */
export function queryPageAlert(): HTMLElement | null {
  return (
    screen
      .queryAllByRole("alert")
      .find((el) => !el.hasAttribute("data-toast-region")) ?? null
  );
}

export function findPageAlert(): Promise<HTMLElement> {
  return waitFor(() => {
    const alert = queryPageAlert();
    if (!alert) throw new Error("No alert on the page");
    return alert;
  });
}
