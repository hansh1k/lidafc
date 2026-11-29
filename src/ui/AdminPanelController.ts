import type {PlayerData, PlayerRole} from '../data/clubData.ts';
import type {LeagueStandingRow, MatchFixture} from '../data/matchCenterData.ts';
import type {NewsArticle} from '../data/pagesData.ts';
import type {KitType, StoreKitItem} from '../data/storeData.ts';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  signInWithGooglePopup,
  signOutUser,
} from '../services/firebase.ts';
import {processImageFileForUpload} from '../services/imageUpload.ts';
import type {OrderStatus, SiteContentStore} from '../services/siteContentStore.ts';
import {esc, formatSyncTimestamp, safeImageSrc} from '../utils/sanitize.ts';

type AdminTab = 'standings' | 'matches' | 'squad' | 'news' | 'store' | 'club';

const PLAYER_ROLES: PlayerRole[] = [
  'Вратарь',
  'Защитник',
  'Полузащитник',
  'Нападающий',
];

const KIT_TYPES: Array<{value: KitType; label: string}> = [
  {value: 'home', label: 'Домашняя'},
  {value: 'away', label: 'Бело-красная / Выездная'},
  {value: 'third', label: 'Гостевая / Фиолетовая'},
  {value: 'merch', label: 'Атрибутика'},
];

const ORDER_STATUSES: Array<{value: OrderStatus; label: string}> = [
  {value: 'new', label: 'Новая'},
  {value: 'confirmed', label: 'Подтверждена'},
  {value: 'ready', label: 'Готова к выдаче'},
  {value: 'completed', label: 'Выдана'},
  {value: 'cancelled', label: 'Отменена'},
];

/**
 * Hardened Admin Panel for FC Lida.
 * Features Google Sign-In, verified role check, server-side auto-sync triggers (POST + Bearer),
 * full inline manual standings editor, match center & fixtures CRUD, squad CRUD + photo upload,
 * club & DYuSSh news CRUD, store kits & orders status management, and club contacts/admins.
 */
export class AdminPanelController {
  private readonly store: SiteContentStore;
  private readonly host: HTMLElement;

  private activeTab: AdminTab = 'standings';
  private draftRows: LeagueStandingRow[] = [];
  private draftRowsSyncedFromStore = false;

  private editingPlayerId = '';
  private editingNewsId = '';
  private editingFixtureId = '';
  private editingKitId = '';
  private uploadedPlayerPhoto = '';
  private uploadedNewsPhoto = '';
  private uploadedKitPhoto = '';

  private feedbackText = '';
  private feedbackType: 'ok' | 'err' | '' = '';

  constructor(store: SiteContentStore) {
    this.store = store;
    this.host = document.getElementById('admin-panel-root')!;
    this.syncDraftRowsFromStore();
    this.bindEvents();
    this.render();
  }

  public openTab(tab: AdminTab): void {
    this.activeTab = tab;
    if (tab === 'standings') {
      this.syncDraftRowsFromStore();
    }
    this.render();
  }

  public onStoreUpdated(): void {
    if (!this.draftRowsSyncedFromStore && this.store.standings.length > 0) {
      this.syncDraftRowsFromStore();
    }
    this.render();
  }

  private syncDraftRowsFromStore(): void {
    this.draftRows = this.store.standings.map((r) => ({...r}));
    this.draftRowsSyncedFromStore = true;
  }

  private setFeedback(text: string, type: 'ok' | 'err'): void {
    this.feedbackText = text;
    this.feedbackType = type;
    this.render();
  }

  public render(): void {
    const user = this.store.currentUser;
    const isAdmin = this.store.isAdmin;

    const authCardHtml = !user
      ? `
        <div class="admin-auth-box">
          <h2>Вход в панель управления ФК «Лида»</h2>
          <p>Для редактирования турнирной таблицы, матч-центра, состава, новостей и заказов магазина войдите через аккаунт Google с правами администратора.</p>
          <button type="button" class="btn-primary" id="btn-admin-signin" data-cursor="hover">
            Войти через Google
          </button>
          ${
            this.feedbackText
              ? `<div class="inline-notice is-${esc(this.feedbackType)}">${esc(this.feedbackText)}</div>`
              : ''
          }
        </div>
      `
      : !isAdmin
        ? `
          <div class="admin-auth-box">
            <h2>Недостаточно прав доступа</h2>
            <p>Вы вошли как <strong>${esc(user.email || 'Пользователь')}</strong>, но ваш аккаунт не внесён в список администраторов ФК «Лида».</p>
            <div class="uid-copy-box">
              <span>Ваш UID для добавления главным администратором (${esc(BOOTSTRAPPED_ADMIN_EMAIL)}):</span>
              <code class="mono-num">${esc(user.uid)}</code>
            </div>
            <button type="button" class="btn-outline" id="btn-admin-signout" data-cursor="hover">Выйти из аккаунта</button>
          </div>
        `
        : this.renderAdminWorkspace();

    this.host.innerHTML = authCardHtml;
  }

  private renderAdminWorkspace(): string {
    const user = this.store.currentUser!;
    const tabs: Array<{id: AdminTab; label: string}> = [
      {id: 'standings', label: 'Турнирная таблица'},
      {id: 'matches', label: 'Матч-центр и календарь'},
      {id: 'squad', label: 'Состав и фото'},
      {id: 'news', label: 'Новости и ДЮСШ'},
      {id: 'store', label: 'Магазин и заказы'},
      {id: 'club', label: 'Клуб и админы'},
    ];

    let tabBody = '';
    switch (this.activeTab) {
      case 'standings':
        tabBody = this.renderStandingsTab();
        break;
      case 'matches':
        tabBody = this.renderMatchesTab();
        break;
      case 'squad':
        tabBody = this.renderSquadTab();
        break;
      case 'news':
        tabBody = this.renderNewsTab();
        break;
      case 'store':
        tabBody = this.renderStoreTab();
        break;
      case 'club':
        tabBody = this.renderClubTab();
        break;
    }

    return `
      <div class="admin-shell">
        <div class="admin-header-bar">
          <div>
            <div class="admin-user-meta">Администратор · ${esc(user.email || '')}</div>
            <h2 class="admin-heading">Управление порталом ФК «Лида»</h2>
          </div>
          <button type="button" class="btn-outline" id="btn-admin-signout" data-cursor="hover">
            Выйти
          </button>
        </div>

        <nav class="admin-tabs" aria-label="Разделы админ-панели">
          ${tabs
            .map(
              (t) => `
                <button
                  type="button"
                  class="admin-tab-btn ${this.activeTab === t.id ? 'is-active' : ''}"
                  data-admin-tab="${t.id}"
                  data-cursor="hover"
                >${esc(t.label)}</button>
              `
            )
            .join('')}
        </nav>

        ${
          this.feedbackText
            ? `<div class="inline-notice is-${esc(this.feedbackType)}">${esc(this.feedbackText)}</div>`
            : ''
        }

        <div class="admin-tab-content">
          ${tabBody}
        </div>
      </div>
    `;
  }

