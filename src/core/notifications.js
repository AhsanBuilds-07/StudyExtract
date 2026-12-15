/**
 * Accessible Toast & Notification Manager
 */

const TOAST_ICONS = {
  success:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  info:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>',
  warning:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
  error:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg>',
};

export class NotificationManager {
  /**
   * @param {HTMLElement} containerEl
   */
  constructor(containerEl) {
    this.container = containerEl;
  }

  /**
   * Show an accessible toast notification.
   * @param {string} message
   * @param {'success'|'info'|'warning'|'error'} type
   * @param {number} durationMs
   */
  show(message, type = 'info', durationMs = 3600) {
    if (!this.container) return;

    const toast = document.createElement('div');
    toast.className = `se-toast se-toast--${type}`;
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');

    const iconWrap = document.createElement('span');
    iconWrap.className = 'se-toast-icon';
    iconWrap.setAttribute('aria-hidden', 'true');
    iconWrap.innerHTML = TOAST_ICONS[type] || TOAST_ICONS.info;

    const textEl = document.createElement('span');
    textEl.className = 'se-toast-msg';
    textEl.textContent = message;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'se-toast-close';
    closeBtn.setAttribute('aria-label', 'Dismiss notification');
    closeBtn.textContent = '×';

    let timer = null;
    const dismiss = () => {
      if (timer) clearTimeout(timer);
      toast.classList.add('is-leaving');
      setTimeout(() => toast.remove(), 160);
    };

    closeBtn.addEventListener('click', dismiss);
    toast.append(iconWrap, textEl, closeBtn);
    this.container.appendChild(toast);

    if (durationMs > 0) {
      timer = setTimeout(dismiss, durationMs);
    }
  }

  success(msg, durationMs = 3200) {
    this.show(msg, 'success', durationMs);
  }

  info(msg, durationMs = 3600) {
    this.show(msg, 'info', durationMs);
  }

  warning(msg, durationMs = 4800) {
    this.show(msg, 'warning', durationMs);
  }

  error(msg, durationMs = 6000) {
    this.show(msg, 'error', durationMs);
  }
}
