/**
 * Curated vehicle make/model catalog used purely as autocomplete suggestions
 * in the vehicle form. It is intentionally a common-subset list for the
 * Spanish market — the fields remain free text, so anything missing can still
 * be typed. Not user-facing copy: proper nouns need no i18n.
 */

export type VehicleCatalogKind = 'car' | 'moto';

export interface VehicleCatalogEntry {
  make: string;
  kind: VehicleCatalogKind;
  models: string[];
}

export const VEHICLE_CATALOG: VehicleCatalogEntry[] = [
  // —— Cars ————————————————————————————————————————————————————————
  {
    make: 'Alfa Romeo',
    kind: 'car',
    models: ['147', '159', 'Giulia', 'Giulietta', 'MiTo', 'Stelvio', 'Tonale'],
  },
  {
    make: 'Audi',
    kind: 'car',
    models: ['A1', 'A3', 'A4', 'A5', 'A6', 'A8', 'Q2', 'Q3', 'Q5', 'Q7', 'TT'],
  },
  {
    make: 'BMW',
    kind: 'car',
    models: ['Serie 1', 'Serie 3', 'Serie 4', 'Serie 5', 'Serie 7', 'X1', 'X3', 'X5', 'X6', 'Z4'],
  },
  {
    make: 'Citroën',
    kind: 'car',
    models: [
      'Berlingo',
      'C1',
      'C3',
      'C3 Aircross',
      'C4',
      'C4 Cactus',
      'C5 Aircross',
      'Saxo',
      'Xsara',
    ],
  },
  {
    make: 'Cupra',
    kind: 'car',
    models: ['Ateca', 'Born', 'Formentor', 'León', 'Tavascan', 'Terramar'],
  },
  {
    make: 'Dacia',
    kind: 'car',
    models: ['Dokker', 'Duster', 'Jogger', 'Lodgy', 'Logan', 'Sandero', 'Spring'],
  },
  { make: 'DS', kind: 'car', models: ['DS3', 'DS4', 'DS7'] },
  {
    make: 'Fiat',
    kind: 'car',
    models: ['500', '500L', '500X', 'Bravo', 'Doblo', 'Panda', 'Punto', 'Tipo'],
  },
  {
    make: 'Ford',
    kind: 'car',
    models: ['C-Max', 'EcoSport', 'Fiesta', 'Focus', 'Ka', 'Kuga', 'Mondeo', 'Mustang', 'Puma'],
  },
  { make: 'Honda', kind: 'car', models: ['Accord', 'Civic', 'CR-V', 'HR-V', 'Jazz'] },
  {
    make: 'Hyundai',
    kind: 'car',
    models: ['Getz', 'i10', 'i20', 'i30', 'Ioniq', 'ix35', 'Kona', 'Santa Fe', 'Tucson'],
  },
  {
    make: 'Jeep',
    kind: 'car',
    models: ['Avenger', 'Cherokee', 'Compass', 'Grand Cherokee', 'Renegade', 'Wrangler'],
  },
  {
    make: 'Kia',
    kind: 'car',
    models: ['Ceed', 'EV6', 'Niro', 'Picanto', 'Rio', 'Sorento', 'Sportage', 'Stonic'],
  },
  {
    make: 'Land Rover',
    kind: 'car',
    models: [
      'Defender',
      'Discovery',
      'Discovery Sport',
      'Freelander',
      'Range Rover Evoque',
      'Range Rover Sport',
    ],
  },
  { make: 'Lexus', kind: 'car', models: ['CT', 'IS', 'NX', 'RX', 'UX'] },
  { make: 'Mazda', kind: 'car', models: ['2', '3', '6', 'CX-3', 'CX-30', 'CX-5', 'MX-5'] },
  {
    make: 'Mercedes-Benz',
    kind: 'car',
    models: ['CLA', 'Clase A', 'Clase B', 'Clase C', 'Clase E', 'Clase S', 'GLA', 'GLC', 'GLE'],
  },
  { make: 'MG', kind: 'car', models: ['HS', 'Marvel R', 'MG3', 'MG4', 'ZS'] },
  { make: 'Mini', kind: 'car', models: ['Clubman', 'Cooper', 'Countryman', 'One', 'Paceman'] },
  {
    make: 'Mitsubishi',
    kind: 'car',
    models: ['ASX', 'Eclipse Cross', 'L200', 'Lancer', 'Outlander', 'Space Star'],
  },
  {
    make: 'Nissan',
    kind: 'car',
    models: ['Juke', 'Leaf', 'Micra', 'Navara', 'Note', 'Pulsar', 'Qashqai', 'X-Trail'],
  },
  {
    make: 'Opel',
    kind: 'car',
    models: [
      'Adam',
      'Astra',
      'Corsa',
      'Crossland',
      'Grandland',
      'Insignia',
      'Meriva',
      'Mokka',
      'Zafira',
    ],
  },
  {
    make: 'Peugeot',
    kind: 'car',
    models: ['107', '108', '2008', '206', '207', '208', '3008', '307', '308', '5008', '508'],
  },
  {
    make: 'Porsche',
    kind: 'car',
    models: ['911', 'Boxster', 'Cayenne', 'Macan', 'Panamera', 'Taycan'],
  },
  {
    make: 'Renault',
    kind: 'car',
    models: [
      'Arkana',
      'Austral',
      'Captur',
      'Clio',
      'Kadjar',
      'Laguna',
      'Mégane',
      'Scénic',
      'Twingo',
    ],
  },
  {
    make: 'Seat',
    kind: 'car',
    models: [
      'Alhambra',
      'Altea',
      'Arona',
      'Ateca',
      'Córdoba',
      'Ibiza',
      'León',
      'Mii',
      'Tarraco',
      'Toledo',
    ],
  },
  {
    make: 'Skoda',
    kind: 'car',
    models: ['Fabia', 'Kamiq', 'Karoq', 'Kodiaq', 'Octavia', 'Scala', 'Superb'],
  },
  { make: 'Smart', kind: 'car', models: ['Forfour', 'Fortwo'] },
  {
    make: 'Suzuki',
    kind: 'car',
    models: ['Baleno', 'Ignis', 'Jimny', 'S-Cross', 'Swift', 'Vitara'],
  },
  { make: 'Tesla', kind: 'car', models: ['Model 3', 'Model S', 'Model X', 'Model Y'] },
  {
    make: 'Toyota',
    kind: 'car',
    models: [
      'Auris',
      'Aygo',
      'C-HR',
      'Camry',
      'Corolla',
      'Hilux',
      'Land Cruiser',
      'Prius',
      'RAV4',
      'Yaris',
    ],
  },
  {
    make: 'Volkswagen',
    kind: 'car',
    models: [
      'Arteon',
      'Golf',
      'ID.3',
      'ID.4',
      'Passat',
      'Polo',
      'T-Cross',
      'T-Roc',
      'Tiguan',
      'Touran',
      'Up!',
    ],
  },
  {
    make: 'Volvo',
    kind: 'car',
    models: ['C30', 'S60', 'S90', 'V40', 'V60', 'V90', 'XC40', 'XC60', 'XC90'],
  },

  // —— Motorcycles ————————————————————————————————————————————————
  {
    make: 'Aprilia',
    kind: 'moto',
    models: ['RS 125', 'RS 660', 'RSV4', 'Shiver 750', 'SR 125', 'Tuono 660', 'Tuono V4'],
  },
  { make: 'Benelli', kind: 'moto', models: ['BN 125', 'BN 302', 'Leoncino', 'TNT', 'TRK 502'] },
  {
    make: 'BMW',
    kind: 'moto',
    models: [
      'C 400 X',
      'F 750 GS',
      'F 850 GS',
      'G 310 GS',
      'G 310 R',
      'R nineT',
      'R 1250 GS',
      'R 1300 GS',
      'S 1000 R',
      'S 1000 RR',
    ],
  },
  { make: 'CFMoto', kind: 'moto', models: ['300SR', '650NK', '800MT'] },
  { make: 'Derbi', kind: 'moto', models: ['GPR 50', 'GPR 125', 'Senda'] },
  {
    make: 'Ducati',
    kind: 'moto',
    models: [
      '748',
      '916',
      '996',
      '998',
      'Diavel',
      'Hypermotard',
      'Monster',
      'Multistrada',
      'Panigale V2',
      'Panigale V4',
      'Scrambler',
      'Streetfighter',
      'Supersport',
    ],
  },
  { make: 'GasGas', kind: 'moto', models: ['ES 700', 'SM 700'] },
  {
    make: 'Harley-Davidson',
    kind: 'moto',
    models: [
      'Breakout',
      'Fat Boy',
      'Forty-Eight',
      'Iron 883',
      'Pan America',
      'Road Glide',
      'Softail',
      'Sportster',
      'Street 750',
      'Street Glide',
    ],
  },
  {
    make: 'Honda',
    kind: 'moto',
    models: [
      'Africa Twin',
      'CB125R',
      'CB500F',
      'CB500X',
      'CB650R',
      'CBR500R',
      'CBR650R',
      'CBR600RR',
      'CBR1000RR',
      'Forza 125',
      'Forza 350',
      'Forza 750',
      'Hornet',
      'Monkey',
      'NC750X',
      'PCX 125',
      'Rebel 500',
      'SH125i',
      'SH150i',
      'Transalp',
      'Vision 110',
    ],
  },
  { make: 'Husqvarna', kind: 'moto', models: ['401', '701', 'Svartpilen', 'Vitpilen'] },
  {
    make: 'Kawasaki',
    kind: 'moto',
    models: [
      'ER-6f',
      'ER-6n',
      'Ninja 125',
      'Ninja 400',
      'Ninja 650',
      'Versys 650',
      'Versys 1000',
      'Vulcan S',
      'Z125',
      'Z400',
      'Z650',
      'Z900',
      'Z1000',
      'ZX-6R',
      'ZX-10R',
    ],
  },
  {
    make: 'KTM',
    kind: 'moto',
    models: [
      '125 Duke',
      '200 Duke',
      '390 Adventure',
      '390 Duke',
      '790 Adventure',
      '790 Duke',
      '890 Adventure',
      '890 Duke',
      '1290 Super Adventure',
      '1290 Super Duke',
      'RC 125',
      'RC 390',
    ],
  },
  { make: 'Kymco', kind: 'moto', models: ['Agility', 'Like', 'Super Dink', 'Xciting'] },
  { make: 'Montesa', kind: 'moto', models: ['Cota'] },
  { make: 'Piaggio', kind: 'moto', models: ['Beverly', 'Liberty', 'Medley', 'MP3', 'X10'] },
  { make: 'Rieju', kind: 'moto', models: ['Marathon', 'MRT'] },
  {
    make: 'Royal Enfield',
    kind: 'moto',
    models: ['Classic 350', 'Continental GT 650', 'Himalayan', 'Interceptor 650', 'Meteor 350'],
  },
  {
    make: 'Suzuki',
    kind: 'moto',
    models: [
      'Address',
      'Burgman 125',
      'Burgman 400',
      'DR-Z',
      'GSR 600',
      'GSX-R125',
      'GSX-R600',
      'GSX-R750',
      'GSX-R1000',
      'GSX-S125',
      'GSX-S750',
      'GSX-S1000',
      'Hayabusa',
      'SV650',
      'V-Strom 250',
      'V-Strom 650',
      'V-Strom 1050',
    ],
  },
  { make: 'SYM', kind: 'moto', models: ['Jet', 'Symphony'] },
  {
    make: 'Triumph',
    kind: 'moto',
    models: [
      'Bonneville',
      'Daytona',
      'Scrambler',
      'Speed Triple',
      'Street Triple',
      'Tiger 900',
      'Tiger 1200',
      'Trident 660',
    ],
  },
  { make: 'Vespa', kind: 'moto', models: ['GTS', 'LX', 'Primavera', 'Sprint'] },
  {
    make: 'Yamaha',
    kind: 'moto',
    models: [
      'Aerox',
      'MT-03',
      'MT-07',
      'MT-09',
      'MT-10',
      'MT-125',
      'NMAX',
      'R1',
      'R125',
      'R3',
      'R6',
      'R7',
      'Ténéré 700',
      'TMAX',
      'Tracer 7',
      'Tracer 9',
      'XSR700',
      'XSR900',
    ],
  },
];

/** Case- and accent-insensitive key for matching typed text. */
export function normalizeForMatch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase();
}

/** Catalog makes for the given vehicle kind, in catalog order. */
export function catalogMakesFor(kind: VehicleCatalogKind): string[] {
  return VEHICLE_CATALOG.filter((e) => e.kind === kind).map((e) => e.make);
}

/**
 * Catalog models for a make (normalized exact match) and kind. Returns [] when
 * the make is not in the catalog — free text always remains possible.
 */
export function catalogModelsFor(kind: VehicleCatalogKind, make: string): string[] {
  const key = normalizeForMatch(make);
  if (!key) return [];
  const entry = VEHICLE_CATALOG.find((e) => e.kind === kind && normalizeForMatch(e.make) === key);
  return entry ? entry.models : [];
}

/**
 * Merges suggestion lists keeping first-seen order and removing duplicates
 * (case-insensitive, accent-insensitive).
 */
export function mergeSuggestions(...lists: string[][]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const list of lists) {
    for (const item of list) {
      const key = normalizeForMatch(item);
      if (key && !seen.has(key)) {
        seen.add(key);
        out.push(item);
      }
    }
  }
  return out;
}
