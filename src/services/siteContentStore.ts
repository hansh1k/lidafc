import {onAuthStateChanged, type User} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  CLUB_META,
  CLUB_SOCIALS,
  SQUAD_PLAYERS,
  type PlayerData,
  type SocialLinkItem,
} from '../data/clubData.ts';
import {
  FIRST_LEAGUE_STANDINGS,
  LIDA_MATCH_CALENDAR,
  NEXT_MATCH_PREVIEW,
  type LeagueStandingRow,
  type MatchFixture,
  type NextMatchPreview,
} from '../data/matchCenterData.ts';
import {INITIAL_NEWS, type NewsArticle} from '../data/pagesData.ts';
import {
  CLUB_SHOP_INFO,
  STORE_KITS,
  type StoreKitItem,
} from '../data/storeData.ts';
import {safeHttpUrl, safeImageSrc, slugifyId} from '../utils/sanitize.ts';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  getFreshIdToken,
  handleFirestoreError,
  testFirestoreConnection,
} from './firebase.ts';

export interface GroundingSource {
  title: string;
  url: string;
}

export interface StandingsMeta {
  seasonLabel: string;
  roundLabel: string;
  autoSyncEnabled: boolean;
  lastSyncedIso: string;
  sourceNote: string;
  sources: GroundingSource[];
}

export interface StoreOrderLine {
  kitId: string;
  name: string;
  size: string;
  qty: number;
  priceByn: number;
}

export type OrderStatus = 'new' | 'confirmed' | 'ready' | 'completed' | 'cancelled';

export interface StoreOrder {
  id: string;
  userId: string;
  userEmail: string;
  customerName: string;
  phone: string;
  comment: string;
  items: StoreOrderLine[];
  totalByn: number;
  status: OrderStatus;
  createdAtIso: string;
}

export interface AdminUserRecord {
  uid: string;
  email: string;
  displayName: string;
  role: 'admin';
  createdBy: string;
}

export interface ClubContactsConfig {
  stadiumName: string;
  stadiumAddress: string;
  capacity: string;
  phone: string;
  email: string;
  shopAddress: string;
  shopSchedule: string;
}

export type StoreListener = () => void;

export class SiteContentStore {
  public currentUser: User | null = null;
  public authReady = false;
  public isAdmin = false;
  public isSyncingStandings = false;
  public isSyncingMatchCenter = false;

  public players: PlayerData[] = [...SQUAD_PLAYERS];
  public news: NewsArticle[] = [...INITIAL_NEWS];
  public nextMatch: NextMatchPreview = {...NEXT_MATCH_PREVIEW};
  public standings: LeagueStandingRow[] = [...FIRST_LEAGUE_STANDINGS];
  public standingsMeta: StandingsMeta = {
    seasonLabel: 'Первая лига Беларуси 2026',
    roundLabel: 'Итоговая таблица · 34 тура',
    autoSyncEnabled: true,
    lastSyncedIso: '',
    sourceNote: 'Официальные итоги сезона 2026 · Автообновление и ручное редактирование',
    sources: [],
  };
  public fixtures: MatchFixture[] = [...LIDA_MATCH_CALENDAR];
  public storeKits: StoreKitItem[] = [...STORE_KITS];
  public myOrders: StoreOrder[] = [];
  public allOrders: StoreOrder[] = [];
  public admins: AdminUserRecord[] = [];
  public socials: SocialLinkItem[] = [...CLUB_SOCIALS];
  public contacts: ClubContactsConfig = {
    stadiumName: CLUB_META.stadiumName,
    stadiumAddress: CLUB_META.stadiumAddress,
    capacity: CLUB_META.capacity,
    phone: CLUB_META.phone,
    email: CLUB_META.email,
    shopAddress: CLUB_SHOP_INFO.address,
    shopSchedule: CLUB_SHOP_INFO.schedule,
  };

  private listeners = new Set<StoreListener>();
  private initialized = false;

