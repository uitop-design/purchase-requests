import { type EventType, type Prisma, PrismaClient, type StepStatus } from '@prisma/client';
import {
  approvalRoute,
  canSignStage,
  documentNumber,
  quarterOf,
  requestTotal,
  STAGE_LABELS,
  type UserRole,
} from '@purchase-requests/shared';

const prisma = new PrismaClient();

/** The story ends on this day; anything later is only planned. */
const TODAY = '2026-12-25';

// ---------------------------------------------------------------------------
// People and departments of Brindlemark, a made-up furniture maker
// ---------------------------------------------------------------------------

const DEPARTMENTS = [
  { id: 'dep-production', name: 'Production', manager: 'wrenfield', q3: 42_000_00, q4: 62_000_00 },
  { id: 'dep-it', name: 'IT', manager: 'holt', q3: 18_000_00, q4: 24_000_00 },
  { id: 'dep-marketing', name: 'Marketing', manager: 'amory', q3: 12_000_00, q4: 18_000_00 },
  { id: 'dep-facilities', name: 'Facilities', manager: 'kessling', q3: 14_000_00, q4: 16_000_00 },
  { id: 'dep-people', name: 'People', manager: 'marsh', q3: 6_000_00, q4: 9_000_00 },
  { id: 'dep-admin', name: 'Administration', manager: 'teller', q3: 8_000_00, q4: 8_000_00 },
] as const;

type Person = [id: string, name: string, title: string, role: UserRole, departmentId: string];

const PEOPLE: Person[] = [
  ['varga', 'Odile Varga', 'Managing director', 'DIRECTOR', 'dep-admin'],
  ['teller', 'Magnus Teller', 'Operations director', 'DIRECTOR', 'dep-admin'],
  ['solberg', 'Petra Solberg', 'Head of finance', 'FINANCE', 'dep-admin'],
  ['castellan', 'Ivo Castellan', 'Financial controller', 'FINANCE', 'dep-admin'],
  ['aalders', 'Renske Aalders', 'Senior buyer', 'BUYER', 'dep-admin'],
  ['finch', 'Dario Finch', 'Buyer', 'BUYER', 'dep-admin'],
  ['wrenfield', 'Tobias Wrenfield', 'Production manager', 'EMPLOYEE', 'dep-production'],
  ['pell', 'Jonas Pell', 'Workshop lead', 'EMPLOYEE', 'dep-production'],
  ['rowan', 'Felix Rowan', 'Maintenance technician', 'EMPLOYEE', 'dep-production'],
  ['holt', 'Nadira Holt', 'IT manager', 'EMPLOYEE', 'dep-it'],
  ['stroud', 'Mirela Stroud', 'Systems administrator', 'EMPLOYEE', 'dep-it'],
  ['amory', 'Celeste Amory', 'Marketing manager', 'EMPLOYEE', 'dep-marketing'],
  ['loom', 'Kasper Loom', 'Brand designer', 'EMPLOYEE', 'dep-marketing'],
  ['kessling', 'Bruno Kessling', 'Facilities manager', 'EMPLOYEE', 'dep-facilities'],
  ['thornby', 'Ada Thornby', 'Site coordinator', 'EMPLOYEE', 'dep-facilities'],
  ['marsh', 'Linnea Marsh', 'People manager', 'EMPLOYEE', 'dep-people'],
  ['albrook', 'Signe Albrook', 'Learning specialist', 'EMPLOYEE', 'dep-people'],
];

type SupplierSeed = [
  id: string,
  name: string,
  category: string,
  contact: string,
  email: string,
  days: number,
  active?: false,
];

const SUPPLIERS: SupplierSeed[] = [
  ['oakrow', 'Oakrow Timber', 'Raw materials', 'Henrik Dunmore', 'orders@oakrow.example.com', 30],
  ['ferrant', 'Ferrant Tooling', 'Tools', 'Alma Ferrant', 'sales@ferrant.example.com', 30],
  ['lumenhart', 'Lumenhart IT', 'IT hardware', 'Soren Quill', 'b2b@lumenhart.example.com', 14],
  [
    'cloudmoor',
    'Cloudmoor Software',
    'Software',
    'Iris Tennant',
    'billing@cloudmoor.example.com',
    14,
  ],
  [
    'paperwing',
    'Paperwing Print',
    'Print and media',
    'Otto Belmar',
    'studio@paperwing.example.com',
    21,
  ],
  [
    'stallwerk',
    'Stallwerk Events',
    'Events',
    'Greta Holm-Ivers',
    'hello@stallwerk.example.com',
    30,
  ],
  [
    'deskmere',
    'Deskmere Office',
    'Office supplies',
    'Paul Averin',
    'orders@deskmere.example.com',
    30,
  ],
  [
    'voltane',
    'Voltane Electric',
    'Building services',
    'Marta Voss',
    'service@voltane.example.com',
    30,
  ],
  [
    'cleanfold',
    'Cleanfold Services',
    'Building services',
    'Edwin Sorrel',
    'team@cleanfold.example.com',
    14,
  ],
  [
    'brightpath',
    'Brightpath Academy',
    'Training',
    'Yara Lindell',
    'courses@brightpath.example.com',
    14,
  ],
  [
    'safeharrow',
    'Safeharrow Workwear',
    'Safety',
    'Colm Etter',
    'orders@safeharrow.example.com',
    30,
  ],
  [
    'tinderbox',
    'Tinderbox Lacquers',
    'Raw materials',
    'Rhea Sandoval',
    'info@tinderbox.example.com',
    45,
    false,
  ],
];

