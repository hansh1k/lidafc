import type {SiteContentStore} from '../services/siteContentStore.ts';
import {esc, formatSyncTimestamp, safeHttpUrl} from '../utils/sanitize.ts';

type FixtureFilter = 'all' | 'upcoming' | 'finished';

/**
 * Renders the Match Center (Next/Latest match highlight, 18-team First League standings,
 * auto-sync grounding sources, and filterable FC Lida calendar) with strict HTML escaping.
 */
export class MatchCenterController {
  private readonly store: SiteContentStore;
  private readonly onOpenAdminStandings: () => void;

  private readonly announceHost: HTMLElement;
  private readonly standingsBody: HTMLElement;
  private readonly standingsSeasonEl: HTMLElement | null;
  private readonly standingsMetaEl: HTMLElement | null;
  private readonly standingsSourcesEl: HTMLElement | null;
  private readonly calendarList: HTMLElement;
  private readonly filterButtons: NodeListOf<HTMLButtonElement>;

  private filter: FixtureFilter = 'all';

  constructor(store: SiteContentStore, onOpenAdminStandings: () => void) {
    this.store = store;
    this.onOpenAdminStandings = onOpenAdminStandings;

    this.announceHost = document.getElementById('match-announce-host')!;
    this.standingsBody = document.getElementById('standings-tbody')!;
    this.standingsSeasonEl = document.getElementById('standings-season-label');
    this.standingsMetaEl = document.getElementById('standings-sync-meta');
    this.standingsSourcesEl = document.getElementById('standings-sources');
    this.calendarList = document.getElementById('match-calendar-list')!;
    this.filterButtons = document.querySelectorAll<HTMLButtonElement>('[data-fixture-filter]');

    this.filterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = (btn.dataset.fixtureFilter as FixtureFilter) || 'all';
        this.filter = next;
        this.filterButtons.forEach((b) =>
          b.classList.toggle('is-active', b.dataset.fixtureFilter === next)
        );
        this.renderCalendar();
      });
    });

    const editBtn = document.getElementById('btn-open-admin-standings');
    editBtn?.addEventListener('click', () => this.onOpenAdminStandings());

    this.renderAll();
  }

  public renderAll(): void {
    this.renderAnnounce();
    this.renderStandings();
    this.renderCalendar();
  }

  private renderAnnounce(): void {
    const nm = this.store.nextMatch;
    const isFinished = nm.status === 'finished';
    const centerBlock = isFinished
      ? `<div class="match-score-display">
           <span class="score-num">${esc(nm.homeScore ?? 0)}</span>
           <span class="score-sep">:</span>
           <span class="score-num">${esc(nm.awayScore ?? 0)}</span>
         </div>
         <div class="match-status-caption">Итоговый счёт</div>`
      : `<div class="match-score-display is-upcoming">
           <span class="score-vs">VS</span>
         </div>
         <div class="match-status-caption">${esc(nm.dateLabel)} · ${esc(nm.timeLabel)}</div>`;

    this.announceHost.innerHTML = `
      <div class="match-announce-card">
        <div class="match-announce-head">
          <span>${esc(nm.tournament)}</span>
          <span aria-hidden="true">·</span>
          <span>${esc(nm.round)}</span>
        </div>
        <div class="match-announce-grid">
          <div class="match-team-side ${/лида/i.test(nm.homeTeam) ? 'is-lida' : ''}">
            <span class="team-role">Хозяева</span>
            <h3 class="team-title">${esc(nm.homeTeam)}</h3>
          </div>
          <div class="match-center-col">
            ${centerBlock}
          </div>
          <div class="match-team-side ${/лида/i.test(nm.awayTeam) ? 'is-lida' : ''}">
            <span class="team-role">Гости</span>
            <h3 class="team-title">${esc(nm.awayTeam)}</h3>
          </div>
        </div>
        <div class="match-announce-foot">
          <span>${esc(nm.venue)}</span>
          <span aria-hidden="true">·</span>
          <span>${esc(nm.dateLabel)}, ${esc(nm.timeLabel)}</span>
        </div>
        ${
          nm.summaryNote
            ? `<p class="match-summary-note">${esc(nm.summaryNote)}</p>`
            : ''
        }
      </div>
    `;
  }

  private renderStandings(): void {
    const meta = this.store.standingsMeta;
    if (this.standingsSeasonEl) {
      this.standingsSeasonEl.textContent = `${meta.seasonLabel} · ${meta.roundLabel}`;
    }
    if (this.standingsMetaEl) {
      const syncLabel = meta.lastSyncedIso
        ? `Обновлено: ${formatSyncTimestamp(meta.lastSyncedIso)}`
        : meta.sourceNote;
      this.standingsMetaEl.textContent = syncLabel;
    }

    if (this.standingsSourcesEl) {
      if (meta.sources.length > 0) {
        const linksHtml = meta.sources
          .map(
            (s) =>
              `<a href="${esc(safeHttpUrl(s.url))}" target="_blank" rel="noopener noreferrer" class="source-link">${esc(s.title)}</a>`
          )
          .join('<span aria-hidden="true"> · </span>');
        this.standingsSourcesEl.innerHTML = `<span class="sources-label">Источники автообновления: </span>${linksHtml}`;
      } else {
        this.standingsSourcesEl.textContent = '';
      }
    }

    this.standingsBody.innerHTML = this.store.standings
      .map((row) => {
        const diff = row.goalsFor - row.goalsAgainst;
        const diffStr = diff > 0 ? `+${diff}` : String(diff);
        const zoneClass = `zone-${esc(row.zone)}`;
        return `
          <tr class="standings-row ${row.isLida ? 'is-lida-row' : ''} ${zoneClass}">
            <td class="col-pos mono-num">${esc(row.position)}</td>
            <td class="col-team">
              <span class="team-name-cell">${esc(row.team)}</span>
              <span class="team-city-sub">${esc(row.city)}</span>
            </td>
            <td class="mono-num">${esc(row.played)}</td>
            <td class="mono-num">${esc(row.won)}</td>
            <td class="mono-num">${esc(row.drawn)}</td>
            <td class="mono-num">${esc(row.lost)}</td>
            <td class="mono-num col-goals">${esc(row.goalsFor)}–${esc(row.goalsAgainst)}</td>
            <td class="mono-num col-diff">${esc(diffStr)}</td>
            <td class="col-pts mono-num">${esc(row.points)}</td>
          </tr>
        `;
      })
      .join('');
  }

  private renderCalendar(): void {
    const items = this.store.fixtures.filter((f) => {
      if (this.filter === 'all') return true;
      return f.status === this.filter;
    });

    if (items.length === 0) {
      this.calendarList.innerHTML = `
        <div class="empty-state-box">
          Нет матчей по выбранному фильтру. Вы можете добавить новые встречи в админ-панели.
        </div>
      `;
      return;
    }

    this.calendarList.innerHTML = items
      .map((f) => {
        const score =
          f.status === 'finished'
            ? `<span class="fixture-score">${esc(f.homeScore ?? 0)} : ${esc(f.awayScore ?? 0)}</span>`
            : `<span class="fixture-score is-upcoming">${esc(f.timeLabel || 'Скоро')}</span>`;

        return `
          <article class="fixture-row">
            <div class="fixture-meta">
              <span class="fixture-date mono-num">${esc(f.dateLabel)}</span>
              <span aria-hidden="true">·</span>
              <span>${esc(f.round)}</span>
            </div>
            <div class="fixture-matchup">
              <span class="fixture-team ${/лида/i.test(f.homeTeam) ? 'is-lida' : ''}">${esc(f.homeTeam)}</span>
              ${score}
              <span class="fixture-team ${/лида/i.test(f.awayTeam) ? 'is-lida' : ''}">${esc(f.awayTeam)}</span>
            </div>
            <div class="fixture-venue">
              <span>${esc(f.venue)}</span>
              ${f.note ? `<span aria-hidden="true"> · </span><span>${esc(f.note)}</span>` : ''}
            </div>
          </article>
        `;
      })
      .join('');
  }
}
