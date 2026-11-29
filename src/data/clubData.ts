import {
  CUSTOM_PLAYER_IVANOVSKY_PATH,
  CUSTOM_PLAYER_TYMONYUK_PATH,
} from '../utils/clubAssets.ts';

export type PlayerRole = 'Вратарь' | 'Защитник' | 'Полузащитник' | 'Нападающий';

export interface PlayerData {
  id: string;
  fullName: string;
  firstName: string;
  lastName: string;
  number: string;
  role: PlayerRole;
  birthDate: string;
  /**
   * Only Вадим Ивановский and Игорь Тымонюк carry user-attached photo paths.
   * All other squad players intentionally start with an empty photo frame (`''`)
   * ready to be filled in via the Admin Panel or uploaded assets.
   */
  photoSrc: string;
  sortOrder: number;
}

export interface CoachItem {
  name: string;
  role: string;
}

export interface SocialLinkItem {
  id: string;
  label: string;
  shortLabel: string;
  url: string;
}

export interface StadiumFact {
  index: string;
  title: string;
  detail: string;
}

export const CLUB_META = {
  name: 'ФК «Лида»',
  shortName: 'Лида',
  foundedYear: 1962,
  city: 'Лида, Гродненская область',
  stadiumName: 'Стадион «Старт»',
  stadiumAddress: 'г. Лида, ул. Качана, 33',
  secondaryArena: 'СК «Юность» (ул. Кирова, 32а · 2 870 мест)',
  capacity: '2 960 зрителей',
  colors: 'Красно-белые (домашняя) · Фиолетовые (гостевая)',
  phone: '+375 (154) 52-91-36',
  email: 'fclida@mail.ru',
  officialSite: 'http://fclida.by/',
};

export const HERO_HIGHLIGHTS: StadiumFact[] = [
  {
    index: '01',
    title: 'Основан в 1962 году',
    detail: 'От «Красного знамени» и легендарного «Обувщика» до современного ФК «Лида».',
  },
  {
    index: '02',
    title: '4× Чемпион БССР',
    detail: 'Золотые титулы 1983, 1985, 1986 и 1989 годов, два Суперкубка БССР.',
  },
  {
    index: '03',
    title: 'Серебро Первой лиги 2026',
    detail: '2-е место (72 очка, 23 победы) и прямой выход в Высшую лигу Беларуси.',
  },
  {
    index: '04',
    title: 'Стадион «Старт»',
    detail: 'Домашняя арена на 2 960 зрителей (ул. Качана, 33) и собственная ДЮСШ.',
  },
];

export const COACHING_STAFF: CoachItem[] = [
  {name: 'Бурнос Валентин Викторович', role: 'Председатель ГУ «ФК «Лида»'},
  {name: 'Добровольский Алексей Викторович', role: 'Главный тренер'},
  {name: 'Макаренко Дмитрий', role: 'Старший тренер'},
  {name: 'Салыго Сергей', role: 'Тренер'},
  {name: 'Апанас Валерий', role: 'Тренер'},
];

export const CLUB_SOCIALS: SocialLinkItem[] = [
  {
    id: 'telegram',
    label: 'Telegram ФК «Лида»',
    shortLabel: 'TG',
    url: 'https://t.me/fc_lida_official',
  },
  {
    id: 'site',
    label: 'Официальный сайт fclida.by',
    shortLabel: 'WEB',
    url: 'http://fclida.by/',
  },
  {
    id: 'wiki',
    label: 'Статья в Википедии',
    shortLabel: 'WIKI',
    url: 'https://ru.wikipedia.org/wiki/%D0%9B%D0%B8%D0%B4%D0%B0_(%D1%84%D1%83%D1%82%D0%B1%D0%BE%D0%BB%D1%8C%D0%BD%D1%8B%D0%B9_%D0%BA%D0%BB%D1%83%D0%B1)',
  },
];