// ---------------------------------------------------------------------------
// Requests: written by hand, the approval trail is derived from the same rules as in the API
// ---------------------------------------------------------------------------

type Item = [description: string, quantity: number, unit: string, unitPrice: number];

type Outcome =
  | { type: 'draft' }
  /** Signed by this many stages and waiting for the next one. */
  | { type: 'pending'; signed: number }
  | { type: 'returned' | 'rejected'; signed: number; comment: string }
  | { type: 'cancelled' }
  | { type: 'approved' }
  | { type: 'ordered'; expected: string; receipts?: Delivery[]; closed?: [string, string] };

/** Date, note and received quantity per item, in item order. */
type Delivery = [date: string, note: string, quantities: number[]];

interface RequestSeed {
  title: string;
  why: string;
  by: string;
  supplier: string;
  date: string;
  neededBy: string;
  items: Item[];
  outcome: Outcome;
  /** An earlier round that came back: who returns it is derived, this is the comment. */
  firstRound?: string;
  comments?: [author: string, date: string, text: string][];
}

/** A single complete delivery on the expected day. */
const delivered = (date: string, items: Item[], note = ''): Outcome => ({
  type: 'ordered',
  expected: date,
  receipts: [[date, note, items.map((item) => item[1])]],
});

function done(
  seed: Omit<RequestSeed, 'outcome' | 'neededBy'> & { arrives: string; note?: string },
): RequestSeed {
  const { arrives, note, ...rest } = seed;
  return { ...rest, neededBy: arrives, outcome: delivered(arrives, seed.items, note) };
}

