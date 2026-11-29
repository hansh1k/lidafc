import {STORE_KIT_IMAGES} from '../utils/clubAssets.ts';

export type KitType = 'home' | 'away' | 'third' | 'merch';

export interface StoreKitItem {
  id: string;
  name: string;
  shortTitle: string;
  kitType: KitType;
  priceByn: number;
  description: string;
  sizes: string[];
  imageSrc: string;
  inStock: boolean;
  sortOrder: number;
}

export const CLUB_SHOP_INFO = {
  address: 'г. Лида, ул. Качана, 33 (стадион «Старт»)',
  schedule: 'Пн–Пт 10:00–18:00 · В дни домашних матчей — за 2 часа до стартового свистка',
  phone: '+375 (154) 52-91-36',
  email: 'fclida@mail.ru',
};

export const STORE_KITS: StoreKitItem[] = [
  {
    id: 'lida-home-red-2026',
    name: 'Игровая футболка ФК «Лида» Домашняя 2026',
    shortTitle: 'Домашняя · Красная',
    kitType: 'home',
    priceByn: 125,
    description:
      'Классическая домашняя футболка в фирменных красно-белых цветах клуба. Дышащий жаккардовый трикотаж, белый V-образный ворот и манжеты.',
    sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    imageSrc: STORE_KIT_IMAGES.home,
    inStock: true,
    sortOrder: 1,
  },
  {
    id: 'lida-away-white-2026',
    name: 'Игровая футболка ФК «Лида» Бело-красная',
    shortTitle: 'Бело-красная',
    kitType: 'away',
    priceByn: 125,
    description:
      'Белоснежный игровой комплект с яркими алыми плечевыми вставками и воротом. Лёгкая влагоотводящая ткань с геометрическим плетением.',
    sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    imageSrc: STORE_KIT_IMAGES.away,
    inStock: true,
    sortOrder: 2,
  },
  {
    id: 'lida-third-violet-2026',
    name: 'Игровая футболка ФК «Лида» Гостевая Фиолетовая',
    shortTitle: 'Гостевая · Фиолетовая',
    kitType: 'third',
    priceByn: 130,
    description:
      'Официальная гостевая форма ФК «Лида» в глубоком фиолетовом цвете с белым воротом и тонким алым кантом по бокам.',
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    imageSrc: STORE_KIT_IMAGES.third,
    inStock: true,
    sortOrder: 3,
  },
];