  private renderStandingsTab(): string {
    const meta = this.store.standingsMeta;
    const syncLabel = meta.lastSyncedIso
      ? `Последняя синхронизация: ${formatSyncTimestamp(meta.lastSyncedIso)}`
      : meta.sourceNote;

    return `
      <div class="admin-card">
        <div class="admin-card-head">
          <div>
            <h3>Автообновление и ручное редактирование таблицы</h3>
            <p class="admin-sub">${esc(syncLabel)}</p>
          </div>
          <div class="admin-actions-inline">
            <button
              type="button"
              class="btn-primary"
              id="btn-sync-standings"
              data-cursor="hover"
              ${this.store.isSyncingStandings ? 'disabled' : ''}
            >
              ${this.store.isSyncingStandings ? 'Обновление…' : 'Обновить таблицу с сервера'}
            </button>
            <button type="button" class="btn-outline" id="btn-sort-standings" data-cursor="hover">
              Сортировать по очкам
            </button>
            <button type="button" class="btn-outline" id="btn-add-standing-row" data-cursor="hover">
              + Добавить клуб
            </button>
          </div>
        </div>

        <form id="form-standings-editor" class="admin-form">
          <div class="admin-grid-3">
            <div class="form-row">
              <label for="st-season">Название турнира и сезона</label>
              <input id="st-season" name="seasonLabel" type="text" value="${esc(meta.seasonLabel)}" required />
            </div>
            <div class="form-row">
              <label for="st-round">Подпись тура / статуса</label>
              <input id="st-round" name="roundLabel" type="text" value="${esc(meta.roundLabel)}" required />
            </div>
            <div class="form-row form-checkbox-row">
              <label>
                <input type="checkbox" name="autoSyncEnabled" ${meta.autoSyncEnabled ? 'checked' : ''} />
                <span>Автообновлять таблицу при загрузке сайта</span>
              </label>
            </div>
          </div>

          <div class="admin-table-wrap">
            <table class="admin-edit-table">
              <thead>
                <tr>
                  <th>№</th>
                  <th>Клуб</th>
                  <th>Город</th>
                  <th>И</th>
                  <th>В</th>
                  <th>Н</th>
                  <th>П</th>
                  <th>ЗМ</th>
                  <th>ПМ</th>
                  <th>О</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${this.draftRows
                  .map(
                    (row, idx) => `
                      <tr class="${row.isLida ? 'is-lida-row' : ''}">
                        <td><input type="number" class="num-input" data-row-idx="${idx}" data-field="position" value="${esc(row.position)}" min="1" max="24" /></td>
                        <td><input type="text" class="text-input" data-row-idx="${idx}" data-field="team" value="${esc(row.team)}" /></td>
                        <td><input type="text" class="text-input city-input" data-row-idx="${idx}" data-field="city" value="${esc(row.city)}" /></td>
                        <td><input type="number" class="num-input" data-row-idx="${idx}" data-field="played" value="${esc(row.played)}" min="0" max="60" /></td>
                        <td><input type="number" class="num-input" data-row-idx="${idx}" data-field="won" value="${esc(row.won)}" min="0" max="60" /></td>
                        <td><input type="number" class="num-input" data-row-idx="${idx}" data-field="drawn" value="${esc(row.drawn)}" min="0" max="60" /></td>
                        <td><input type="number" class="num-input" data-row-idx="${idx}" data-field="lost" value="${esc(row.lost)}" min="0" max="60" /></td>
                        <td><input type="number" class="num-input" data-row-idx="${idx}" data-field="goalsFor" value="${esc(row.goalsFor)}" min="0" max="200" /></td>
                        <td><input type="number" class="num-input" data-row-idx="${idx}" data-field="goalsAgainst" value="${esc(row.goalsAgainst)}" min="0" max="200" /></td>
                        <td><input type="number" class="num-input pts-input" data-row-idx="${idx}" data-field="points" value="${esc(row.points)}" min="0" max="180" /></td>
                        <td><button type="button" class="btn-text-danger" data-del-standing="${idx}">✕</button></td>
                      </tr>
                    `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>

          <div class="admin-form-footer">
            <button type="submit" class="btn-primary" data-cursor="hover">
              Сохранить таблицу в Firestore
            </button>
          </div>
        </form>
      </div>
    `;
  }

