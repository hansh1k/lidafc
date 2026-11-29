export type StandingZone = 'promotion' | 'playoff' | 'mid' | 'relegation';

export interface LeagueStandingRow {
  position: number;
  clubId: string;
  team: string;
  city: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  zone: StandingZone;
  isLida: boolean;
}

export interface MatchFixture {
  id: string;
  tournament: string;
  round: string;
  dateLabel: string;
  timeLabel: string;
  homeTeam: string;
  awayTeam: string;
  venue: string;
  status: 'upcoming' | 'finished';
  homeScore?: number;
  awayScore?: number;
  note?: string;
  sortOrder: number;
}

export interface NextMatchPreview {
  tournament: string;
  round: string;
  homeTeam: string;
  awayTeam: string;
  venue: string;
  dateLabel: string;
  timeLabel: string;
  kickoffIso?: string;
  status: 'upcoming' | 'finished';
  homeScore?: number;
  awayScore?: number;
  summaryNote?: string;
}

export const NEXT_MATCH_PREVIEW: NextMatchPreview = {
  tournament: 'Первая лига Беларуси 2026',
  round: '34-й тур · Заключительный матч сезона',
  homeTeam: 'ФК «Лида»',
  awayTeam: 'ФК «Островец»',
  venue: 'Стадион «Старт», г. Лида',
  dateLabel: '22 ноября 2026',
  timeLabel: '14:00',
  status: 'finished',
  homeScore: 2,
  awayScore: 1,
  summaryNote:
    'Голы: Тымонюк (19’), Хвостович (68’) — «Лида» стала серебряным призёром и вышла в Высшую лигу!',
};

/**
 * Complete 18-team final standings of the 2026 Belarus First League.
 * Automatically refreshed from server sync and editable manually in Admin Panel.
 */
export const FIRST_LEAGUE_STANDINGS: LeagueStandingRow[] = [
  {position: 1, clubId: 'niva', team: 'Нива', city: 'Долбизно', played: 34, won: 23, drawn: 5, lost: 6, goalsFor: 86, goalsAgainst: 39, points: 74, zone: 'promotion', isLida: false},
  {position: 2, clubId: 'lida', team: 'Лида', city: 'Лида', played: 34, won: 23, drawn: 3, lost: 8, goalsFor: 63, goalsAgainst: 48, points: 72, zone: 'promotion', isLida: true},
  {position: 3, clubId: 'slutsk', team: 'Слуцк', city: 'Слуцк', played: 34, won: 21, drawn: 7, lost: 6, goalsFor: 65, goalsAgainst: 34, points: 70, zone: 'playoff', isLida: false},
  {position: 4, clubId: 'ska-1938', team: 'СКА-1938', city: 'Минск', played: 34, won: 21, drawn: 6, lost: 7, goalsFor: 76, goalsAgainst: 40, points: 69, zone: 'mid', isLida: false},
  {position: 5, clubId: 'slonim', team: 'Слоним-2017', city: 'Слоним', played: 34, won: 17, drawn: 6, lost: 11, goalsFor: 57, goalsAgainst: 43, points: 57, zone: 'mid', isLida: false},
  {position: 6, clubId: 'shakhtyor', team: 'Шахтёр', city: 'Солигорск', played: 34, won: 15, drawn: 9, lost: 10, goalsFor: 67, goalsAgainst: 50, points: 54, zone: 'mid', isLida: false},
  {position: 7, clubId: 'molodechno', team: 'Молодечно', city: 'Молодечно', played: 34, won: 17, drawn: 3, lost: 14, goalsFor: 59, goalsAgainst: 55, points: 54, zone: 'mid', isLida: false},
  {position: 8, clubId: 'volna', team: 'Волна', city: 'Пинск', played: 34, won: 15, drawn: 5, lost: 14, goalsFor: 51, goalsAgainst: 58, points: 50, zone: 'mid', isLida: false},
  {position: 9, clubId: 'bumprom', team: 'Бумпром', city: 'Гомель', played: 34, won: 14, drawn: 5, lost: 15, goalsFor: 62, goalsAgainst: 56, points: 47, zone: 'mid', isLida: false},
  {position: 10, clubId: 'ostrovets', team: 'Островец', city: 'Островец', played: 34, won: 10, drawn: 13, lost: 11, goalsFor: 47, goalsAgainst: 49, points: 43, zone: 'mid', isLida: false},
  {position: 11, clubId: 'uni-minsk', team: 'Юни Икс Лабс', city: 'Минск', played: 34, won: 10, drawn: 10, lost: 14, goalsFor: 40, goalsAgainst: 42, points: 40, zone: 'mid', isLida: false},
  {position: 12, clubId: 'dinamo-2', team: 'Динамо-2', city: 'Минск', played: 34, won: 11, drawn: 6, lost: 17, goalsFor: 46, goalsAgainst: 53, points: 39, zone: 'mid', isLida: false},
  {position: 13, clubId: 'smorgon', team: 'Сморгонь', city: 'Сморгонь', played: 34, won: 11, drawn: 6, lost: 17, goalsFor: 39, goalsAgainst: 49, points: 39, zone: 'mid', isLida: false},
  {position: 14, clubId: 'minsk-2', team: 'Минск-2', city: 'Минск', played: 34, won: 11, drawn: 4, lost: 19, goalsFor: 48, goalsAgainst: 67, points: 37, zone: 'mid', isLida: false},
  {position: 15, clubId: 'orsha', team: 'Орша', city: 'Орша', played: 34, won: 10, drawn: 6, lost: 18, goalsFor: 42, goalsAgainst: 64, points: 36, zone: 'mid', isLida: false},
  {position: 16, clubId: 'osipovichi', team: 'Осиповичи', city: 'Осиповичи', played: 34, won: 7, drawn: 7, lost: 20, goalsFor: 40, goalsAgainst: 83, points: 28, zone: 'mid', isLida: false},
  {position: 17, clubId: 'gomel-2', team: 'Гомель-2', city: 'Гомель', played: 34, won: 7, drawn: 6, lost: 21, goalsFor: 49, goalsAgainst: 72, points: 27, zone: 'relegation', isLida: false},
  {position: 18, clubId: 'bate-2', team: 'БАТЭ-2', city: 'Борисов', played: 34, won: 5, drawn: 7, lost: 22, goalsFor: 40, goalsAgainst: 77, points: 22, zone: 'relegation', isLida: false},
];