  public subscribe(listener: StoreListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const fn of this.listeners) {
      try {
        fn();
      } catch (err) {
        console.error('Store listener error:', err);
      }
    }
  }

  public async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    void testFirestoreConnection();

    onAuthStateChanged(auth, async (user) => {
      this.currentUser = user;
      this.authReady = true;
      await this.evaluateAdminStatus(user);
      await this.loadUserOrders();
      if (this.isAdmin) {
        await Promise.all([this.loadAllOrders(), this.loadAdmins()]);
      } else {
        this.allOrders = [];
        this.admins = [];
      }
      this.emit();
    });

    await this.loadPublicContent();

    // Background keyless/cached auto-refresh for standings if enabled and not manually locked
    if (this.standingsMeta.autoSyncEnabled) {
      void this.tryAutoRefreshStandingsOnLoad();
    }
  }

  private async evaluateAdminStatus(user: User | null): Promise<void> {
    if (!user || !user.emailVerified) {
      this.isAdmin = false;
      return;
    }
    if (user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
      this.isAdmin = true;
      return;
    }
    try {
      const snap = await getDoc(doc(db, 'admins', user.uid));
      this.isAdmin = snap.exists();
    } catch {
      this.isAdmin = false;
    }
  }

  public async loadPublicContent(): Promise<void> {
    try {
      const [
        playersSnap,
        newsSnap,
        nextMatchSnap,
        standingsSnap,
        fixturesSnap,
        kitsSnap,
        contactsSnap,
      ] = await Promise.all([
        getDocs(query(collection(db, 'players'), orderBy('sortOrder', 'asc'))),
        getDocs(query(collection(db, 'news'), orderBy('isoDate', 'desc'))),
        getDoc(doc(db, 'matchCenter', 'nextMatch')),
        getDoc(doc(db, 'matchCenter', 'standings')),
        getDocs(query(collection(db, 'fixtures'), orderBy('sortOrder', 'asc'))),
        getDocs(query(collection(db, 'storeKits'), orderBy('sortOrder', 'asc'))),
        getDoc(doc(db, 'siteConfig', 'clubContacts')),
      ]);

      if (!playersSnap.empty) {
        this.players = playersSnap.docs.map((d) => {
          const data = d.data() as Partial<PlayerData>;
          return {
            id: d.id,
            fullName: String(data.fullName ?? ''),
            firstName: String(data.firstName ?? ''),
            lastName: String(data.lastName ?? ''),
            number: String(data.number ?? '00'),
            role: (data.role as PlayerData['role']) ?? 'Полузащитник',
            birthDate: String(data.birthDate ?? ''),
            photoSrc: safeImageSrc(data.photoSrc),
            sortOrder: Number(data.sortOrder ?? 99),
          };
        });
      }

      if (!newsSnap.empty) {
        this.news = newsSnap.docs.map((d) => {
          const data = d.data() as Partial<NewsArticle>;
          return {
            id: d.id,
            section: data.section === 'dyussh' ? 'dyussh' : 'club',
            category: String(data.category ?? 'club'),
            categoryLabel: String(data.categoryLabel ?? 'Новости'),
            date: String(data.date ?? ''),
            isoDate: String(data.isoDate ?? '2026-11-01'),
            title: String(data.title ?? ''),
            lead: String(data.lead ?? ''),
            paragraphs: Array.isArray(data.paragraphs)
              ? data.paragraphs.map((p) => String(p))
              : [],
            imageSrc: safeImageSrc(data.imageSrc),
            featured: Boolean(data.featured),
          };
        });
      }

      if (nextMatchSnap.exists()) {
        const nm = nextMatchSnap.data() as Partial<NextMatchPreview>;
        this.nextMatch = {
          tournament: String(nm.tournament ?? NEXT_MATCH_PREVIEW.tournament),
          round: String(nm.round ?? NEXT_MATCH_PREVIEW.round),
          homeTeam: String(nm.homeTeam ?? NEXT_MATCH_PREVIEW.homeTeam),
          awayTeam: String(nm.awayTeam ?? NEXT_MATCH_PREVIEW.awayTeam),
          venue: String(nm.venue ?? NEXT_MATCH_PREVIEW.venue),
          dateLabel: String(nm.dateLabel ?? NEXT_MATCH_PREVIEW.dateLabel),
          timeLabel: String(nm.timeLabel ?? NEXT_MATCH_PREVIEW.timeLabel),
          kickoffIso: nm.kickoffIso ? String(nm.kickoffIso) : undefined,
          status: nm.status === 'upcoming' ? 'upcoming' : 'finished',
          homeScore: typeof nm.homeScore === 'number' ? nm.homeScore : undefined,
          awayScore: typeof nm.awayScore === 'number' ? nm.awayScore : undefined,
          summaryNote: nm.summaryNote ? String(nm.summaryNote) : '',
        };
      }

      if (standingsSnap.exists()) {
        const st = standingsSnap.data() as {
          seasonLabel?: string;
          roundLabel?: string;
          autoSyncEnabled?: boolean;
          lastSyncedIso?: string;
          sourceNote?: string;
          sources?: GroundingSource[];
          rows?: LeagueStandingRow[];
        };
        if (Array.isArray(st.rows) && st.rows.length > 0) {
          this.standings = st.rows.map((r, idx) => ({
            position: Number(r.position ?? idx + 1),
            clubId: String(r.clubId ?? `club-${idx + 1}`),
            team: String(r.team ?? ''),
            city: String(r.city ?? ''),
            played: Number(r.played ?? 0),
            won: Number(r.won ?? 0),
            drawn: Number(r.drawn ?? 0),
            lost: Number(r.lost ?? 0),
            goalsFor: Number(r.goalsFor ?? 0),
            goalsAgainst: Number(r.goalsAgainst ?? 0),
            points: Number(r.points ?? 0),
            zone: r.zone ?? 'mid',
            isLida: Boolean(r.isLida || /лида/i.test(String(r.team ?? ''))),
          }));
        }
        this.standingsMeta = {
          seasonLabel: String(st.seasonLabel ?? this.standingsMeta.seasonLabel),
          roundLabel: String(st.roundLabel ?? this.standingsMeta.roundLabel),
          autoSyncEnabled:
            typeof st.autoSyncEnabled === 'boolean' ? st.autoSyncEnabled : true,
          lastSyncedIso: String(st.lastSyncedIso ?? ''),
          sourceNote: String(st.sourceNote ?? this.standingsMeta.sourceNote),
          sources: Array.isArray(st.sources)
            ? st.sources
                .filter((s) => s && typeof s.url === 'string')
                .map((s) => ({
                  title: String(s.title ?? 'Источник').slice(0, 80),
                  url: safeHttpUrl(s.url),
                }))
            : [],
        };
      }

      if (!fixturesSnap.empty) {
        this.fixtures = fixturesSnap.docs.map((d) => {
          const f = d.data() as Partial<MatchFixture>;
          return {
            id: d.id,
            tournament: String(f.tournament ?? ''),
            round: String(f.round ?? ''),
            dateLabel: String(f.dateLabel ?? ''),
            timeLabel: String(f.timeLabel ?? ''),
            homeTeam: String(f.homeTeam ?? ''),
            awayTeam: String(f.awayTeam ?? ''),
            venue: String(f.venue ?? ''),
            status: f.status === 'upcoming' ? 'upcoming' : 'finished',
            homeScore: typeof f.homeScore === 'number' ? f.homeScore : undefined,
            awayScore: typeof f.awayScore === 'number' ? f.awayScore : undefined,
            note: f.note ? String(f.note) : '',
            sortOrder: Number(f.sortOrder ?? 99),
          };
        });
      }

      if (!kitsSnap.empty) {
        this.storeKits = kitsSnap.docs.map((d) => {
          const k = d.data() as Partial<StoreKitItem>;
          return {
            id: d.id,
            name: String(k.name ?? ''),
            shortTitle: String(k.shortTitle ?? ''),
            kitType: (k.kitType as StoreKitItem['kitType']) ?? 'home',
            priceByn: Number(k.priceByn ?? 100),
            description: String(k.description ?? ''),
            sizes: Array.isArray(k.sizes) ? k.sizes.map(String) : ['M', 'L'],
            imageSrc: safeImageSrc(k.imageSrc),
            inStock: Boolean(k.inStock ?? true),
            sortOrder: Number(k.sortOrder ?? 99),
          };
        });
      }

      if (contactsSnap.exists()) {
        const c = contactsSnap.data() as Record<string, unknown>;
        this.contacts = {
          stadiumName: String(c.stadiumName ?? this.contacts.stadiumName),
          stadiumAddress: String(c.stadiumAddress ?? this.contacts.stadiumAddress),
          capacity: String(c.capacity ?? this.contacts.capacity),
          phone: String(c.phone ?? this.contacts.phone),
          email: String(c.email ?? this.contacts.email),
          shopAddress: String(c.address ?? this.contacts.shopAddress),
          shopSchedule: String(c.schedule ?? this.contacts.shopSchedule),
        };
      }
    } catch (err) {
      console.warn('Public content load fallback to built-in FC Lida data:', err);
    } finally {
      this.emit();
    }
  }

  private async tryAutoRefreshStandingsOnLoad(): Promise<void> {
    try {
      const resp = await fetch('./api/standings/auto');
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        seasonLabel?: string;
        roundLabel?: string;
        lastSyncedIso?: string;
        sourceNote?: string;
        sources?: GroundingSource[];
        rows?: LeagueStandingRow[];
      };
      if (Array.isArray(data.rows) && data.rows.length >= 8) {
        this.standings = data.rows;
        this.standingsMeta = {
          ...this.standingsMeta,
          seasonLabel: data.seasonLabel || this.standingsMeta.seasonLabel,
          roundLabel: data.roundLabel || this.standingsMeta.roundLabel,
          lastSyncedIso: data.lastSyncedIso || new Date().toISOString(),
          sourceNote: data.sourceNote || this.standingsMeta.sourceNote,
          sources: Array.isArray(data.sources) ? data.sources : [],
        };
        this.emit();
      }
    } catch {
      // Quietly keep Firestore/initial standings on offline or network failure
    }
  }

  // ── Authenticated Server Sync Actions (Admin Only, POST + Bearer Token) ──

  public async forceSyncStandings(): Promise<string> {
    if (!this.isAdmin) throw new Error('Доступно только администратору.');
    const idToken = await getFreshIdToken();
    if (!idToken) throw new Error('Требуется повторный вход в аккаунт Google.');

    this.isSyncingStandings = true;
    this.emit();
    try {
      const resp = await fetch('./api/standings/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
      });
      const data = (await resp.json()) as {
        error?: string;
        seasonLabel?: string;
        roundLabel?: string;
        lastSyncedIso?: string;
        sourceNote?: string;
        sources?: GroundingSource[];
        rows?: LeagueStandingRow[];
      };
      if (!resp.ok || !Array.isArray(data.rows)) {
        throw new Error(data.error || 'Не удалось обновить таблицу с сервера.');
      }

      await this.saveStandingsTable({
        seasonLabel: data.seasonLabel || this.standingsMeta.seasonLabel,
        roundLabel: data.roundLabel || this.standingsMeta.roundLabel,
        autoSyncEnabled: this.standingsMeta.autoSyncEnabled,
        lastSyncedIso: data.lastSyncedIso || new Date().toISOString(),
        sourceNote: data.sourceNote || 'Автообновление с сервера',
        sources: Array.isArray(data.sources) ? data.sources : [],
        rows: data.rows,
      });

      return `Таблица обновлена (${data.rows.length} команд) и сохранена в Firestore.`;
    } finally {
      this.isSyncingStandings = false;
      this.emit();
    }
  }

  public async forceSyncMatchCenter(): Promise<string> {
    if (!this.isAdmin) throw new Error('Доступно только администратору.');
    const idToken = await getFreshIdToken();
    if (!idToken) throw new Error('Требуется повторный вход в аккаунт Google.');

    this.isSyncingMatchCenter = true;
    this.emit();
    try {
      const resp = await fetch('./api/matchcenter/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
      });
      const data = (await resp.json()) as {
        error?: string;
        nextMatch?: NextMatchPreview;
        fixtures?: MatchFixture[];
      };
      if (!resp.ok || !data.nextMatch || !Array.isArray(data.fixtures)) {
        throw new Error(data.error || 'Не удалось обновить матч-центр с сервера.');
      }

      await this.saveNextMatch(data.nextMatch);

      const batch = writeBatch(db);
      for (const fix of data.fixtures.slice(0, 16)) {
        const cleanId = slugifyId(fix.id, 'fix');
        const payload: Record<string, unknown> = {
          id: cleanId,
          tournament: fix.tournament.slice(0, 120),
          round: fix.round.slice(0, 80),
          dateLabel: fix.dateLabel.slice(0, 60),
          timeLabel: (fix.timeLabel || '').slice(0, 30),
          homeTeam: fix.homeTeam.slice(0, 80),
          awayTeam: fix.awayTeam.slice(0, 80),
          venue: fix.venue.slice(0, 140),
          status: fix.status,
          note: (fix.note || '').slice(0, 240),
          sortOrder: Math.max(0, Math.min(999, Math.round(fix.sortOrder))),
          updatedAt: serverTimestamp(),
        };
        if (fix.status === 'finished') {
          payload.homeScore = Math.max(0, Math.min(50, Math.round(fix.homeScore ?? 0)));
          payload.awayScore = Math.max(0, Math.min(50, Math.round(fix.awayScore ?? 0)));
        }
        batch.set(doc(db, 'fixtures', cleanId), payload);
      }
      await batch.commit();
      this.fixtures = data.fixtures;
      this.emit();
      return `Матч-центр обновлён (${data.fixtures.length} матчей) и сохранён в Firestore.`;
    } finally {
      this.isSyncingMatchCenter = false;
      this.emit();
    }
  }

  // ── Manual Admin Firestore Mutations ──────────────────────────────────

  public async saveStandingsTable(payload: {
    seasonLabel: string;
    roundLabel: string;
    autoSyncEnabled: boolean;
    lastSyncedIso?: string;
    sourceNote?: string;
    sources?: GroundingSource[];
    rows: LeagueStandingRow[];
  }): Promise<void> {
    const cleanRows = payload.rows.slice(0, 24).map((r, i) => ({
      position: Math.max(1, Math.min(24, Math.round(r.position || i + 1))),
      clubId: slugifyId(r.clubId || r.team, 'club'),
      team: r.team.trim().slice(0, 60),
      city: (r.city || 'Беларусь').trim().slice(0, 40),
      played: Math.max(0, Math.min(60, Math.round(r.played))),
      won: Math.max(0, Math.min(60, Math.round(r.won))),
      drawn: Math.max(0, Math.min(60, Math.round(r.drawn))),
      lost: Math.max(0, Math.min(60, Math.round(r.lost))),
      goalsFor: Math.max(0, Math.min(200, Math.round(r.goalsFor))),
      goalsAgainst: Math.max(0, Math.min(200, Math.round(r.goalsAgainst))),
      points: Math.max(0, Math.min(180, Math.round(r.points))),
      zone:
        i < 2
          ? 'promotion'
          : i === 2
            ? 'playoff'
            : payload.rows.length >= 16 && i >= payload.rows.length - 2
              ? 'relegation'
              : 'mid',
      isLida: /лида/i.test(r.team),
    })) as LeagueStandingRow[];

    const cleanSources = (payload.sources ?? []).slice(0, 10).map((s) => ({
      title: String(s.title || 'Источник').slice(0, 80),
      url: safeHttpUrl(s.url),
    }));

    const docData = {
      seasonLabel: payload.seasonLabel.trim().slice(0, 80) || 'Первая лига 2026',
      roundLabel: payload.roundLabel.trim().slice(0, 120) || 'Актуальный тур',
      autoSyncEnabled: Boolean(payload.autoSyncEnabled),
      lastSyncedIso: (payload.lastSyncedIso || new Date().toISOString()).slice(0, 50),
      sourceNote: (
        payload.sourceNote || 'Обновлено вручную в админ-панели ФК «Лида»'
      ).slice(0, 240),
      sources: cleanSources,
      rows: cleanRows,
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'matchCenter', 'standings'), docData);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'matchCenter/standings');
    }

    this.standings = cleanRows;
    this.standingsMeta = {
      seasonLabel: docData.seasonLabel,
      roundLabel: docData.roundLabel,
      autoSyncEnabled: docData.autoSyncEnabled,
      lastSyncedIso: docData.lastSyncedIso,
      sourceNote: docData.sourceNote,
      sources: cleanSources,
    };
    this.emit();
  }

  public async saveNextMatch(nm: NextMatchPreview): Promise<void> {
    const docData: Record<string, unknown> = {
      tournament: nm.tournament.trim().slice(0, 120),
      round: nm.round.trim().slice(0, 80),
      homeTeam: nm.homeTeam.trim().slice(0, 80),
      awayTeam: nm.awayTeam.trim().slice(0, 80),
      venue: nm.venue.trim().slice(0, 140),
      dateLabel: nm.dateLabel.trim().slice(0, 60),
      timeLabel: nm.timeLabel.trim().slice(0, 40),
      kickoffIso: (nm.kickoffIso ?? '').trim().slice(0, 40),
      status: nm.status === 'upcoming' ? 'upcoming' : 'finished',
      summaryNote: (nm.summaryNote ?? '').trim().slice(0, 240),
      updatedAt: serverTimestamp(),
    };
    if (nm.status === 'finished') {
      docData.homeScore = Math.max(0, Math.min(50, Math.round(nm.homeScore ?? 0)));
      docData.awayScore = Math.max(0, Math.min(50, Math.round(nm.awayScore ?? 0)));
    }
    try {
      await setDoc(doc(db, 'matchCenter', 'nextMatch'), docData);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'matchCenter/nextMatch');
    }
    this.nextMatch = {...nm};
    this.emit();
  }

  public async saveFixture(fixture: MatchFixture): Promise<void> {
    const id = slugifyId(fixture.id || `${fixture.round}-${fixture.awayTeam}`, 'fix');
    const docData: Record<string, unknown> = {
      id,
      tournament: fixture.tournament.trim().slice(0, 120),
      round: fixture.round.trim().slice(0, 80),
      dateLabel: fixture.dateLabel.trim().slice(0, 60),
      timeLabel: (fixture.timeLabel || '').trim().slice(0, 30),
      homeTeam: fixture.homeTeam.trim().slice(0, 80),
      awayTeam: fixture.awayTeam.trim().slice(0, 80),
      venue: fixture.venue.trim().slice(0, 140),
      status: fixture.status === 'upcoming' ? 'upcoming' : 'finished',
      note: (fixture.note || '').trim().slice(0, 240),
      sortOrder: Math.max(0, Math.min(999, Math.round(fixture.sortOrder))),
      updatedAt: serverTimestamp(),
    };
    if (fixture.status === 'finished') {
      docData.homeScore = Math.max(0, Math.min(50, Math.round(fixture.homeScore ?? 0)));
      docData.awayScore = Math.max(0, Math.min(50, Math.round(fixture.awayScore ?? 0)));
    }
    try {
      await setDoc(doc(db, 'fixtures', id), docData);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `fixtures/${id}`);
    }
    const normalized = {...fixture, id};
    const idx = this.fixtures.findIndex((f) => f.id === id);
    if (idx >= 0) this.fixtures[idx] = normalized;
    else this.fixtures.unshift(normalized);
    this.fixtures.sort((a, b) => a.sortOrder - b.sortOrder);
    this.emit();
  }

  public async deleteFixture(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'fixtures', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `fixtures/${id}`);
    }
    this.fixtures = this.fixtures.filter((f) => f.id !== id);
    this.emit();
  }

  public async savePlayer(player: PlayerData): Promise<void> {
    const id = slugifyId(player.id || `${player.lastName}-${player.firstName}`, 'player');
    const cleanPhoto = safeImageSrc(player.photoSrc);
    const docData = {
      id,
      fullName: player.fullName.trim().slice(0, 120),
      firstName: player.firstName.trim().slice(0, 60),
      lastName: player.lastName.trim().slice(0, 60),
      number: player.number.trim().slice(0, 4) || '00',
      role: player.role,
      birthDate: player.birthDate.trim().slice(0, 30),
      photoSrc: cleanPhoto.slice(0, 460000),
      sortOrder: Math.max(0, Math.min(999, Math.round(player.sortOrder))),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'players', id), docData);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `players/${id}`);
    }
    const normalized: PlayerData = {...player, id, photoSrc: cleanPhoto};
    const idx = this.players.findIndex((p) => p.id === id);
    if (idx >= 0) this.players[idx] = normalized;
    else this.players.push(normalized);
    this.players.sort((a, b) => a.sortOrder - b.sortOrder);
    this.emit();
  }

  public async deletePlayer(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'players', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `players/${id}`);
    }
    this.players = this.players.filter((p) => p.id !== id);
    this.emit();
  }

  public async saveNewsArticle(article: NewsArticle): Promise<void> {
    const id = slugifyId(article.id || article.title, 'news');
    const cleanImg = safeImageSrc(article.imageSrc);
    const paragraphs = article.paragraphs
      .map((p) => p.trim().slice(0, 3000))
      .filter(Boolean)
      .slice(0, 20);
    if (paragraphs.length === 0) paragraphs.push(article.lead.trim());

    const docData = {
      id,
      section: article.section === 'dyussh' ? 'dyussh' : 'club',
      category: (article.category || 'club').trim().slice(0, 40),
      categoryLabel: (article.categoryLabel || 'Новости').trim().slice(0, 60),
      date: article.date.trim().slice(0, 40),
      isoDate: /^\d{4}-\d{2}-\d{2}$/.test(article.isoDate)
        ? article.isoDate
        : new Date().toISOString().slice(0, 10),
      title: article.title.trim().slice(0, 200),
      lead: article.lead.trim().slice(0, 500),
      paragraphs,
      imageSrc: cleanImg.slice(0, 460000),
      featured: Boolean(article.featured),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'news', id), docData);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `news/${id}`);
    }
    const normalized: NewsArticle = {
      ...article,
      id,
      section: docData.section as 'club' | 'dyussh',
      imageSrc: cleanImg,
      paragraphs,
    };
    const idx = this.news.findIndex((n) => n.id === id);
    if (idx >= 0) this.news[idx] = normalized;
    else this.news.unshift(normalized);
    this.news.sort((a, b) => b.isoDate.localeCompare(a.isoDate));
    this.emit();
  }

  public async deleteNewsArticle(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'news', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `news/${id}`);
    }
    this.news = this.news.filter((n) => n.id !== id);
    this.emit();
  }

  public async saveStoreKit(kit: StoreKitItem): Promise<void> {
    const id = slugifyId(kit.id || kit.name, 'kit');
    const cleanImg = safeImageSrc(kit.imageSrc);
    const sizes = kit.sizes.map((s) => s.trim()).filter(Boolean).slice(0, 12);
    const docData = {
      id,
      name: kit.name.trim().slice(0, 120),
      shortTitle: kit.shortTitle.trim().slice(0, 60),
      kitType: kit.kitType,
      priceByn: Math.max(1, Math.min(10000, Math.round(kit.priceByn))),
      description: kit.description.trim().slice(0, 400),
      sizes: sizes.length > 0 ? sizes : ['M', 'L'],
      imageSrc: cleanImg.slice(0, 460000),
      inStock: Boolean(kit.inStock),
      sortOrder: Math.max(0, Math.min(999, Math.round(kit.sortOrder))),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'storeKits', id), docData);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `storeKits/${id}`);
    }
    const normalized: StoreKitItem = {...kit, id, imageSrc: cleanImg, sizes: docData.sizes};
    const idx = this.storeKits.findIndex((k) => k.id === id);
    if (idx >= 0) this.storeKits[idx] = normalized;
    else this.storeKits.push(normalized);
    this.storeKits.sort((a, b) => a.sortOrder - b.sortOrder);
    this.emit();
  }

  public async deleteStoreKit(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'storeKits', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `storeKits/${id}`);
    }
    this.storeKits = this.storeKits.filter((k) => k.id !== id);
    this.emit();
  }

  // ── Fan Store Orders (PII Isolated) ───────────────────────────────────

  public async createStoreOrder(input: {
    customerName: string;
    phone: string;
    comment: string;
    items: StoreOrderLine[];
  }): Promise<StoreOrder> {
    const user = this.currentUser;
    if (!user || !user.email || !user.emailVerified) {
      throw new Error('Войдите через Google с подтверждённым email для оформления брони.');
    }
    if (input.items.length === 0) {
      throw new Error('Корзина пуста.');
    }

    const id = `ord-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const totalByn = input.items.reduce((sum, i) => sum + i.priceByn * i.qty, 0);
    const docData = {
      id,
      userId: user.uid,
      userEmail: user.email,
      customerName: input.customerName.trim().slice(0, 120),
      phone: input.phone.trim().slice(0, 40),
      comment: input.comment.trim().slice(0, 300),
      items: input.items.slice(0, 20),
      totalByn: Math.max(1, Math.min(100000, Math.round(totalByn))),
      status: 'new' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'storeOrders', id), docData);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `storeOrders/${id}`);
    }

    const created: StoreOrder = {
      id,
      userId: docData.userId,
      userEmail: docData.userEmail,
      customerName: docData.customerName,
      phone: docData.phone,
      comment: docData.comment,
      items: docData.items,
      totalByn: docData.totalByn,
      status: 'new',
      createdAtIso: new Date().toISOString(),
    };
    this.myOrders.unshift(created);
    if (this.isAdmin) this.allOrders.unshift(created);
    this.emit();
    return created;
  }

  public async loadUserOrders(): Promise<void> {
    if (!this.currentUser || !this.currentUser.emailVerified) {
      this.myOrders = [];
      return;
    }
    try {
      const q = query(
        collection(db, 'storeOrders'),
        where('userId', '==', this.currentUser.uid)
      );
      const snap = await getDocs(q);
      this.myOrders = snap.docs.map((d) => this.mapOrderDoc(d.id, d.data()));
    } catch {
      this.myOrders = [];
    }
  }

  public async loadAllOrders(): Promise<void> {
    if (!this.isAdmin) return;
    try {
      const snap = await getDocs(collection(db, 'storeOrders'));
      this.allOrders = snap.docs
        .map((d) => this.mapOrderDoc(d.id, d.data()))
        .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'storeOrders');
    }
  }

  private mapOrderDoc(id: string, data: Record<string, unknown>): StoreOrder {
    const ts = data.createdAt as {toDate?: () => Date} | undefined;
    return {
      id,
      userId: String(data.userId ?? ''),
      userEmail: String(data.userEmail ?? ''),
      customerName: String(data.customerName ?? ''),
      phone: String(data.phone ?? ''),
      comment: String(data.comment ?? ''),
      items: Array.isArray(data.items) ? (data.items as StoreOrderLine[]) : [],
      totalByn: Number(data.totalByn ?? 0),
      status: (data.status as OrderStatus) ?? 'new',
      createdAtIso: ts?.toDate ? ts.toDate().toISOString() : '',
    };
  }

  public async updateOrderStatus(orderId: string, status: OrderStatus): Promise<void> {
    try {
      await updateDoc(doc(db, 'storeOrders', orderId), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `storeOrders/${orderId}`);
    }
    this.allOrders = this.allOrders.map((o) =>
      o.id === orderId ? {...o, status} : o
    );
    this.myOrders = this.myOrders.map((o) =>
      o.id === orderId ? {...o, status} : o
    );
    this.emit();
  }

  // ── Admins & Contacts ─────────────────────────────────────────────────

  public async loadAdmins(): Promise<void> {
    if (!this.isAdmin) return;
    try {
      const snap = await getDocs(collection(db, 'admins'));
      this.admins = snap.docs.map((d) => {
        const data = d.data() as Partial<AdminUserRecord>;
        return {
          uid: d.id,
          email: String(data.email ?? ''),
          displayName: String(data.displayName ?? ''),
          role: 'admin',
          createdBy: String(data.createdBy ?? ''),
        };
      });
    } catch {
      this.admins = [];
    }
  }

  public async addAdmin(uid: string, email: string, displayName: string): Promise<void> {
    if (!this.currentUser) throw new Error('Требуется вход.');
    const cleanUid = uid.trim();
    const docData = {
      uid: cleanUid,
      email: email.trim().slice(0, 160),
      displayName: displayName.trim().slice(0, 120) || email.trim(),
      role: 'admin' as const,
      createdBy: this.currentUser.uid,
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'admins', cleanUid), docData);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `admins/${cleanUid}`);
    }
    await this.loadAdmins();
    this.emit();
  }

  public async removeAdmin(uid: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'admins', uid));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `admins/${uid}`);
    }
    this.admins = this.admins.filter((a) => a.uid !== uid);
    this.emit();
  }

  public async saveContacts(cfg: ClubContactsConfig): Promise<void> {
    const docData = {
      kind: 'clubContacts' as const,
      stadiumName: cfg.stadiumName.trim().slice(0, 120),
      stadiumAddress: cfg.stadiumAddress.trim().slice(0, 180),
      capacity: cfg.capacity.trim().slice(0, 60),
      phone: cfg.phone.trim().slice(0, 60),
      email: cfg.email.trim().slice(0, 120),
      address: cfg.shopAddress.trim().slice(0, 180),
      schedule: cfg.shopSchedule.trim().slice(0, 200),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'siteConfig', 'clubContacts'), docData);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'siteConfig/clubContacts');
    }
    this.contacts = {...cfg};
    this.emit();
  }
}