  private renderMatchesTab(): string {
    const nm = this.store.nextMatch;
    const editingFix = this.store.fixtures.find((f) => f.id === this.editingFixtureId);

    return `
      <div class="admin-card">
        <div class="admin-card-head">
          <div>
            <h3>Главный матч (Анонс / Последняя игра)</h3>
            <p class="admin-sub">Отображается в верхнем блоке матч-центра на главной странице.</p>
          </div>
          <button
            type="button"
            class="btn-primary"
            id="btn-sync-matchcenter"
            data-cursor="hover"
            ${this.store.isSyncingMatchCenter ? 'disabled' : ''}
          >
            ${this.store.isSyncingMatchCenter ? 'Синхронизация…' : 'Синхронизировать матч-центр с сервера'}
          </button>
        </div>

        <form id="form-next-match" class="admin-form">
          <div class="admin-grid-3">
            <div class="form-row">
              <label>Турнир</label>
              <input name="tournament" type="text" value="${esc(nm.tournament)}" required />
            </div>
            <div class="form-row">
              <label>Тур</label>
              <input name="round" type="text" value="${esc(nm.round)}" required />
            </div>
            <div class="form-row">
              <label>Статус</label>
              <select name="status">
                <option value="finished" ${nm.status === 'finished' ? 'selected' : ''}>Завершён</option>
                <option value="upcoming" ${nm.status === 'upcoming' ? 'selected' : ''}>Предстоящий</option>
              </select>
            </div>
            <div class="form-row">
              <label>Хозяева</label>
              <input name="homeTeam" type="text" value="${esc(nm.homeTeam)}" required />
            </div>
            <div class="form-row">
              <label>Гости</label>
              <input name="awayTeam" type="text" value="${esc(nm.awayTeam)}" required />
            </div>
            <div class="form-row">
              <label>Стадион</label>
              <input name="venue" type="text" value="${esc(nm.venue)}" required />
            </div>
            <div class="form-row">
              <label>Дата</label>
              <input name="dateLabel" type="text" value="${esc(nm.dateLabel)}" required />
            </div>
            <div class="form-row">
              <label>Время</label>
              <input name="timeLabel" type="text" value="${esc(nm.timeLabel)}" required />
            </div>
            <div class="form-row admin-score-pair">
              <div>
                <label>Счёт хозяев</label>
                <input name="homeScore" type="number" min="0" max="50" value="${esc(nm.homeScore ?? 0)}" />
              </div>
              <div>
                <label>Счёт гостей</label>
                <input name="awayScore" type="number" min="0" max="50" value="${esc(nm.awayScore ?? 0)}" />
              </div>
            </div>
          </div>
          <div class="form-row">
            <label>Краткий итог / авторы голов</label>
            <input name="summaryNote" type="text" value="${esc(nm.summaryNote ?? '')}" />
          </div>
          <button type="submit" class="btn-primary" data-cursor="hover">Сохранить главный матч</button>
        </form>
      </div>

      <div class="admin-card">
        <h3>Календарь матчей ФК «Лида»</h3>
        <form id="form-fixture" class="admin-form">
          <input type="hidden" name="id" value="${esc(editingFix?.id ?? '')}" />
          <div class="admin-grid-3">
            <div class="form-row">
              <label>Турнир</label>
              <input name="tournament" type="text" value="${esc(editingFix?.tournament ?? 'Первая лига Беларуси 2026')}" required />
            </div>
            <div class="form-row">
              <label>Тур</label>
              <input name="round" type="text" value="${esc(editingFix?.round ?? '')}" placeholder="34-й тур" required />
            </div>
            <div class="form-row">
              <label>Статус</label>
              <select name="status">
                <option value="finished" ${(editingFix?.status ?? 'finished') === 'finished' ? 'selected' : ''}>Завершён</option>
                <option value="upcoming" ${editingFix?.status === 'upcoming' ? 'selected' : ''}>Предстоящий</option>
              </select>
            </div>
            <div class="form-row">
              <label>Хозяева</label>
              <input name="homeTeam" type="text" value="${esc(editingFix?.homeTeam ?? 'ФК «Лида»')}" required />
            </div>
            <div class="form-row">
              <label>Гости</label>
              <input name="awayTeam" type="text" value="${esc(editingFix?.awayTeam ?? '')}" required />
            </div>
            <div class="form-row">
              <label>Стадион</label>
              <input name="venue" type="text" value="${esc(editingFix?.venue ?? 'Стадион «Старт», Лида')}" required />
            </div>
            <div class="form-row">
              <label>Дата</label>
              <input name="dateLabel" type="text" value="${esc(editingFix?.dateLabel ?? '')}" placeholder="24 ноября 2026" required />
            </div>
            <div class="form-row">
              <label>Время</label>
              <input name="timeLabel" type="text" value="${esc(editingFix?.timeLabel ?? '14:00')}" />
            </div>
            <div class="form-row admin-score-pair">
              <div>
                <label>Голы (Х)</label>
                <input name="homeScore" type="number" min="0" max="50" value="${esc(editingFix?.homeScore ?? 0)}" />
              </div>
              <div>
                <label>Голы (Г)</label>
                <input name="awayScore" type="number" min="0" max="50" value="${esc(editingFix?.awayScore ?? 0)}" />
              </div>
            </div>
          </div>
          <div class="admin-grid-2">
            <div class="form-row">
              <label>Примечание (голы, серия)</label>
              <input name="note" type="text" value="${esc(editingFix?.note ?? '')}" />
            </div>
            <div class="form-row">
              <label>Порядок сортировки</label>
              <input name="sortOrder" type="number" min="0" max="999" value="${esc(editingFix?.sortOrder ?? this.store.fixtures.length + 1)}" />
            </div>
          </div>
          <div class="admin-actions-inline">
            <button type="submit" class="btn-primary" data-cursor="hover">
              ${editingFix ? 'Обновить матч' : 'Добавить матч в календарь'}
            </button>
            ${
              editingFix
                ? `<button type="button" class="btn-outline" id="btn-cancel-edit-fixture">Отмена</button>`
                : ''
            }
          </div>
        </form>

        <div class="admin-items-list">
          ${this.store.fixtures
            .map(
              (f) => `
                <div class="admin-item-row">
                  <div>
                    <strong>${esc(f.round)} · ${esc(f.homeTeam)} — ${esc(f.awayTeam)}</strong>
                    <div class="admin-item-meta">${esc(f.dateLabel)} · ${
                      f.status === 'finished'
                        ? `Счёт ${esc(f.homeScore ?? 0)}:${esc(f.awayScore ?? 0)}`
                        : `Начало ${esc(f.timeLabel)}`
                    }</div>
                  </div>
                  <div class="admin-actions-inline">
                    <button type="button" class="btn-outline" data-edit-fixture="${esc(f.id)}">Изменить</button>
                    <button type="button" class="btn-text-danger" data-del-fixture="${esc(f.id)}">Удалить</button>
                  </div>
                </div>
              `
            )
            .join('')}
        </div>
      </div>
    `;
  }