export const LIDA_MATCH_CALENDAR: MatchFixture[] = [
  {
    id: 'fix-34-ostrovets',
    tournament: 'Первая лига Беларуси 2026',
    round: '34-й тур',
    dateLabel: '22.11.2026',
    timeLabel: '14:00',
    homeTeam: 'Лида',
    awayTeam: 'Островец',
    venue: 'Стадион «Старт», Лида',
    status: 'finished',
    homeScore: 2,
    awayScore: 1,
    note: 'Голы: Тымонюк (19’), Хвостович (68’) · Выход в Высшую лигу',
    sortOrder: 1,
  },
  {
    id: 'fix-33-slonim',
    tournament: 'Первая лига Беларуси 2026',
    round: '33-й тур',
    dateLabel: '14.11.2026',
    timeLabel: '14:00',
    homeTeam: 'Слоним-2017',
    awayTeam: 'Лида',
    venue: 'Стадион «Юность», Слоним',
    status: 'finished',
    homeScore: 2,
    awayScore: 1,
    note: 'Гол ФК «Лида»: Чергейко (55’)',
    sortOrder: 2,
  },
  {
    id: 'fix-32-bate2',
    tournament: 'Первая лига Беларуси 2026',
    round: '32-й тур',
    dateLabel: '01.11.2026',
    timeLabel: '14:00',
    homeTeam: 'Лида',
    awayTeam: 'БАТЭ-2',
    venue: 'Стадион «Старт», Лида',
    status: 'finished',
    homeScore: 3,
    awayScore: 1,
    note: 'Голы: Чернодаров (34’), Тымонюк (63’, пен.), Чергейко (76’)',
    sortOrder: 3,
  },
  {
    id: 'fix-31-uni',
    tournament: 'Первая лига Беларуси 2026',
    round: '31-й тур',
    dateLabel: '31.10.2026',
    timeLabel: '15:00',
    homeTeam: 'Юни Икс Лабс',
    awayTeam: 'Лида',
    venue: 'РЦОП-Стайки, Минск',
    status: 'finished',
    homeScore: 1,
    awayScore: 3,
    note: 'Голы: Тымонюк (48’, пен.), Жестарев (62’), Чергейко (90+1’)',
    sortOrder: 4,
  },
  {
    id: 'fix-30-molodechno',
    tournament: 'Первая лига Беларуси 2026',
    round: '30-й тур',
    dateLabel: '24.10.2026',
    timeLabel: '15:00',
    homeTeam: 'Лида',
    awayTeam: 'Молодечно',
    venue: 'Стадион «Старт», Лида',
    status: 'finished',
    homeScore: 1,
    awayScore: 0,
    note: 'Домашняя победа в борьбе за медали Первой лиги',
    sortOrder: 5,
  },
  {
    id: 'fix-preseason-2027',
    tournament: 'Межсезонье · Подготовка к Высшей лиге 2027',
    round: 'Контрольный матч',
    dateLabel: 'Февраль 2027',
    timeLabel: 'Уточняется',
    homeTeam: 'Лида',
    awayTeam: 'Соперник уточняется',
    venue: 'Футбольный манеж / Стадион «Старт», Лида',
    status: 'upcoming',
    note: 'Календарь предсезонных спаррингов и Высшей лиги 2027 обновится автоматически',
    sortOrder: 6,
  },
];
