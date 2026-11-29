import type {HistoryEra, NewsArticle} from '../data/pagesData.ts';
import {esc, safeImageSrc} from '../utils/sanitize.ts';

/**
 * Accessible XSS-safe modal viewer for club news, DYuSSh announcements, and historical chapters.
 */
export class ModalController {
  private readonly modalEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly closeBtn: HTMLButtonElement;

  constructor() {
    this.modalEl = document.getElementById('editorial-modal')!;
    this.bodyEl = document.getElementById('editorial-modal-body')!;
    this.closeBtn = document.getElementById('btn-modal-close') as HTMLButtonElement;

    this.closeBtn.addEventListener('click', () => this.close());
    this.modalEl.addEventListener('click', (e) => {
      if (e.target === this.modalEl) this.close();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.modalEl.hidden) this.close();
    });
  }

  public openNews(article: NewsArticle): void {
    const imgSrc = safeImageSrc(article.imageSrc);
    const mediaHtml = imgSrc
      ? `<div class="modal-media"><img src="${esc(imgSrc)}" alt="${esc(article.title)}" referrerpolicy="no-referrer" /></div>`
      : `<div class="empty-photo-frame modal-empty-frame" aria-label="Рамка для фотографии">
           <span class="empty-frame-code">ФОТО · ${esc(article.section === 'dyussh' ? 'ДЮСШ' : 'ФК ЛИДА')}</span>
           <span class="empty-frame-hint">Рамка для фотографии (добавляется в админ-панели)</span>
         </div>`;

    const paragraphsHtml = article.paragraphs
      .map((p) => `<p class="modal-paragraph">${esc(p)}</p>`)
      .join('');

    this.bodyEl.innerHTML = `
      <div class="modal-meta">
        <span>${esc(article.categoryLabel)}</span>
        <span aria-hidden="true">·</span>
        <span>${esc(article.date)}</span>
      </div>
      <h2 class="modal-title">${esc(article.title)}</h2>
      <p class="modal-lead">${esc(article.lead)}</p>
      ${mediaHtml}
      <div class="modal-prose">${paragraphsHtml}</div>
    `;
    this.show();
  }

  public openEra(era: HistoryEra): void {
    const paragraphsHtml = era.paragraphs
      .map((p) => `<p class="modal-paragraph">${esc(p)}</p>`)
      .join('');
    const milestonesHtml = era.milestones
      .map((m) => `<li>${esc(m)}</li>`)
      .join('');

    this.bodyEl.innerHTML = `
      <div class="modal-meta">
        <span>История ФК «Лида»</span>
        <span aria-hidden="true">·</span>
        <span>${esc(era.years)}</span>
      </div>
      <h2 class="modal-title">${esc(era.title)} — ${esc(era.subtitle)}</h2>
      <p class="modal-lead">${esc(era.summary)}</p>
      <div class="empty-photo-frame modal-empty-frame">
        <span class="empty-frame-code">${esc(era.years)}</span>
        <span class="empty-frame-hint">${esc(era.frameCaption)}</span>
      </div>
      <div class="modal-prose">${paragraphsHtml}</div>
      <ul class="modal-milestones">${milestonesHtml}</ul>
    `;
    this.show();
  }

  private show(): void {
    this.modalEl.hidden = false;
    document.body.classList.add('modal-open');
    this.closeBtn.focus();
  }

  public close(): void {
    this.modalEl.hidden = true;
    document.body.classList.remove('modal-open');
  }
}