const REQUESTS: RequestSeed[] = [
  done({
    title: 'Beech boards for the Alder chair series',
    why: 'Stock covers two weeks of the summer order book. The price is fixed until the end of July.',
    by: 'pell',
    supplier: 'oakrow',
    date: '2026-07-02',
    arrives: '2026-07-16',
    items: [
      ['Beech board, kiln dried, 40 mm', 12, 'm³', 890_00],
      ['Delivery to workshop', 1, 'pcs', 180_00],
    ],
  }),
  done({
    title: 'Laptops for two new starters',
    why: 'Two designers join on 3 August and need machines that run the CAD package.',
    by: 'stroud',
    supplier: 'lumenhart',
    date: '2026-07-08',
    arrives: '2026-07-22',
    items: [
      ['Workstation laptop 16"', 2, 'pcs', 1_849_00],
      ['Docking station', 2, 'pcs', 189_00],
    ],
  }),
  done({
    title: 'Autumn catalogue print run',
    why: 'The dealers expect the printed catalogue by the start of September.',
    by: 'loom',
    supplier: 'paperwing',
    date: '2026-07-20',
    arrives: '2026-08-14',
    items: [
      ['Catalogue, 64 pages, 170 g', 3000, 'pcs', 1_65],
      ['Proof set', 1, 'set', 120_00],
    ],
  }),
  done({
    title: 'Deep clean of the finishing hall',
    why: 'Yearly clean during the August shutdown, required by the fire safety plan.',
    by: 'thornby',
    supplier: 'cleanfold',
    date: '2026-07-27',
    arrives: '2026-08-12',
    items: [['Industrial cleaning, finishing hall', 1, 'service', 3_400_00]],
  }),
  done({
    title: 'Safety shoes and gloves',
    why: 'Replacement cycle for the workshop team, sizes collected by the shift leads.',
    by: 'rowan',
    supplier: 'safeharrow',
    date: '2026-08-04',
    arrives: '2026-08-18',
    items: [
      ['Safety shoes S3', 14, 'pair', 74_90],
      ['Cut resistant gloves', 60, 'pair', 6_40],
    ],
  }),
  done({
    title: 'CNC router spindle replacement',
    why: 'The spindle on line 2 runs hot and has been repaired twice this year.',
    by: 'rowan',
    supplier: 'ferrant',
    date: '2026-08-11',
    arrives: '2026-09-03',
    items: [
      ['Router spindle 9 kW', 1, 'pcs', 6_750_00],
      ['Installation and calibration', 1, 'service', 980_00],
    ],
  }),
  {
    title: 'Espresso machine for the showroom',
    why: 'Visitors often wait for their appointment and we have nothing to offer them.',
    by: 'loom',
    supplier: 'deskmere',
    date: '2026-08-19',
    neededBy: '2026-09-10',
    items: [['Two group espresso machine', 1, 'pcs', 3_890_00]],
    outcome: {
      type: 'rejected',
      signed: 1,
      comment: 'Not a priority this quarter. The kitchen machine can serve the showroom.',
    },
  },
  done({
    title: 'Server room UPS batteries',
    why: 'The battery test in August failed, the UPS holds for three minutes only.',
    by: 'stroud',
    supplier: 'voltane',
    date: '2026-08-26',
    arrives: '2026-09-11',
    items: [['UPS battery module', 8, 'pcs', 312_00]],
  }),
  done({
    title: 'Leadership course for shift leads',
    why: 'Three people moved into lead roles this year without any training.',
    by: 'albrook',
    supplier: 'brightpath',
    date: '2026-09-01',
    arrives: '2026-09-24',
    items: [['Two day course, per person', 3, 'person', 690_00]],
  }),
  done({
    title: 'Oak veneer sheets',
    why: 'Needed for the Harrow sideboard pre-orders.',
    by: 'pell',
    supplier: 'oakrow',
    date: '2026-09-07',
    arrives: '2026-09-21',
    items: [['Oak veneer 0.6 mm', 420, 'm²', 14_20]],
  }),
  done({
    title: 'Board meeting catering and room',
    why: 'Quarterly board meeting with the two outside members.',
    by: 'aalders',
    supplier: 'stallwerk',
    date: '2026-09-09',
    arrives: '2026-09-28',
    items: [['Meeting room and catering, one day', 1, 'service', 860_00]],
  }),
  done({
    title: 'Edge bander maintenance kit',
    why: 'Yearly maintenance before the autumn peak.',
    by: 'rowan',
    supplier: 'ferrant',
    date: '2026-10-01',
    arrives: '2026-10-13',
    items: [
      ['Maintenance kit for edge bander', 1, 'set', 1_240_00],
      ['Glue roller', 2, 'pcs', 215_00],
    ],
  }),
  done({
    title: 'Annual CAD licences',
    why: 'Renewal for the design team, the current term ends on 31 October.',
    by: 'stroud',
    supplier: 'cloudmoor',
    date: '2026-10-05',
    arrives: '2026-10-19',
    note: 'Licence keys received by email',
    items: [['CAD Professional, 12 months', 9, 'seat', 940_00]],
  }),
  {
    title: 'Beech and ash boards for Q4',
    why: 'Main material order for the quarter, covers the Alder and Fenwick series.',
    by: 'pell',
    supplier: 'oakrow',
    date: '2026-10-06',
    neededBy: '2026-11-02',
    items: [
      ['Beech board, kiln dried, 40 mm', 14, 'm³', 905_00],
      ['Ash board, kiln dried, 30 mm', 6, 'm³', 1_060_00],
    ],
    firstRound: 'Please split beech and ash into separate lines and add the volume per series.',
    outcome: {
      type: 'ordered',
      expected: '2026-10-30',
      receipts: [
        ['2026-10-29', 'Beech only, ash follows', [14, 0]],
        ['2026-11-09', '', [0, 6]],
      ],
    },
  },
  done({
    title: 'Trade fair stand, Nordhallen',
    why: 'Shared stand at the autumn interior fair, the space is reserved until 15 October.',
    by: 'loom',
    supplier: 'stallwerk',
    date: '2026-10-08',
    arrives: '2026-11-12',
    items: [
      ['Stand space 24 m²', 1, 'pcs', 4_300_00],
      ['Stand build and lighting', 1, 'service', 2_150_00],
    ],
  }),
  done({
    title: 'LED lighting for the assembly hall',
    why: 'Half of the tubes flicker and the assembly team reported headaches.',
    by: 'thornby',
    supplier: 'voltane',
    date: '2026-10-12',
    arrives: '2026-11-05',
    items: [
      ['LED high bay light 150 W', 24, 'pcs', 138_00],
      ['Installation', 1, 'service', 1_450_00],
    ],
  }),
  done({
    title: 'First aid course',
    why: 'Six first aiders need the refresher before the end of the year.',
    by: 'albrook',
    supplier: 'brightpath',
    date: '2026-10-15',
    arrives: '2026-11-04',
    items: [['First aid refresher, per person', 6, 'person', 95_00]],
  }),
  {
    title: 'Drone for product videos',
    why: 'We could film the workshop from above for the website.',
    by: 'loom',
    supplier: 'lumenhart',
    date: '2026-10-20',
    neededBy: '2026-11-10',
    items: [['Camera drone with case', 1, 'pcs', 1_180_00]],
    outcome: { type: 'cancelled' },
  },
  done({
    title: 'Router bits and saw blades',
    why: 'Regular consumables, stock is below the minimum.',
    by: 'rowan',
    supplier: 'ferrant',
    date: '2026-10-22',
    arrives: '2026-11-03',
    items: [
      ['Diamond router bit 12 mm', 10, 'pcs', 84_00],
      ['Panel saw blade 350 mm', 4, 'pcs', 126_00],
    ],
  }),
  done({
    title: 'Network switches for the new wing',
    why: 'The new wing opens in November and has no wired network.',
    by: 'holt',
    supplier: 'lumenhart',
    date: '2026-10-26',
    arrives: '2026-11-11',
    items: [
      ['Switch, 48 ports PoE', 2, 'pcs', 1_290_00],
      ['Wireless access point', 6, 'pcs', 168_00],
    ],
  }),
  done({
    title: 'Ergonomic chairs for the office',
    why: 'Requested by the occupational doctor after the workplace check.',
    by: 'albrook',
    supplier: 'deskmere',
    date: '2026-11-02',
    arrives: '2026-11-20',
    items: [['Office chair with lumbar support', 6, 'pcs', 389_00]],
  }),
  {
    title: 'Hinges and drawer runners',
    why: 'Fittings for the Harrow sideboard, enough for 300 units.',
    by: 'pell',
    supplier: 'ferrant',
    date: '2026-11-05',
    neededBy: '2026-11-27',
    items: [
      ['Soft close hinge', 1200, 'pcs', 2_35],
      ['Drawer runner 450 mm', 600, 'pair', 8_90],
      ['Mounting plate', 1200, 'pcs', 48],
    ],
    outcome: {
      type: 'ordered',
      expected: '2026-11-26',
      receipts: [['2026-11-25', 'Mounting plates discontinued by the maker', [1200, 600, 0]]],
      closed: ['2026-12-01', 'Mounting plates are no longer made, the hinges come with their own'],
    },
  },
  done({
    title: 'Heating service before winter',
    why: 'Yearly service for the two gas boilers.',
    by: 'thornby',
    supplier: 'voltane',
    date: '2026-11-04',
    arrives: '2026-11-18',
    items: [['Boiler service', 2, 'service', 540_00]],
  }),
  done({
    title: 'Backup storage extension',
    why: 'Backups fill 91% of the storage, the video archive grows every month.',
    by: 'stroud',
    supplier: 'lumenhart',
    date: '2026-11-10',
    arrives: '2026-11-27',
    items: [['Enterprise drive 18 TB', 8, 'pcs', 365_00]],
  }),
  done({
    title: 'Winter campaign photo shoot',
    why: 'Room settings for the winter campaign and the dealer newsletter.',
    by: 'loom',
    supplier: 'paperwing',
    date: '2026-11-11',
    arrives: '2026-12-02',
    items: [['Studio day with photographer', 2, 'day', 1_350_00]],
  }),
  {
    title: 'Workwear for the winter season',
    why: 'Thermal jackets for the yard team and the drivers.',
    by: 'rowan',
    supplier: 'safeharrow',
    date: '2026-11-23',
    neededBy: '2026-12-15',
    items: [
      ['Thermal work jacket', 18, 'pcs', 96_00],
      ['Winter work trousers', 18, 'pcs', 68_00],
      ['Hi-vis vest', 30, 'pcs', 7_50],
    ],
    outcome: {
      type: 'ordered',
      expected: '2026-12-11',
      receipts: [['2026-12-10', 'Trousers in size L and XL missing', [18, 7, 30]]],
    },
    comments: [
      ['aalders', '2026-12-17', 'Safeharrow promised the trousers for the first week of January.'],
    ],
  },
  {
    title: 'Dust extraction upgrade, line 2',
    why: 'Measured dust levels are close to the legal limit. The upgrade adds a second filter unit and new ducts.',
    by: 'wrenfield',
    supplier: 'ferrant',
    date: '2026-11-24',
    neededBy: '2027-01-15',
    items: [
      ['Filter unit 7.5 kW', 1, 'pcs', 8_600_00],
      ['Ducting and hoods', 1, 'set', 2_350_00],
      ['Installation', 1, 'service', 1_700_00],
    ],
    outcome: {
      type: 'ordered',
      expected: '2027-01-12',
      receipts: [['2026-12-21', 'Ducts delivered ahead of the filter unit', [0, 1, 0]]],
    },
  },
  {
    title: 'Paper, toner and small office supplies',
    why: 'Quarterly refill of the supply cupboards on both floors.',
    by: 'thornby',
    supplier: 'deskmere',
    date: '2026-12-01',
    neededBy: '2026-12-18',
    items: [
      ['Copy paper A4', 60, 'pack', 4_60],
      ['Toner cartridge, black', 6, 'pcs', 89_00],
      ['Office supply set', 1, 'set', 145_00],
    ],
    outcome: { type: 'ordered', expected: '2026-12-18' },
  },
  {
    title: 'Monitors for the design team',
    why: 'Three screens are out of warranty and one already failed.',
    by: 'stroud',
    supplier: 'lumenhart',
    date: '2026-12-07',
    neededBy: '2027-01-08',
    items: [['Monitor 27" 4K, colour calibrated', 4, 'pcs', 579_00]],
    outcome: { type: 'ordered', expected: '2027-01-05' },
  },
  {
    title: 'Forklift inspection and new tyres',
    why: 'The inspection is due in January and the front tyres are worn.',
    by: 'thornby',
    supplier: 'cleanfold',
    date: '2026-12-09',
    neededBy: '2027-01-14',
    items: [
      ['Inspection according to checklist', 1, 'service', 260_00],
      ['Solid tyre 6.50-10', 2, 'pcs', 310_00],
    ],
    outcome: {
      type: 'rejected',
      signed: 0,
      comment: 'Cleanfold does not service forklifts. Please ask the leasing company first.',
    },
  },
  {
    title: 'Dealer newsletter print, January',
    why: 'Goes out together with the new price list in the second week of January.',
    by: 'loom',
    supplier: 'paperwing',
    date: '2026-12-14',
    neededBy: '2027-01-11',
    items: [
      ['Newsletter, 8 pages', 800, 'pcs', 72],
      ['Mailing service', 800, 'pcs', 38],
    ],
    outcome: { type: 'approved' },
  },
  {
    title: 'Oak boards for the January batch',
    why: 'First batch of the Fenwick table starts on 18 January, delivery takes three weeks.',
    by: 'pell',
    supplier: 'oakrow',
    date: '2026-12-15',
    neededBy: '2027-01-14',
    items: [['Oak board, kiln dried, 40 mm', 4, 'm³', 1_580_00]],
    outcome: { type: 'approved' },
  },
  {
    title: 'Language course, spring term',
    why: 'Weekly evening course, eight people signed up.',
    by: 'albrook',
    supplier: 'brightpath',
    date: '2026-12-16',
    neededBy: '2027-01-20',
    items: [['Group course, 12 weeks', 1, 'course', 1_920_00]],
    outcome: {
      type: 'returned',
      signed: 1,
      comment: 'Please add the number of people per level, two smaller groups may be cheaper.',
    },
  },
  {
    title: 'Edge bander for line 3',
    why: 'Line 3 still glues edges by hand. The machine pays for itself in about 14 months at the current volume. The offer is valid until 15 January.',
    by: 'pell',
    supplier: 'ferrant',
    date: '2026-12-17',
    neededBy: '2027-02-15',
    items: [
      ['Edge banding machine, compact', 1, 'pcs', 11_400_00],
      ['Transport and commissioning', 1, 'service', 1_250_00],
      ['Operator training, on site', 1, 'day', 640_00],
    ],
    firstRound: 'Good case, but please add the running costs and add operator training.',
    outcome: { type: 'pending', signed: 2 },
    comments: [
      ['wrenfield', '2026-12-17', 'We have the floor space, the old press leaves in January.'],
      ['pell', '2026-12-22', 'Running costs are about €310 per month including glue and service.'],
    ],
  },
  {
    title: 'Password manager for all staff',
    why: 'Shared passwords were the main finding of the November security check.',
    by: 'stroud',
    supplier: 'cloudmoor',
    date: '2026-12-18',
    neededBy: '2027-01-15',
    items: [['Business plan, 12 months', 45, 'seat', 42_00]],
    outcome: { type: 'pending', signed: 1 },
  },
  {
    title: 'Showroom sign and window lettering',
    why: 'The old sign still shows the previous logo.',
    by: 'loom',
    supplier: 'paperwing',
    date: '2026-12-21',
    neededBy: '2027-01-29',
    items: [
      ['Illuminated sign, 3 m', 1, 'pcs', 2_480_00],
      ['Window lettering', 4, 'pcs', 145_00],
    ],
    outcome: { type: 'pending', signed: 1 },
  },
  {
    title: 'Meeting room screens',
    why: 'Two meeting rooms still use projectors that nobody can read in daylight.',
    by: 'holt',
    supplier: 'lumenhart',
    date: '2026-12-21',
    neededBy: '2027-01-22',
    items: [
      ['Display 75" with wall mount', 2, 'pcs', 1_390_00],
      ['Conference camera', 2, 'pcs', 420_00],
    ],
    outcome: { type: 'pending', signed: 0 },
  },
  {
    title: 'Clamps and hand tools for apprentices',
    why: 'Two apprentices start in February and need their own tool sets.',
    by: 'pell',
    supplier: 'ferrant',
    date: '2026-12-22',
    neededBy: '2027-01-29',
    items: [
      ['Joinery tool set', 2, 'set', 318_00],
      ['Bar clamp 800 mm', 12, 'pcs', 19_50],
    ],
    outcome: { type: 'pending', signed: 0 },
  },
  {
    title: 'Gate drive repair',
    why: 'The yard gate opens only by hand since Monday, deliveries have to wait outside.',
    by: 'thornby',
    supplier: 'voltane',
    date: '2026-12-23',
    neededBy: '2027-01-08',
    items: [
      ['Gate drive unit', 1, 'pcs', 1_640_00],
      ['Repair, two technicians', 6, 'hour', 88_00],
    ],
    outcome: { type: 'pending', signed: 0 },
  },
  {
    title: 'Archive boxes for year-end closing',
    why: 'The 2026 files move to the archive in January and the shelves need new boxes.',
    by: 'castellan',
    supplier: 'deskmere',
    date: '2026-12-23',
    neededBy: '2027-01-11',
    items: [['Archive boxes and binders', 1, 'set', 280_00]],
    outcome: { type: 'pending', signed: 0 },
  },
  {
    title: 'Spare belts for the sanding line',
    why: 'Wide belts wear out faster with the new lacquer.',
    by: 'pell',
    supplier: 'ferrant',
    date: '2026-12-24',
    neededBy: '2027-01-20',
    items: [
      ['Sanding belt 1350 mm, grit 120', 30, 'pcs', 21_80],
      ['Sanding belt 1350 mm, grit 180', 30, 'pcs', 21_80],
    ],
    outcome: { type: 'draft' },
  },
  {
    title: 'Laptop bags',
    why: 'For the people who travel to dealers.',
    by: 'loom',
    supplier: 'deskmere',
    date: '2026-12-23',
    neededBy: '2027-01-29',
    items: [['Laptop bag 16"', 5, 'pcs', 48_00]],
    outcome: { type: 'draft' },
  },
];