/**
 * Official 2026 FC Lida first-team squad sourced directly from http://fclida.by/sostav.
 * Featured players Вадим Ивановский and Игорь Тымонюк come first with dedicated photo slots;
 * all remaining players intentionally render clean empty frames ready for photo upload.
 */
export const SQUAD_PLAYERS: PlayerData[] = [
  // Featured players with user-attached photo slots
  {
    id: 'tymonyuk-igor',
    fullName: 'Тымонюк Игорь',
    firstName: 'Игорь',
    lastName: 'Тымонюк',
    number: '05',
    role: 'Защитник',
    birthDate: '31.03.1994',
    photoSrc: CUSTOM_PLAYER_TYMONYUK_PATH,
    sortOrder: 1,
  },
  {
    id: 'ivanovsky-vadim',
    fullName: 'Ивановский Вадим',
    firstName: 'Вадим',
    lastName: 'Ивановский',
    number: '04',
    role: 'Защитник',
    birthDate: '21.01.2003',
    photoSrc: CUSTOM_PLAYER_IVANOVSKY_PATH,
    sortOrder: 2,
  },
  // Вратари
  {
    id: 'gremza-evgeny',
    fullName: 'Гремза Евгений',
    firstName: 'Евгений',
    lastName: 'Гремза',
    number: '01',
    role: 'Вратарь',
    birthDate: '26.02.1995',
    photoSrc: '',
    sortOrder: 3,
  },
  {
    id: 'vasilyuchek-vladislav',
    fullName: 'Василючек Владислав',
    firstName: 'Владислав',
    lastName: 'Василючек',
    number: '16',
    role: 'Вратарь',
    birthDate: '28.03.1994',
    photoSrc: '',
    sortOrder: 4,
  },
  {
    id: 'yanushko-artem',
    fullName: 'Янушко Артём',
    firstName: 'Артём',
    lastName: 'Янушко',
    number: '31',
    role: 'Вратарь',
    birthDate: '04.09.2007',
    photoSrc: '',
    sortOrder: 5,
  },
  // Защитники
  {
    id: 'legchilin-aleksey',
    fullName: 'Легчилин Алексей',
    firstName: 'Алексей',
    lastName: 'Легчилин',
    number: '03',
    role: 'Защитник',
    birthDate: '11.04.1994',
    photoSrc: '',
    sortOrder: 6,
  },
  {
    id: 'katsynel-maksim',
    fullName: 'Кацынель Максим',
    firstName: 'Максим',
    lastName: 'Кацынель',
    number: '02',
    role: 'Защитник',
    birthDate: '13.07.2005',
    photoSrc: '',
    sortOrder: 7,
  },
  {
    id: 'salygo-artem',
    fullName: 'Салыго Артём',
    firstName: 'Артём',
    lastName: 'Салыго',
    number: '14',
    role: 'Защитник',
    birthDate: '19.04.2002',
    photoSrc: '',
    sortOrder: 8,
  },
  {
    id: 'belov-georgy',
    fullName: 'Белов Георгий',
    firstName: 'Георгий',
    lastName: 'Белов',
    number: '18',
    role: 'Защитник',
    birthDate: '07.05.2007',
    photoSrc: '',
    sortOrder: 9,
  },
  {
    id: 'poluyanov-artem',
    fullName: 'Полуянов Артём',
    firstName: 'Артём',
    lastName: 'Полуянов',
    number: '22',
    role: 'Защитник',
    birthDate: '29.02.2008',
    photoSrc: '',
    sortOrder: 10,
  },
  // Полузащитники
  {
    id: 'puzach-aleksandr',
    fullName: 'Пузач Александр',
    firstName: 'Александр',
    lastName: 'Пузач',
    number: '07',
    role: 'Полузащитник',
    birthDate: '29.09.1995',
    photoSrc: '',
    sortOrder: 11,
  },
  {
    id: 'karpovich-evgeny',
    fullName: 'Карпович Евгений',
    firstName: 'Евгений',
    lastName: 'Карпович',
    number: '08',
    role: 'Полузащитник',
    birthDate: '04.07.2001',
    photoSrc: '',
    sortOrder: 12,
  },
  {
    id: 'galushko-arseny',
    fullName: 'Галушко Арсений',
    firstName: 'Арсений',
    lastName: 'Галушко',
    number: '10',
    role: 'Полузащитник',
    birthDate: '09.06.2003',
    photoSrc: '',
    sortOrder: 13,
  },
  {
    id: 'chernodarov-aleksey',
    fullName: 'Чернодаров Алексей',
    firstName: 'Алексей',
    lastName: 'Чернодаров',
    number: '11',
    role: 'Полузащитник',
    birthDate: '29.07.2001',
    photoSrc: '',
    sortOrder: 14,
  },
  {
    id: 'khvostovich-denis',
    fullName: 'Хвостович Денис',
    firstName: 'Денис',
    lastName: 'Хвостович',
    number: '17',
    role: 'Полузащитник',
    birthDate: '20.07.2001',
    photoSrc: '',
    sortOrder: 15,
  },
  {
    id: 'zhestarev-maks',
    fullName: 'Жестарев Макс',
    firstName: 'Макс',
    lastName: 'Жестарев',
    number: '19',
    role: 'Полузащитник',
    birthDate: '01.08.2002',
    photoSrc: '',
    sortOrder: 16,
  },
  {
    id: 'mazurich-alfred',
    fullName: 'Мазурич Альфред',
    firstName: 'Альфред',
    lastName: 'Мазурич',
    number: '20',
    role: 'Полузащитник',
    birthDate: '05.12.2003',
    photoSrc: '',
    sortOrder: 17,
  },
  {
    id: 'kontsevoy-ivan',
    fullName: 'Концевой Иван',
    firstName: 'Иван',
    lastName: 'Концевой',
    number: '21',
    role: 'Полузащитник',
    birthDate: '19.10.2006',
    photoSrc: '',
    sortOrder: 18,
  },
  {
    id: 'zaytsev-egor',
    fullName: 'Зайцев Егор',
    firstName: 'Егор',
    lastName: 'Зайцев',
    number: '23',
    role: 'Полузащитник',
    birthDate: '12.02.2007',
    photoSrc: '',
    sortOrder: 19,
  },
  {
    id: 'dyatlov-zakhar',
    fullName: 'Дятлов Захар',
    firstName: 'Захар',
    lastName: 'Дятлов',
    number: '25',
    role: 'Полузащитник',
    birthDate: '22.03.2007',
    photoSrc: '',
    sortOrder: 20,
  },
  // Нападающие
  {
    id: 'chergeyko-daniil',
    fullName: 'Чергейко Даниил',
    firstName: 'Даниил',
    lastName: 'Чергейко',
    number: '09',
    role: 'Нападающий',
    birthDate: '28.04.2008',
    photoSrc: '',
    sortOrder: 21,
  },
  {
    id: 'zhurnevich-sergey',
    fullName: 'Журневич Сергей',
    firstName: 'Сергей',
    lastName: 'Журневич',
    number: '15',
    role: 'Нападающий',
    birthDate: '17.02.2007',
    photoSrc: '',
    sortOrder: 22,
  },
  {
    id: 'orekhvo-mikhail',
    fullName: 'Орехво Михаил',
    firstName: 'Михаил',
    lastName: 'Орехво',
    number: '27',
    role: 'Нападающий',
    birthDate: '14.06.2007',
    photoSrc: '',
    sortOrder: 23,
  },
  {
    id: 'zaytsev-nikita',
    fullName: 'Зайцев Никита',
    firstName: 'Никита',
    lastName: 'Зайцев',
    number: '29',
    role: 'Нападающий',
    birthDate: '22.09.2008',
    photoSrc: '',
    sortOrder: 24,
  },
];