  private renderSquadTab(): string {
    const editing = this.store.players.find((p) => p.id === this.editingPlayerId);
    const currentPhoto =
      this.uploadedPlayerPhoto || (editing ? editing.photoSrc : '');

    return `
      <div class="admin-card">
        <h3>${editing ? `Редактировать игрока: ${esc(editing.fullName)}` : 'Добавить игрока / загрузить фото в рамку'}</h3>
        <form id="form-player" class="admin-form">
          <input type="hidden" name="id" value="${esc(editing?.id ?? '')}" />
          <div class="admin-grid-3">
            <div class="form-row">
              <label>Фамилия</label>
              <input name="lastName" type="text" value="${esc(editing?.lastName ?? '')}" required />
            </div>
            <div class="form-row">
              <label>Имя</label>
              <input name="firstName" type="text" value="${esc(editing?.firstName ?? '')}" required />
            </div>
            <div class="form-row">
              <label>Номер</label>
              <input name="number" type="text" maxlength="4" value="${esc(editing?.number ?? '')}" placeholder="05" required />
            </div>
            <div class="form-row">
              <label>Амплуа</label>
              <select name="role">
                ${PLAYER_ROLES.map(
                  (r) =>
                    `<option value="${esc(r)}" ${(editing?.role ?? 'Полузащитник') === r ? 'selected' : ''}>${esc(r)}</option>`
                ).join('')}
              </select>
            </div>
            <div class="form-row">
              <label>Дата рождения</label>
              <input name="birthDate" type="text" value="${esc(editing?.birthDate ?? '')}" placeholder="31.03.1994" required />
            </div>
            <div class="form-row">
              <label>Порядок в списке</label>
              <input name="sortOrder" type="number" min="0" max="999" value="${esc(editing?.sortOrder ?? this.store.players.length + 1)}" />
            </div>
          </div>

          <div class="admin-grid-2">
            <div class="form-row">
              <label>Загрузить фото игрока (PNG / JPG / WebP)</label>
              <input type="file" id="input-player-photo-file" accept="image/png,image/jpeg,image/webp" />
            </div>
            <div class="form-row">
              <label>Путь к фото (оставьте пустым для пустой рамки)</label>
              <input name="photoSrc" id="input-player-photo-src" type="text" value="${esc(currentPhoto)}" placeholder="Пустая рамка" />
            </div>
          </div>

          <div class="admin-actions-inline">
            <button type="submit" class="btn-primary" data-cursor="hover">
              ${editing ? 'Сохранить игрока' : 'Добавить игрока'}
            </button>
            ${
              editing
                ? `<button type="button" class="btn-outline" id="btn-cancel-edit-player">Сбросить</button>`
                : ''
            }
          </div>
        </form>

        <div class="admin-items-list">
          ${this.store.players
            .map(
              (p) => `
                <div class="admin-item-row">
                  <div>
                    <strong class="mono-num">№${esc(p.number)}</strong> · <strong>${esc(p.lastName)} ${esc(p.firstName)}</strong>
                    <div class="admin-item-meta">${esc(p.role)} · ${esc(p.birthDate)} · ${
                      safeImageSrc(p.photoSrc) ? 'Фото загружено' : 'Пустая рамка'
                    }</div>
                  </div>
                  <div class="admin-actions-inline">
                    <button type="button" class="btn-outline" data-edit-player="${esc(p.id)}">Изменить / Фото</button>
                    <button type="button" class="btn-text-danger" data-del-player="${esc(p.id)}">Удалить</button>
                  </div>
                </div>
              `
            )
            .join('')}
        </div>
      </div>
    `;
  }

  private renderNewsTab(): string {
    const editing = this.store.news.find((n) => n.id === this.editingNewsId);
    const currentPhoto =
      this.uploadedNewsPhoto || (editing ? editing.imageSrc : '');

    return `
      <div class="admin-card">
        <h3>${editing ? 'Редактировать публикацию' : 'Добавить новость клуба или ДЮСШ'}</h3>
        <form id="form-news" class="admin-form">
          <input type="hidden" name="id" value="${esc(editing?.id ?? '')}" />
          <div class="admin-grid-3">
            <div class="form-row">
              <label>Раздел</label>
              <select name="section">
                <option value="club" ${(editing?.section ?? 'club') === 'club' ? 'selected' : ''}>Главная · Новости клуба</option>
                <option value="dyussh" ${editing?.section === 'dyussh' ? 'selected' : ''}>Вкладка ДЮСШ</option>
              </select>
            </div>
            <div class="form-row">
              <label>Рубрика</label>
              <input name="categoryLabel" type="text" value="${esc(editing?.categoryLabel ?? 'Новости клуба')}" required />
            </div>
            <div class="form-row">
              <label>Дата публикации (YYYY-MM-DD)</label>
              <input name="isoDate" type="date" value="${esc(editing?.isoDate ?? new Date().toISOString().slice(0, 10))}" required />
            </div>
          </div>
          <div class="admin-grid-2">
            <div class="form-row">
              <label>Отображаемая дата</label>
              <input name="date" type="text" value="${esc(editing?.date ?? 'Ноябрь 2026')}" required />
            </div>
            <div class="form-row form-checkbox-row">
              <label>
                <input type="checkbox" name="featured" ${editing?.featured ? 'checked' : ''} />
                <span>Выделить как главную новость</span>
              </label>
            </div>
          </div>
          <div class="form-row">
            <label>Заголовок</label>
            <input name="title" type="text" value="${esc(editing?.title ?? '')}" required />
          </div>
          <div class="form-row">
            <label>Лид (краткое описание)</label>
            <input name="lead" type="text" value="${esc(editing?.lead ?? '')}" required />
          </div>
          <div class="form-row">
            <label>Текст новости (абзацы через пустую строку)</label>
            <textarea name="body" rows="5" required>${esc((editing?.paragraphs ?? []).join('\n\n'))}</textarea>
          </div>
          <div class="admin-grid-2">
            <div class="form-row">
              <label>Фотография (необязательно — иначе останется рамка)</label>
              <input type="file" id="input-news-photo-file" accept="image/png,image/jpeg,image/webp" />
            </div>
            <div class="form-row">
              <label>URL фото (пусто = рамка)</label>
              <input name="imageSrc" id="input-news-photo-src" type="text" value="${esc(currentPhoto)}" placeholder="Пустая рамка" />
            </div>
          </div>
          <div class="admin-actions-inline">
            <button type="submit" class="btn-primary" data-cursor="hover">
              ${editing ? 'Обновить новость' : 'Опубликовать'}
            </button>
            ${
              editing
                ? `<button type="button" class="btn-outline" id="btn-cancel-edit-news">Сбросить</button>`
                : ''
            }
          </div>
        </form>

        <div class="admin-items-list">
          ${this.store.news
            .map(
              (n) => `
                <div class="admin-item-row">
                  <div>
                    <strong>${esc(n.title)}</strong>
                    <div class="admin-item-meta">${esc(n.section === 'dyussh' ? 'ДЮСШ' : 'Клуб')} · ${esc(n.categoryLabel)} · ${esc(n.date)}</div>
                  </div>
                  <div class="admin-actions-inline">
                    <button type="button" class="btn-outline" data-edit-news="${esc(n.id)}">Изменить</button>
                    <button type="button" class="btn-text-danger" data-del-news="${esc(n.id)}">Удалить</button>
                  </div>
                </div>
              `
            )
            .join('')}
        </div>
      </div>
    `;
  }