// ---------------------------------------------------------------------------
// Building the trail
// ---------------------------------------------------------------------------

const people = new Map(
  PEOPLE.map(([id, name, title, role, departmentId]) => [
    id,
    { id, name, title, role, departmentId },
  ]),
);

function person(id: string) {
  const found = people.get(id);
  if (!found) throw new Error(`Unknown person ${id}`);
  return found;
}

const isWeekend = (date: string) => [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay());

function nextWorkday(date: string): string {
  let next = date;
  do {
    next = new Date(Date.parse(`${next}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  } while (isWeekend(next));
  return next;
}

const at = (date: string, hour: number, minute: number): Date =>
  new Date(`${date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+02:00`);

interface LogEntry {
  actorId: string;
  type: EventType;
  detail: string;
  createdAt: Date;
}

/** Totals already submitted per department and quarter, to know who is over the limit. */
const committed = new Map<string, number>();

async function seedRequest(seed: RequestSeed, index: number, orderNumber: () => string) {
  const requester = person(seed.by);
  const department = DEPARTMENTS.find((item) => item.id === requester.departmentId);
  if (!department) throw new Error(`Unknown department ${requester.departmentId}`);
  if (isWeekend(seed.date)) throw new Error(`${seed.title}: ${seed.date} is a weekend`);

  const items = seed.items.map(([description, quantity, unit, unitPrice], position) => ({
    id: `item-${index + 1}-${position + 1}`,
    position,
    description,
    quantity,
    unit,
    unitPrice,
  }));
  const total = requestTotal(items);
  const { outcome } = seed;
  const minute = (index * 7) % 60;
  const log: LogEntry[] = [];
  const steps: Omit<Prisma.ApprovalStepUncheckedCreateInput, 'requestId'>[] = [];

  const write = (actorId: string, type: EventType, createdAt: Date, detail = '') => {
    if (createdAt > at(TODAY, 14, 0)) throw new Error(`${seed.title}: ${type} is in the future`);
    log.push({ actorId, type, detail, createdAt });
  };
  const createdAt = at(seed.date, 9, minute);
  write(requester.id, 'CREATED', createdAt);

  let day = seed.date;
  let submittedAt: Date | null = null;
  let approvedAt: Date | null = null;
  let quarter: string | null = null;
  let overLimit = false;
  let round = 0;

  const signerOf = (stage: Parameters<typeof canSignStage>[0], pick: number) => {
    const signing = { requesterId: requester.id, managerId: department.manager };
    const candidates = [...people.values()].filter((item) => canSignStage(stage, item, signing));
    const signer = candidates[pick % candidates.length];
    if (!signer) throw new Error(`${seed.title}: nobody can sign ${stage}`);
    return signer;
  };

  const submit = () => {
    round += 1;
    submittedAt = at(day, 10, minute);
    quarter = quarterOf(day);
    const key = `${department.id}:${quarter}`;
    const limit = quarter.endsWith('Q3') ? department.q3 : department.q4;
    overLimit = total > limit - (committed.get(key) ?? 0);
    write(requester.id, 'SUBMITTED', submittedAt, overLimit ? 'Over the department limit' : '');
    return approvalRoute(total, overLimit);
  };

  /** Signs `signed` stages, then optionally stops the round; the rest is left open or skipped. */
  const runRound = (
    signed: number,
    stop?: { status: 'REJECTED' | 'RETURNED'; comment: string },
  ) => {
    const route = submit();
    route.forEach((stage, position) => {
      let status: StepStatus = 'WAITING';
      let decided: { decidedById: string; decidedAt: Date } | undefined;
      const stopsHere = stop && position === signed;
      if (position < signed || stopsHere) {
        if (position > 0) day = nextWorkday(day);
        const signer = signerOf(stage, index);
        const decidedAt = at(day, 12 + position, minute);
        decided = { decidedById: signer.id, decidedAt };
        status = stopsHere ? stop.status : 'APPROVED';
        if (stopsHere) write(signer.id, stop.status, decidedAt, stop.comment);
        else write(signer.id, 'STEP_APPROVED', decidedAt, STAGE_LABELS[stage]);
      } else if (stop) {
        status = 'SKIPPED';
      }
      const comment = stopsHere ? stop.comment : '';
      steps.push({ round, position, stage, status, comment, ...decided });
      if (status === 'APPROVED' && position === route.length - 1) {
        approvedAt = decided?.decidedAt ?? null;
      }
    });
    if (!stop && signed > route.length) throw new Error(`${seed.title}: route is shorter`);
  };

  const ALL = 3;
  const routeLength = () => {
    const key = `${department.id}:${quarterOf(day)}`;
    const limit = quarterOf(day).endsWith('Q3') ? department.q3 : department.q4;
    return approvalRoute(total, total > limit - (committed.get(key) ?? 0)).length;
  };

  if (seed.firstRound) {
    runRound(1, { status: 'RETURNED', comment: seed.firstRound });
    day = nextWorkday(day);
    write(requester.id, 'EDITED', at(day, 9, minute));
  }

  switch (outcome.type) {
    case 'draft':
      break;
    case 'pending':
      runRound(outcome.signed);
      break;
    case 'returned':
      runRound(outcome.signed, { status: 'RETURNED', comment: outcome.comment });
      break;
    case 'rejected':
      runRound(outcome.signed, { status: 'REJECTED', comment: outcome.comment });
      break;
    case 'cancelled': {
      runRound(0);
      for (const step of steps) step.status = 'SKIPPED';
      day = nextWorkday(day);
      write(requester.id, 'CANCELLED', at(day, 11, minute));
      break;
    }
    default:
      runRound(Math.min(ALL, routeLength()));
  }

  if (['pending', 'approved', 'ordered'].includes(outcome.type)) {
    const key = `${department.id}:${quarter}`;
    committed.set(key, (committed.get(key) ?? 0) + total);
  }

  let order: Prisma.PurchaseOrderUncheckedCreateWithoutRequestInput | undefined;
  let status: Prisma.PurchaseRequestUncheckedCreateInput['status'];
  if (outcome.type === 'ordered') {
    day = nextWorkday(day);
    const buyer = index % 3 === 0 ? 'finch' : 'aalders';
    const number = orderNumber();
    const orderedAt = at(day, 11, minute);
    write(buyer, 'ORDERED', orderedAt, number);

    const received = items.map(() => 0);
    const receipts = (outcome.receipts ?? []).map(([date, note, quantities], position) => {
      const receivedBy = position % 2 === 0 ? requester.id : buyer;
      const receivedAt = at(date, 13, minute);
      quantities.forEach((quantity, item) => {
        received[item] = (received[item] ?? 0) + quantity;
      });
      const complete = items.every((item, i) => (received[i] ?? 0) >= item.quantity);
      write(
        receivedBy,
        'GOODS_RECEIVED',
        receivedAt,
        complete ? 'Delivery complete' : 'Partial delivery',
      );
      return {
        receivedById: receivedBy,
        receivedAt,
        note,
        lines: {
          create: items.flatMap((item, i) => {
            const quantity = quantities[i] ?? 0;
            return quantity > 0 ? [{ itemId: item.id, quantity }] : [];
          }),
        },
      };
    });
    const complete = items.every((item, i) => (received[i] ?? 0) >= item.quantity);
    const closedAt = outcome.closed ? at(outcome.closed[0], 15, minute) : null;
    if (outcome.closed && closedAt) write(buyer, 'ORDER_CLOSED', closedAt, outcome.closed[1]);
    status = complete ? 'RECEIVED' : closedAt ? 'CLOSED' : 'ORDERED';
    order = {
      number,
      createdById: buyer,
      createdAt: orderedAt,
      expectedDate: new Date(`${outcome.expected}T00:00:00Z`),
      closedAt,
    };
    await createRequest(status);
    const { id: orderId } = await prisma.purchaseOrder.findUniqueOrThrow({ where: { number } });
    for (const receipt of receipts) await prisma.receipt.create({ data: { orderId, ...receipt } });
    return;
  }
  const statuses = {
    draft: 'DRAFT',
    pending: 'PENDING',
    returned: 'RETURNED',
    rejected: 'REJECTED',
    cancelled: 'CANCELLED',
    approved: 'APPROVED',
  } as const;
  await createRequest(statuses[outcome.type]);

  async function createRequest(finalStatus: typeof status) {
    for (const [author, date, text] of seed.comments ?? []) {
      write(author, 'COMMENT', at(date, 16, minute), text);
    }
    log.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    await prisma.purchaseRequest.create({
      data: {
        number: documentNumber('PR', 2026, index + 1),
        title: seed.title,
        justification: seed.why,
        status: finalStatus,
        requesterId: requester.id,
        departmentId: requester.departmentId,
        supplierId: seed.supplier,
        neededBy: new Date(`${seed.neededBy}T00:00:00Z`),
        total,
        quarter,
        overLimit,
        round,
        createdAt,
        submittedAt,
        approvedAt,
        items: { create: items },
        steps: { create: steps },
        events: { create: log },
        order: order && { create: order },
      },
    });
  }
}

async function main(): Promise<void> {
  await prisma.receipt.deleteMany();
  await prisma.purchaseOrder.deleteMany();
  await prisma.purchaseRequest.deleteMany();
  await prisma.department.updateMany({ data: { managerId: null } });
  await prisma.user.deleteMany();
  await prisma.department.deleteMany();
  await prisma.supplier.deleteMany();
  await prisma.counter.deleteMany();

  await prisma.department.createMany({ data: DEPARTMENTS.map(({ id, name }) => ({ id, name })) });
  await prisma.user.createMany({
    data: [...people.values()].map((item) => ({
      ...item,
      email: `${item.name.toLowerCase().replace(' ', '.')}@brindlemark.example.com`,
    })),
  });
  for (const { id, manager, q3, q4 } of DEPARTMENTS) {
    await prisma.department.update({
      where: { id },
      data: {
        managerId: manager,
        limits: {
          create: [
            { quarter: '2026-Q3', amount: q3 },
            { quarter: '2026-Q4', amount: q4 },
            // Next quarter starts from the same amounts until finance adjusts them.
            { quarter: '2027-Q1', amount: q4 },
          ],
        },
      },
    });
  }
  await prisma.supplier.createMany({
    data: SUPPLIERS.map(([id, name, category, contactName, email, paymentDays, active = true]) => ({
      id,
      name,
      category,
      contactName,
      email,
      paymentDays,
      active,
      createdAt: at('2026-01-12', 10, 0),
    })),
  });

  let orders = 0;
  const orderNumber = () => {
    orders += 1;
    return documentNumber('PO', 2026, orders);
  };
  const byDate = [...REQUESTS].sort((a, b) => a.date.localeCompare(b.date));
  for (const [index, request] of byDate.entries()) await seedRequest(request, index, orderNumber);
  await prisma.counter.createMany({
    data: [
      { key: 'PR-2026', value: byDate.length },
      { key: 'PO-2026', value: orders },
    ],
  });

  console.log(
    `Seeded ${DEPARTMENTS.length} departments, ${PEOPLE.length} people, ${SUPPLIERS.length} suppliers, ${byDate.length} requests and ${orders} orders`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
