// A term's note shows on hover and focus by CSS; a tap or Enter toggles it.
for (const term of document.querySelectorAll<HTMLElement>(".term")) {
  const trigger = term.querySelector("button")!;
  const show = (open: boolean) => {
    term.classList.toggle("open", open);
    trigger.setAttribute("aria-expanded", String(open));
  };
  trigger.addEventListener("click", () =>
    show(!term.classList.contains("open")),
  );
  document.addEventListener("click", ({ target }) => {
    if (!term.contains(target as Node)) show(false);
  });
  document.addEventListener("keydown", ({ key }) => {
    if (key !== "Escape") return;
    show(false);
    if (term.contains(document.activeElement)) trigger.blur();
  });
}