  private renderStoreTab(): string {
    const editing = this.store.storeKits.find((k) => k.id === this.editingKitId);
    const currentImg =
      this.uploadedKitPhoto || (editing ? editing.imageSrc : '');

    return `
      <div class="admin-card">
        <h3>${editing ? `Редактировать товар: ${esc(editing.shortTitle)}` : 'Добавить форму / товар в магазин'}</h3>
        <form id="form-kit" class="admin-form">
          <input type="hidden" name="id" value="${esc(editing?.id ?? '')}" />
          <div class="admin-grid-3">
            <div class="form-row">
              <label>Полное название</label>
              <input name="name" type="text" value="${esc(editing?.name ?? '')}" required />
            </div>
            <div class="form-row">
              <label>Короткий заголовок</label>
              <input name="shortTitle" type="text" value="${esc(editing?.shortTitle ?? '')}" required />
            </div>
            <div class="form-row">
              <label>Тип комплекта</label>
              <select name="kitType">
                ${KIT_TYPES.map(
                  (t) =>
                    `<option value="${t.value}" ${(editing?.kitType ?? 'home') === t.value ? 'selected' : ''}>${esc(t.label)}</option>`
                ).join('')}
              </select>
            </div>
            <div class="form-row">
              <label>Цена (BYN)</label>
              <input name="priceByn" type="number" min="1" max="10000" value="${esc(editing?.priceByn ?? 125)}" required />
            </div>
            <div class="form-row">
              <label>Размеры (через запятую)</label>
              <input name="sizes" type="text" value="${esc((editing?.sizes ?? ['S', 'M', 'L', 'XL']).join(', '))}" required />
            </div>
            <div class="form-row">
              <label>Порядок</label>
              <input name="sortOrder" type="number" min="0" max="999" value="${esc(editing?.sortOrder ?? this.store.storeKits.length + 1)}" />
            </div>
          </div>
          <div class="form-row">
            <label>Описание</label>
            <input name="description" type="text" value="${esc(editing?.description ?? '')}" required />
          </div>
          <div class="admin-grid-3">
            <div class="form-row">
              <label>Загрузить изображение</label>
              <input type="file" id="input-kit-photo-file" accept="image/png,image/jpeg,image/webp" />
            </div>
            <div class="form-row">
              <label>URL изображения</label>
              <input name="imageSrc" id="input-kit-photo-src" type="text" value="${esc(currentImg)}" />
            </div>
            <div class="form-row form-checkbox-row">
              <label>
                <input type="checkbox" name="inStock" ${editing?.inStock ?? true ? 'checked' : ''} />
                <span>Товар в наличии</span>
              </label>
            </div>
          </div>
          <div class="admin-actions-inline">
            <button type="submit" class="btn-primary" data-cursor="hover">
              ${editing ? 'Сохранить товар' : 'Добавить в магазин'}
            </button>
            ${
              editing
                ? `<button type="button" class="btn-outline" id="btn-cancel-edit-kit">Отмена</button>`
                : ''
            }
          </div>
        </form>

        <div class="admin-items-list">
          ${this.store.storeKits
            .map(
              (k) => `
                <div class="admin-item-row">
                  <div>
                    <strong>${esc(k.name)}</strong>
                    <div class="admin-item-meta mono-num">${esc(k.priceByn)} BYN · ${esc(k.sizes.join(', '))}</div>
                  </div>
                  <div class="admin-actions-inline">
                    <button type="button" class="btn-outline" data-edit-kit="${esc(k.id)}">Изменить</button>
                    <button type="button" class="btn-text-danger" data-del-kit="${esc(k.id)}">Удалить</button>
                  </div>
                </div>
              `
            )
            .join('')}
        </div>
      </div>

      <div class="admin-card">
        <h3>Заявки болельщиков (${esc(this.store.allOrders.length)})</h3>
        ${
          this.store.allOrders.length === 0
            ? `<p class="admin-sub">Заявок пока нет.</p>`
            : `<div class="admin-items-list">
                 ${this.store.allOrders
                   .map((o) => {
                     const items = o.items
                       .map((i) => `${i.name} (${i.size}) ×${i.qty}`)
                       .join(', ');
                     return `
                       <div class="admin-item-row">
                         <div>
                           <strong>#${esc(o.id.slice(-6).toUpperCase())} · ${esc(o.customerName)} · ${esc(o.phone)}</strong>
                           <div class="admin-item-meta">${esc(items)} — <strong class="mono-num">${esc(o.totalByn)} BYN</strong></div>
                           ${o.comment ? `<div class="admin-item-meta">Комментарий: ${esc(o.comment)}</div>` : ''}
                         </div>
                         <select class="order-status-select" data-order-status="${esc(o.id)}">
                           ${ORDER_STATUSES.map(
                             (s) =>
                               `<option value="${s.value}" ${o.status === s.value ? 'selected' : ''}>${esc(s.label)}</option>`
                           ).join('')}
                         </select>
                       </div>
                     `;
                   })
                   .join('')}
               </div>`
        }
      </div>
    `;
  }

