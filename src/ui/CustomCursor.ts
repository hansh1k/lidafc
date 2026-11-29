export type CursorMode = 'default' | 'hover' | 'drag' | 'inspect' | 'pin';

/**
 * Keeps the legacy DOM ring cursor disabled in favor of zero-lag native
 * FC Lida crimson SVG cursors declared in tokens.css.
 */
export class CustomCursor {
  private readonly el: HTMLElement | null;

  constructor() {
    this.el = document.getElementById('custom-cursor');
    if (this.el) {
      this.el.hidden = true;
      this.el.style.display = 'none';
    }
    document.body.classList.remove('has-custom-cursor');
  }

  public setReducedMotion(_reduced: boolean): void {
    // Native OS cursor plane has zero artificial motion lag.
  }

  public dispose(): void {
    document.body.classList.remove('has-custom-cursor');
  }
}
