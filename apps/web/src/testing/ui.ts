import { fireEvent, screen } from "@testing-library/react";

/**
 * Chooses an option of the custom Select the way a user does: open the combobox, then click
 * the option in the listbox (rendered in a portal on document.body).
 */
export function chooseOption(combobox: HTMLElement, name: string | RegExp): void {
  fireEvent.click(combobox);
  fireEvent.click(screen.getByRole("option", { name }));
}

/** Opens a Select and returns the names of its options, then closes it with Escape. */
export function optionNames(combobox: HTMLElement): string[] {
  fireEvent.click(combobox);
  const names = screen
    .queryAllByRole("option")
    .map((option) => option.querySelector("[id$='-label']")?.textContent ?? "");
  fireEvent.keyDown(combobox, { key: "Escape" });
  return names;
}