  private renderClubTab(): string {
    const c = this.store.contacts;
    return `
      <div class="admin-card">
        <h3>Контакты клуба и режим работы магазина</h3>
        <form id="form-contacts" class="admin-form">
          <div class="admin-grid-2">
            <div class="form-row">
              <label>Стадион</label>
              <input name="stadiumName" type="text" value="${esc(c.stadiumName)}" required />
            </div>
            <div class="form-row">
              <label>Адрес стадиона</label>
              <input name="stadiumAddress" type="text" value="${esc(c.stadiumAddress)}" required />
            </div>
            <div class="form-row">
              <label>Вместимость</label>
              <input name="capacity" type="text" value="${esc(c.capacity)}" required />
            </div>
            <div class="form-row">
              <label>Телефон</label>
              <input name="phone" type="text" value="${esc(c.phone)}" required />
            </div>
            <div class="form-row">
              <label>E-mail</label>
              <input name="email" type="email" value="${esc(c.email)}" required />
            </div>
            <div class="form-row">
              <label>Адрес магазина</label>
              <input name="shopAddress" type="text" value="${esc(c.shopAddress)}" required />
            </div>
          </div>
          <div class="form-row">
            <label>График работы магазина</label>
            <input name="shopSchedule" type="text" value="${esc(c.shopSchedule)}" required />
          </div>
          <button type="submit" class="btn-primary" data-cursor="hover">Сохранить контакты</button>
        </form>
      </div>

      <div class="admin-card">
        <h3>Администраторы портала</h3>
        <p class="admin-sub">Главный администратор по умолчанию: <strong>${esc(BOOTSTRAPPED_ADMIN_EMAIL)}</strong></p>
        <form id="form-add-admin" class="admin-form">
          <div class="admin-grid-3">
            <div class="form-row">
              <label>Firebase UID</label>
              <input name="uid" type="text" required placeholder="Скопируйте UID пользователя" />
            </div>
            <div class="form-row">
              <label>Google E-mail</label>
              <input name="email" type="email" required placeholder="editor@fclida.by" />
            </div>
            <div class="form-row">
              <label>Имя</label>
              <input name="displayName" type="text" placeholder="Пресс-служба ФК «Лида»" />
            </div>
          </div>
          <button type="submit" class="btn-primary" data-cursor="hover">Добавить администратора</button>
        </form>

        <div class="admin-items-list">
          ${this.store.admins
            .map(
              (a) => `
                <div class="admin-item-row">
                  <div>
                    <strong>${esc(a.displayName || a.email)}</strong>
                    <div class="admin-item-meta mono-num">${esc(a.email)} · UID: ${esc(a.uid)}</div>
                  </div>
                  <button type="button" class="btn-text-danger" data-del-admin="${esc(a.uid)}">Удалить</button>
                </div>
              `
            )
            .join('')}
        </div>
      </div>
    `;
  }

