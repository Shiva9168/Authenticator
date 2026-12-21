const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(", ");

export interface FocusTrapController {
  activate: (container: HTMLElement) => void;
  deactivate: () => void;
}

export function useFocusTrap(onEscape?: () => void): FocusTrapController {
  let activeContainer: HTMLElement | null = null;
  let previousFocus: HTMLElement | null = null;

  const getFocusable = (): HTMLElement[] => {
    if (!activeContainer) {
      return [];
    }
    return Array.from(
      activeContainer.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
    ).filter(
      (el) =>
        el.offsetParent !== null ||
        el === document.activeElement ||
        el.getClientRects().length > 0
    );
  };

  const handleKeydown = (event: KeyboardEvent) => {
    if (!activeContainer) {
      return;
    }

    if (event.key === "Escape" && onEscape) {
      event.preventDefault();
      onEscape();
      return;
    }

    if (event.key !== "Tab") {
      return;
    }

    const focusable = getFocusable();
    if (focusable.length === 0) {
      event.preventDefault();
      activeContainer.focus();
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const current = document.activeElement as HTMLElement | null;

    if (event.shiftKey) {
      if (!current || current === first || !activeContainer.contains(current)) {
        event.preventDefault();
        last.focus();
      }
    } else if (
      !current ||
      current === last ||
      !activeContainer.contains(current)
    ) {
      event.preventDefault();
      first.focus();
    }
  };

  const activate = (container: HTMLElement) => {
    if (activeContainer === container) {
      return;
    }
    deactivate();
    activeContainer = container;
    previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    document.addEventListener("keydown", handleKeydown, true);

    const focusable = getFocusable();
    if (focusable.length > 0 && !container.contains(document.activeElement)) {
      focusable[0].focus();
    }
  };

  const deactivate = () => {
    if (!activeContainer) {
      return;
    }
    document.removeEventListener("keydown", handleKeydown, true);
    const toRestore = previousFocus;
    activeContainer = null;
    previousFocus = null;
    if (toRestore && toRestore.isConnected) {
      toRestore.focus();
    }
  };

  return { activate, deactivate };
}
