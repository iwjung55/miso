import { line, paint, spot } from './pen';

// Small objects use a 120-unit square, with their baseline at 111.
const ink = '#1c2b44',
  ivory = '#fffdf4',
  grey = '#d5d9dd',
  red = 'scarf';
const pot = [
  paint('M12 111Q62 106 100 111Q72 117 12 111', '#1c2b4429'),
  paint('M30 68L38 106C41 114 78 114 80 106L88 68Z', ivory, 2.1),
  paint('M33 73L40 106Q48 111 58 110Q47 107 46 77Z', grey),
  line('M35 76Q54 82 85 76M38 100Q57 108 81 100', 2, red),
  line('M39 81L37 85M42 81L38 89M44 84L40 93M44 90L41 96M45 94L43 98M48 99L46 101M77 97L80 88', 1),
  paint('M26 62C26 54 91 54 92 62L91 71Q61 80 27 71Z', ivory, 2),
  paint('M27 62C26 55 92 55 91 62C90 69 28 69 27 62Z', ink, 1.2),
  line('M34 64L44 63M71 63L83 63', 1.3, ivory),
  paint('M59 101Q58 93 49 92Q49 98 59 101Q69 98 70 92Q63 92 59 101M59 96Q45 81 60 86Q74 80 59 96Z', red),
];
const leaves = [
  paint('M58 57Q37 62 15 34Q52 28 58 57M60 56Q68 25 105 30Q88 59 60 56Z', ink, 1.3),
  line(
    'M55 54L25 39M38 46L36 41M45 49L40 42M43 49L34 49M64 53L93 35M74 46L75 40M78 46L90 44M84 41L93 40',
    1.05,
    ivory,
  ),
  line('M59 61Q59 55 55 49M59 60L63 52', 2.4),
];
const flowers = [
  line('M59 59Q58 38 64 24M58 57Q59 42 45 27M60 58Q66 46 83 38', 2.2),
  paint(
    'M61 32C47 40 42 24 55 23C41 14 55 7 62 15C66 2 82 6 73 19C89 15 88 31 74 29C81 43 63 45 61 32Z',
    ivory,
    1.7,
  ),
  paint('M39 29C30 36 23 27 33 22C24 12 40 13 41 19C49 10 57 20 47 24C56 36 42 38 39 29Z', red, 1.35),
  paint('M87 37Q74 31 82 27Q86 25 90 29Q96 20 101 25Q104 29 99 33Q112 39 96 42Q89 52 87 37Z', ivory, 1.45),
  line('M53 27L60 26M55 19L60 22M67 20L70 14M70 24L78 23M66 29L67 36M69 28L72 33', 0.91),
  spot(65, 24, 6, ink),
  spot(65, 24, 4.3, '#f4c776'),
  spot(41, 24, 3, ivory),
  spot(93, 35, 4, red),
];
const butterfly = [
  paint('M20 6C-6-5-6-27 9-17Q15-12 18-1C20-41 50-17 25-3C43 4 30 16 21 6Z', red, 1.5),
  line('M20 1Q15-8 8-11M25-7L31-15M25 2L30 5', 1.2, ivory),
  line('M16-5L22 7M18-3Q24-15 18-20M16-5L8-20', 1.35),
];
export const bird = [
  line('M52 87L50 108L39 110M67 88L69 107L59 110M25 111L84 111', 2.6),
  paint('M24 51C14 11 71 17 72 48Q77 72 110 71Q102 80 93 80L112 88L82 86C55 121 8 95 24 51Z', ivory, 2.2),
  paint('M23 55C12 12 69 17 71 53Q47 41 23 55M77 81L106 73L93 80L106 87L79 86Z', ink),
  paint('M20 49L5 53L21 58Z', '#f4c776', 2.1),
  paint('M46 62Q58 47 85 79Q53 96 46 62Z', ink),
  line('M53 69L67 78M57 66L71 76M62 64L74 73', 1, ivory),
  line('M25 63Q37 58 39 69Q36 77 26 73', 8, red),
  line('M41 85L47 89M43 81L52 89M50 83L58 89M59 87L62 89', 1),
  spot(35, 44, 4, ivory),
  spot(36, 45, 2.4, ink),
];
const sprout = [...pot, ...leaves];
const bloom = [...sprout, ...flowers];
const garden = [...bloom, ...butterfly];
export const plant = (days: number) => (days >= 7 ? garden : days >= 3 ? bloom : sprout);
export const cup = [
  paint('M5 93Q19 81 103 88Q126 92 97 103Q44 113 7 101Z', ivory, 2.3),
  line('M11 95Q54 107 107 94M28 108Q53 112 84 107', 1.55),
  paint('M78 58C130 20 123 99 74 85L79 78C106 87 120 42 80 65Z', ivory, 2.8),
  paint('M15 46Q18 95 52 96Q86 97 89 46Z', ivory, 2.5),
  paint('M17 51Q23 86 44 91Q29 78 32 54Z', grey),
  paint('M15 46C16 34 90 35 89 46C89 57 16 58 15 46Z', ivory, 2.5),
  paint('M21 49C29 41 75 41 84 49Q57 57 21 49Z', ink),
  line('M29 48L45 46M61 49H73', 1.3, ivory),
  line('M18 55Q49 67 87 55M27 81Q54 99 79 81', 2.4, red),
  line('M23 61L22 65M27 61L25 70M31 64L28 74M33 68L31 78M36 74L34 80', 1.3),
  paint('M53 84Q34 65 47 66Q51 66 54 72Q57 64 63 67Q70 72 53 84Z', red),
];