  private bindEvents(): void {
    this.host.addEventListener('click', async (e) => {
      const target = e.target as HTMLElement;

      if (target.closest('#btn-admin-signin')) {
        try {
          await signInWithGooglePopup();
          this.feedbackText = '';
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          this.setFeedback(
            msg.includes('unauthorized-domain')
              ? 'Этот домен нужно добавить в Firebase Console → Authentication → Settings → Authorized domains.'
              : 'Ошибка входа через Google.',
            'err'
          );
        }
        return;
      }

      if (target.closest('#btn-admin-signout')) {
        await signOutUser();
        this.feedbackText = '';
        return;
      }

      const tabBtn = target.closest<HTMLButtonElement>('[data-admin-tab]');
      if (tabBtn && tabBtn.dataset.adminTab) {
        this.activeTab = tabBtn.dataset.adminTab as AdminTab;
        this.feedbackText = '';
        if (this.activeTab === 'standings') this.syncDraftRowsFromStore();
        this.render();
        return;
      }

      // Standings buttons
      if (target.closest('#btn-sync-standings')) {
        try {
          const msg = await this.store.forceSyncStandings();
          this.syncDraftRowsFromStore();
          this.setFeedback(msg, 'ok');
        } catch (err) {
          this.setFeedback(
            err instanceof Error ? err.message : 'Ошибка синхронизации таблицы.',
            'err'
          );
        }
        return;
      }

      if (target.closest('#btn-sort-standings')) {
        this.draftRows.sort((a, b) => {
          if (b.points !== a.points) return b.points - a.points;
          const gdB = b.goalsFor - b.goalsAgainst;
          const gdA = a.goalsFor - a.goalsAgainst;
          if (gdB !== gdA) return gdB - gdA;
          return b.won - a.won;
        });
        this.draftRows = this.draftRows.map((r, i) => ({...r, position: i + 1}));
        this.render();
        return;
      }

      if (target.closest('#btn-add-standing-row')) {
        const pos = this.draftRows.length + 1;
        this.draftRows.push({
          position: pos,
          clubId: `club-${pos}`,
          team: 'Новый клуб',
          city: 'Беларусь',
          played: 0,
          won: 0,
          drawn: 0,
          lost: 0,
          goalsFor: 0,
          goalsAgainst: 0,
          points: 0,
          zone: 'mid',
          isLida: false,
        });
        this.render();
        return;
      }

      const delRowBtn = target.closest<HTMLButtonElement>('[data-del-standing]');
      if (delRowBtn) {
        const idx = Number(delRowBtn.dataset.delStanding);
        if (Number.isFinite(idx)) {
          this.draftRows.splice(idx, 1);
          this.draftRows = this.draftRows.map((r, i) => ({...r, position: i + 1}));
          this.render();
        }
        return;
      }

      // Match center sync & fixtures edit/delete
      if (target.closest('#btn-sync-matchcenter')) {
        try {
          const msg = await this.store.forceSyncMatchCenter();
          this.setFeedback(msg, 'ok');
        } catch (err) {
          this.setFeedback(
            err instanceof Error ? err.message : 'Ошибка синхронизации матч-центра.',
            'err'
          );
        }
        return;
      }

      const editFix = target.closest<HTMLButtonElement>('[data-edit-fixture]');
      if (editFix?.dataset.editFixture) {
        this.editingFixtureId = editFix.dataset.editFixture;
        this.render();
        return;
      }
      if (target.closest('#btn-cancel-edit-fixture')) {
        this.editingFixtureId = '';
        this.render();
        return;
      }
      const delFix = target.closest<HTMLButtonElement>('[data-del-fixture]');
      if (delFix?.dataset.delFixture) {
        await this.store.deleteFixture(delFix.dataset.delFixture);
        this.setFeedback('Матч удалён из календаря.', 'ok');
        return;
      }

      // Players edit/delete
      const editPlayer = target.closest<HTMLButtonElement>('[data-edit-player]');
      if (editPlayer?.dataset.editPlayer) {
        this.editingPlayerId = editPlayer.dataset.editPlayer;
        this.uploadedPlayerPhoto = '';
        this.render();
        return;
      }
      if (target.closest('#btn-cancel-edit-player')) {
        this.editingPlayerId = '';
        this.uploadedPlayerPhoto = '';
        this.render();
        return;
      }
      const delPlayer = target.closest<HTMLButtonElement>('[data-del-player]');
      if (delPlayer?.dataset.delPlayer) {
        await this.store.deletePlayer(delPlayer.dataset.delPlayer);
        this.setFeedback('Игрок удалён из состава.', 'ok');
        return;
      }

      // News edit/delete
      const editNews = target.closest<HTMLButtonElement>('[data-edit-news]');
      if (editNews?.dataset.editNews) {
        this.editingNewsId = editNews.dataset.editNews;
        this.uploadedNewsPhoto = '';
        this.render();
        return;
      }
      if (target.closest('#btn-cancel-edit-news')) {
        this.editingNewsId = '';
        this.uploadedNewsPhoto = '';
        this.render();
        return;
      }
      const delNews = target.closest<HTMLButtonElement>('[data-del-news]');
      if (delNews?.dataset.delNews) {
        await this.store.deleteNewsArticle(delNews.dataset.delNews);
        this.setFeedback('Публикация удалена.', 'ok');
        return;
      }

      // Kits edit/delete
      const editKit = target.closest<HTMLButtonElement>('[data-edit-kit]');
      if (editKit?.dataset.editKit) {
        this.editingKitId = editKit.dataset.editKit;
        this.uploadedKitPhoto = '';
        this.render();
        return;
      }
      if (target.closest('#btn-cancel-edit-kit')) {
        this.editingKitId = '';
        this.uploadedKitPhoto = '';
        this.render();
        return;
      }
      const delKit = target.closest<HTMLButtonElement>('[data-del-kit]');
      if (delKit?.dataset.delKit) {
        await this.store.deleteStoreKit(delKit.dataset.delKit);
        this.setFeedback('Товар удалён из магазина.', 'ok');
        return;
      }

      // Admin delete
      const delAdmin = target.closest<HTMLButtonElement>('[data-del-admin]');
      if (delAdmin?.dataset.delAdmin) {
        await this.store.removeAdmin(delAdmin.dataset.delAdmin);
        this.setFeedback('Администратор удалён.', 'ok');
      }
    });

    // Live edits for standings table + file uploads + order status dropdowns
    this.host.addEventListener('change', async (e) => {
      const target = e.target as HTMLInputElement | HTMLSelectElement;

      if (target.dataset.rowIdx !== undefined && target.dataset.field) {
        const idx = Number(target.dataset.rowIdx);
        const row = this.draftRows[idx];
        if (!row) return;
        const field = target.dataset.field as keyof LeagueStandingRow;
        if (field === 'team' || field === 'city') {
          row[field] = target.value;
          if (field === 'team') row.isLida = /лида/i.test(target.value);
        } else if (
          field === 'position' ||
          field === 'played' ||
          field === 'won' ||
          field === 'drawn' ||
          field === 'lost' ||
          field === 'goalsFor' ||
          field === 'goalsAgainst' ||
          field === 'points'
        ) {
          row[field] = Number(target.value) || 0;
        }
        return;
      }

      if (target.dataset.orderStatus) {
        const status = target.value as OrderStatus;
        try {
          await this.store.updateOrderStatus(target.dataset.orderStatus, status);
          this.setFeedback('Статус заявки обновлён.', 'ok');
        } catch {
          this.setFeedback('Не удалось обновить статус заявки.', 'err');
        }
        return;
      }

      if (target instanceof HTMLInputElement && target.type === 'file' && target.files?.[0]) {
        const file = target.files[0];
        try {
          if (target.id === 'input-player-photo-file') {
            this.uploadedPlayerPhoto = await processImageFileForUpload(file, 'portrait');
            const urlInput = document.getElementById('input-player-photo-src') as HTMLInputElement | null;
            if (urlInput) urlInput.value = this.uploadedPlayerPhoto;
            this.setFeedback('Фото игрока обработано. Нажмите «Сохранить игрока».', 'ok');
          } else if (target.id === 'input-news-photo-file') {
            this.uploadedNewsPhoto = await processImageFileForUpload(file, 'news');
            const urlInput = document.getElementById('input-news-photo-src') as HTMLInputElement | null;
            if (urlInput) urlInput.value = this.uploadedNewsPhoto;
            this.setFeedback('Изображение новости загружено. Нажмите «Сохранить».', 'ok');
          } else if (target.id === 'input-kit-photo-file') {
            this.uploadedKitPhoto = await processImageFileForUpload(file, 'kit-png');
            const urlInput = document.getElementById('input-kit-photo-src') as HTMLInputElement | null;
            if (urlInput) urlInput.value = this.uploadedKitPhoto;
            this.setFeedback('Изображение товара загружено. Нажмите «Сохранить».', 'ok');
          }
        } catch (err) {
          this.setFeedback(
            err instanceof Error ? err.message : 'Ошибка обработки изображения.',
            'err'
          );
        }
      }
    });

    // Form submissions
    this.host.addEventListener('submit', async (e) => {
      const form = e.target as HTMLFormElement;
      if (!form || !form.id) return;
      e.preventDefault();
      const fd = new FormData(form);

      try {
        if (form.id === 'form-standings-editor') {
          await this.store.saveStandingsTable({
            seasonLabel: String(fd.get('seasonLabel') || ''),
            roundLabel: String(fd.get('roundLabel') || ''),
            autoSyncEnabled: fd.get('autoSyncEnabled') === 'on',
            lastSyncedIso: new Date().toISOString(),
            sourceNote: 'Сохранено вручную в админ-панели ФК «Лида»',
            sources: this.store.standingsMeta.sources,
            rows: this.draftRows,
          });
          this.syncDraftRowsFromStore();
          this.setFeedback('Турнирная таблица сохранена в Firestore.', 'ok');
        } else if (form.id === 'form-next-match') {
          const status = fd.get('status') === 'upcoming' ? 'upcoming' : 'finished';
          await this.store.saveNextMatch({
            tournament: String(fd.get('tournament') || ''),
            round: String(fd.get('round') || ''),
            homeTeam: String(fd.get('homeTeam') || ''),
            awayTeam: String(fd.get('awayTeam') || ''),
            venue: String(fd.get('venue') || ''),
            dateLabel: String(fd.get('dateLabel') || ''),
            timeLabel: String(fd.get('timeLabel') || ''),
            status,
            homeScore: status === 'finished' ? Number(fd.get('homeScore') || 0) : undefined,
            awayScore: status === 'finished' ? Number(fd.get('awayScore') || 0) : undefined,
            summaryNote: String(fd.get('summaryNote') || ''),
          });
          this.setFeedback('Главный матч обновлён.', 'ok');
        } else if (form.id === 'form-fixture') {
          const status = fd.get('status') === 'upcoming' ? 'upcoming' : 'finished';
          const fixture: MatchFixture = {
            id: String(fd.get('id') || ''),
            tournament: String(fd.get('tournament') || ''),
            round: String(fd.get('round') || ''),
            dateLabel: String(fd.get('dateLabel') || ''),
            timeLabel: String(fd.get('timeLabel') || ''),
            homeTeam: String(fd.get('homeTeam') || ''),
            awayTeam: String(fd.get('awayTeam') || ''),
            venue: String(fd.get('venue') || ''),
            status,
            homeScore: status === 'finished' ? Number(fd.get('homeScore') || 0) : undefined,
            awayScore: status === 'finished' ? Number(fd.get('awayScore') || 0) : undefined,
            note: String(fd.get('note') || ''),
            sortOrder: Number(fd.get('sortOrder') || 1),
          };
          await this.store.saveFixture(fixture);
          this.editingFixtureId = '';
          this.setFeedback('Матч сохранён в календаре.', 'ok');
        } else if (form.id === 'form-player') {
          const lastName = String(fd.get('lastName') || '').trim();
          const firstName = String(fd.get('firstName') || '').trim();
          const player: PlayerData = {
            id: String(fd.get('id') || ''),
            fullName: `${lastName} ${firstName}`.trim(),
            firstName,
            lastName,
            number: String(fd.get('number') || '00'),
            role: (fd.get('role') as PlayerRole) || 'Полузащитник',
            birthDate: String(fd.get('birthDate') || ''),
            photoSrc: String(fd.get('photoSrc') || ''),
            sortOrder: Number(fd.get('sortOrder') || 99),
          };
          await this.store.savePlayer(player);
          this.editingPlayerId = '';
          this.uploadedPlayerPhoto = '';
          this.setFeedback(`Игрок ${player.fullName} сохранён.`, 'ok');
        } else if (form.id === 'form-news') {
          const bodyRaw = String(fd.get('body') || '');
          const paragraphs = bodyRaw
            .split(/\n\s*\n/)
            .map((p) => p.trim())
            .filter(Boolean);
          const section = fd.get('section') === 'dyussh' ? 'dyussh' : 'club';
          const article: NewsArticle = {
            id: String(fd.get('id') || ''),
            section,
            category: section,
            categoryLabel: String(fd.get('categoryLabel') || 'Новости'),
            date: String(fd.get('date') || ''),
            isoDate: String(fd.get('isoDate') || new Date().toISOString().slice(0, 10)),
            title: String(fd.get('title') || ''),
            lead: String(fd.get('lead') || ''),
            paragraphs,
            imageSrc: String(fd.get('imageSrc') || ''),
            featured: fd.get('featured') === 'on',
          };
          await this.store.saveNewsArticle(article);
          this.editingNewsId = '';
          this.uploadedNewsPhoto = '';
          this.setFeedback('Публикация сохранена.', 'ok');
        } else if (form.id === 'form-kit') {
          const sizes = String(fd.get('sizes') || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          const kit: StoreKitItem = {
            id: String(fd.get('id') || ''),
            name: String(fd.get('name') || ''),
            shortTitle: String(fd.get('shortTitle') || ''),
            kitType: (fd.get('kitType') as KitType) || 'home',
            priceByn: Number(fd.get('priceByn') || 125),
            description: String(fd.get('description') || ''),
            sizes,
            imageSrc: String(fd.get('imageSrc') || ''),
            inStock: fd.get('inStock') === 'on',
            sortOrder: Number(fd.get('sortOrder') || 1),
          };
          await this.store.saveStoreKit(kit);
          this.editingKitId = '';
          this.uploadedKitPhoto = '';
          this.setFeedback('Товар магазина сохранён.', 'ok');
        } else if (form.id === 'form-contacts') {
          await this.store.saveContacts({
            stadiumName: String(fd.get('stadiumName') || ''),
            stadiumAddress: String(fd.get('stadiumAddress') || ''),
            capacity: String(fd.get('capacity') || ''),
            phone: String(fd.get('phone') || ''),
            email: String(fd.get('email') || ''),
            shopAddress: String(fd.get('shopAddress') || ''),
            shopSchedule: String(fd.get('shopSchedule') || ''),
          });
          this.setFeedback('Контакты клуба обновлены.', 'ok');
        } else if (form.id === 'form-add-admin') {
          await this.store.addAdmin(
            String(fd.get('uid') || ''),
            String(fd.get('email') || ''),
            String(fd.get('displayName') || '')
          );
          this.setFeedback('Новый администратор добавлен.', 'ok');
        }
      } catch (err) {
        this.setFeedback(
          err instanceof Error ? err.message : 'Ошибка сохранения данных в Firestore.',
          'err'
        );
      }
    });
  }
}
