import { warnOptional } from './error-feedback.js';
import { sharedSession } from './shared-session.js?v=login-1';
import { moduleHeading, bindModuleLogout } from './module-heading.js?v=firmowe-20261223-18';
import {
  openDocumentStore,
  documentRecoveryMarkup,
} from './shared-document-store.js?v=firmowe-20261223-18';
const STORE = 'mes2_tds_document_v1';
const NAVY = '#1f3f6e',
  BLUE = '#2f6db5',
  BAND = '#e3edf7',
  BG = '#f5f8fc',
  TXT = '#5b6b82',
  LINE = '#c9d6e6';
const clone = (x) => JSON.parse(JSON.stringify(x));
const esc = (x) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const opt = (id, pl, en = pl) => ({ id, pl, en });
const DEF = {
  paper: [
    opt('p13', 'Biały 13 g/m², FSC', 'White 13 gsm, FSC'),
    opt('p14', 'Biały 14 g/m²', 'White 14 gsm'),
    opt('p16', 'Bielony 16 g/m²', 'Bleached 16 gsm'),
    opt('rice', 'Papier ryżowy 12 g/m²', 'Rice paper 12 gsm'),
  ],
  gum: [
    opt('arab', 'Naturalna guma arabska', 'Natural gum arabic'),
    opt('syn', 'Klej syntetyczny', 'Synthetic adhesive'),
    opt('none', 'Bez gumy', 'Ungummed'),
  ],
  finishing: [
    opt('matt', 'Lakier matowy', 'Matt varnish'),
    opt('gloss', 'Lakier błyszczący', 'Gloss varnish'),
    opt('soft', 'Soft-touch'),
    opt('none', 'Brak', 'None'),
  ],
  storage: [
    opt(
      'st1',
      'Przechowywać w suchym miejscu, 15–25 °C, wilgotność 40–60%, z dala od światła słonecznego. Nie piętrzyć więcej niż 2 palet.',
      'Store dry at 15–25 °C, RH 40–60%, away from direct sunlight. Do not stack more than 2 pallets.',
    ),
    opt(
      'st2',
      'Chronić przed wilgocią i zapachami. Przechowywać w oryginalnym opakowaniu.',
      'Protect from moisture and strong odours. Keep in original packaging.',
    ),
  ],
  levels: [
    opt('product', 'Produkt', 'Product'),
    opt('display', 'Display'),
    opt('master', 'Karton zbiorczy', 'Master case'),
    opt('pallet', 'Paleta', 'Pallet'),
  ],
  steps: [
    {
      id: 'feed',
      pl: 'Druk offsetowy',
      en: 'Offset printing',
      dpl: 'Zadrukowywanie okładek techniką offsetową',
      den: 'Offset printing of booklet covers',
    },
    {
      id: 'cut',
      pl: 'Perforowanie',
      en: 'Perforating',
      dpl: 'Perforowanie arkuszy na listki filter tips',
      den: 'Perforating sheets into filter tip booklets',
    },
    {
      id: 'asm',
      pl: 'Klejenie grzbietowe',
      en: 'Spine gluing',
      dpl: 'Łączenie okładek i listków w bloczki za pomocą kleju na grzbiecie.',
      den: 'Covers and leaves joined into blocks with adhesive along the spine.',
    },
    {
      id: 'insp',
      pl: 'Rozcinanie',
      en: 'Cutting',
      dpl: 'Rozcinanie sklejonych bloków do docelowego formatu produktu',
      den: 'Cutting glued blocks to the final product size',
    },
    {
      id: 'disp',
      pl: 'Pakowanie w display',
      en: 'Display packing',
      dpl: 'Pakowanie gotowych bloczków do opakowań ekspozycyjnych (displayów).',
      den: 'Packing finished blocks into display packaging.',
    },
    {
      id: 'case',
      pl: 'Zgrzewanie termokurczliwe',
      en: 'Shrink wrapping',
      dpl: 'Zabezpieczanie displayów folią termokurczliwą POF.',
      den: 'Protecting displays with POF shrink film.',
    },
    {
      id: 'bfeed',
      pl: 'Podawanie boxów',
      en: 'Box feeding',
      dpl: 'Pudełka z nadrukiem podawane z magazynka na linię pakującą.',
      den: 'Printed boxes fed from the magazine to the packing line.',
    },
    {
      id: 'bdisp',
      pl: 'Pakowanie w display',
      en: 'Display packing',
      dpl: 'Pudełka układane w display zgodnie ze schematem pakowania.',
      den: 'Boxes arranged in displays according to the packing pattern.',
    },
    {
      id: 'dfilm',
      pl: 'Foliowanie display',
      en: 'Display shrink-wrapping',
      dpl: 'Display owijany folią termokurczliwą POF i zaklejany taśmą.',
      den: 'Displays wrapped in POF shrink film and sealed with tape.',
    },
    {
      id: 'pal',
      pl: 'Paletyzacja',
      en: 'Palletising',
      dpl: 'Kartony układane na palecie EUR z przekładkami, owinięcie folią stretch i etykieta palety.',
      den: 'Cases stacked on a EUR pallet with layer pads, stretch-wrapped and labelled.',
    },
  ],
  comps: [
    {
      id: 'bk',
      level: 'product',
      pl: 'Booklet bibułek',
      en: 'Rolling paper booklet',
      mat: 'Paper',
      dim: '108×44×6 mm',
      mass: '4.2 g',
      qty: '1',
      on: true,
    },
    {
      id: 'db',
      level: 'display',
      pl: 'Pusty display',
      en: 'Empty display',
      mat: 'Paper – PAP 21',
      dim: '',
      mass: '75.8 g',
      qty: '1',
      on: true,
    },
    {
      id: 'sf',
      level: 'display',
      pl: 'Folia termokurczliwa',
      en: 'Display shrink film',
      mat: 'Plastic – POF',
      dim: '',
      mass: '2.6 g',
      qty: '1',
      on: true,
    },
    {
      id: 'mc',
      level: 'master',
      pl: 'Karton zbiorczy',
      en: 'Master case',
      mat: 'Paper – PAP 20',
      dim: '',
      mass: '214 g',
      qty: '1',
      on: true,
    },
    {
      id: 'tp',
      level: 'master',
      pl: 'Taśma zamykająca',
      en: 'Sealing tape',
      mat: 'Plastic – PE',
      dim: '',
      mass: '2.6 g',
      qty: '1',
      on: true,
    },
    {
      id: 'ml',
      level: 'master',
      pl: 'Etykieta kartonu',
      en: 'Master case label',
      mat: 'Paper – PAP 22',
      dim: '',
      mass: '0.85 g',
      qty: '1',
      on: true,
    },
    {
      id: 'pl',
      level: 'pallet',
      pl: 'Paleta drewniana',
      en: 'Wooden pallet',
      mat: 'Wood – FOR50',
      dim: '1200×800 mm',
      mass: '15 000 g',
      qty: '1',
      on: true,
    },
    {
      id: 'sw',
      level: 'pallet',
      pl: 'Folia stretch',
      en: 'Stretch film',
      mat: 'Plastic – LDPE 04',
      dim: '',
      mass: '840 g',
      qty: '1',
      on: true,
    },
    {
      id: 'pt',
      level: 'pallet',
      pl: 'Etykieta palety',
      en: 'Pallet label',
      mat: 'Paper – PAP 22',
      dim: '',
      mass: '1.5 g',
      qty: '1',
      on: true,
    },
    {
      id: 'bh',
      level: 'pallet',
      pl: 'Kaptur dolny',
      en: 'Bottom hood film',
      mat: 'Plastic – POF',
      dim: '',
      mass: '450 g',
      qty: '1',
      on: false,
    },
    {
      id: 'pb',
      level: 'pallet',
      pl: 'Płyta wiórowa',
      en: 'Particleboard sheet',
      mat: 'Wood – FOR50',
      dim: '',
      mass: '1 800 g',
      qty: '2',
      on: false,
    },
    {
      id: 'lp',
      level: 'pallet',
      pl: 'Przekładki',
      en: 'Layer pads',
      mat: 'Paper – PAP 20',
      dim: '',
      mass: '305 g',
      qty: '2',
      on: false,
    },
    {
      id: 'th',
      level: 'pallet',
      pl: 'Kaptur górny',
      en: 'Top hood film',
      mat: 'Plastic – POF',
      dim: '',
      mass: '450 g',
      qty: '1',
      on: false,
    },
    {
      id: 'ps',
      level: 'pallet',
      pl: 'Taśma wiążąca',
      en: 'Pallet strapping tape',
      mat: 'Plastic – PP 05',
      dim: '',
      mass: '15 g',
      qty: '2',
      on: false,
    },
  ],
  certs: [
    opt('fsc', 'FSC® Mix'),
    opt('pefc', 'PEFC'),
    opt('iso9001', 'ISO 9001'),
    opt('reach', 'REACH'),
  ],
  gram: [
    '-',
    '120',
    '130',
    '140',
    '150',
    '160',
    '170',
    '180',
    '190',
    '200',
    '210',
    '220',
    '230',
    '240',
    '250',
    '260',
    '270',
    '280',
    '290',
    '300',
    '310',
    '320',
    '330',
    '340',
    '350',
    '360',
    '370',
    '380',
    '390',
    '400',
  ].map((x) => opt(x, x)),
  zadruk: [
    'Brak zadruku',
    'Dwustronnie – całość (C1, C2, C3, C4)',
    'Zewnątrz – pełen przód i tył (C1 + C4)',
    'Wewnątrz – pełen przód i tył (C2 + C3)',
    'Zewnątrz (C1 + C4) + przód wewnątrz (C2)',
    'Zewnątrz (C1 + C4) + tył wewnątrz (C3)',
    'Jednostronnie – tylko przód zewnątrz (C1)',
    'Jednostronnie – tylko przód wewnątrz (C2)',
    'Jednostronnie – tylko tył wewnątrz (C3)',
    'Jednostronnie – tylko tył zewnątrz (C4)',
    'Front obustronnie (C1 + C2)',
    'Tył obustronnie (C3 + C4)',
    'Obustronnie (C1 + C2)',
    'Jednostronnie (C2)',
    'Jednostronnie (C1)',
  ].map((x) => opt(x, x)),
  roz: [
    'CMYK',
    'Pantone',
    'HKS',
    'Multicolor',
    'RAL',
    'NCS',
    'Toyo',
    'DIC',
    'ECG',
    'Hexachrome',
    'LAB',
    'HEX',
    'RGB',
    'C+K+Pantone 203c',
    'Brak',
    'Pantone PMS 2132',
  ].map((x) => opt(x, x)),
  press: [
    '-',
    '0/0',
    '1/0',
    '1/1',
    '2/0',
    '2/1',
    '2/2',
    '3/0',
    '3/1',
    '3/2',
    '3/3',
    '4/0',
    '4/1',
    '4/2',
    '4/3',
    '4/4',
  ].map((x) => opt(x, x)),
  varn: [
    'brak',
    'błysk lakier',
    'mat lakier',
    'soft lakier',
    'błysk folia',
    'mat folia',
    'soft folia',
    'Folia Anti-Scratch',
    'Hotstamping',
    'UV wybiórczy',
    'UV puchnący',
    'Holo',
  ].map((x) => opt(x, x)),
  foil: [
    'Tak',
    'Nie',
    'Tak – Zewnątrz + Wewnątrz',
    'Tak – Zewnątrz',
    'Tak – Wewnątrz',
    'Tak – Awers',
    'Tak – Rewers',
    'Tak – Awers + Rewers',
  ].map((x) => opt(x, x)),
  perf: ['Brak', '1', '2', '3', '4', '5', '3+1'].map((x) => opt(x, x)),
  yn: [opt('yes', 'Tak', 'Yes'), opt('no', 'Nie', 'No')],
  ptypes: ['Offset Biały', 'Offset Druk', 'Cyfra Druk', 'Brak', 'Stock_Sklep'].map((x) =>
    opt(x, x),
  ),
  fcolor: [
    'Biały',
    'Eko',
    'Czarny',
    '3 kolor',
    'Niebieski',
    'Różowy',
    'Oliwkowy',
    'Fioletowy',
    'Inny',
  ].map((x) => opt(x, x)),
  fdim: [
    '-',
    'Emburn (53x20)',
    'BS_Style (49x22)',
    'King Size (108x25)',
    '1 i ¼ (76 × 43)',
    '60x18',
    '57x23',
    'Ritual 53x18',
    '54x25',
    '53x20',
  ].map((x) => opt(x, x)),
  bcolor: [
    'Biały 12,5 gsm',
    'Biały 14 gsm',
    'Unbleached',
    'Hemp',
    'Różowy',
    'Niebieski',
    'Zielony',
    'Inny',
    'Sekwencja Pink/Blue/Pink',
  ].map((x) => opt(x, x)),
};
const PR = (id, pl, en, dim = false) => ({
  id,
  pl,
  en,
  rows: [
    ...(dim ? [[id + '_dim', 'Wymiary', 'Dimensions']] : []),
    [id + '_gram', 'Gramatura', 'Grammage', 'gram'],
    [id + '_zad', 'Zadruk', 'Print sides', 'zadruk'],
    [id + '_roz', 'Rozbarwienie', 'Colour separation', 'roz'],
    [id + '_druk', 'Druk (kombinacja maszynowa)', 'Press combination', 'press'],
    [id + '_lak', 'Folia / lakier – rodzaj', 'Film / varnish type', 'varn'],
    [id + '_front', 'Foliowanie / lakierowanie front', 'Film / varnish front', 'foil'],
    [id + '_tyl', 'Foliowanie / lakierowanie tył', 'Film / varnish back', 'foil'],
    [id + '_wyk', 'Numer wykrojnika', 'Die-cut no.'],
  ],
});
const BLOCKS = [
  {
    id: 'lf',
    pl: 'Booklet – listki',
    en: 'Booklet – leaves',
    rows: [
      ['format', 'Format (zamknięty)', 'Format (closed)'],
      ['paper', 'Papier', 'Paper', 'paper'],
      ['bcol', 'Kolor papieru', 'Paper colour', 'bcolor'],
      ['gum', 'Klej / guma', 'Gum', 'gum'],
      ['finishing', 'Wykończenie', 'Finishing', 'finishing'],
    ],
  },
  PR('bl', 'Kartonik bletki – druk', 'Booklet board – printing'),
  PR('ok', 'Okładka – druk', 'Cover – printing'),
  PR('br', 'Box – druk', 'Box – printing', true),
  {
    id: 'ft',
    pl: 'Filtr – opis',
    en: 'Filter – description',
    rows: [
      ['ft_dim', 'Rozmiar / typ filtra', 'Filter size / type', 'fdim'],
      ['ft_col', 'Kolor filtra', 'Filter colour', 'fcolor'],
      ['ft_colx', 'Kolor (jeśli „Inny”)', 'Colour (if “Other”)'],
      ['ft_gram', 'Gramatura papieru', 'Paper grammage', 'gram'],
      ['ft_perf', 'Ilość perforacji', 'Perforations', 'perf'],
      ['ft_hperf', 'Dodatkowa perforacja pozioma', 'Additional horizontal perforation', 'yn'],
      ['ft_leaves', 'Ilość listków', 'Number of leaves'],
    ],
  },
  PR('af', 'Filtr – okładka – druk', 'Filter cover – printing'),
  {
    id: 'ds',
    pl: 'Display – druk',
    en: 'Display – printing',
    rows: [
      ['ds_dim', 'Wymiary', 'Dimensions'],
      ['ds_type', 'Rodzaj druku', 'Print type', 'ptypes'],
      ['ds_gram', 'Gramatura', 'Grammage', 'gram'],
      ['ds_zad', 'Zadruk', 'Print sides', 'press'],
      ['ds_roz', 'Rozbarwienie', 'Colour separation', 'roz'],
      ['ds_lak', 'Folia / lakier – rodzaj', 'Film / varnish type', 'varn'],
      ['ds_lakow', 'Foliowanie / lakierowanie', 'Film / varnish', 'foil'],
      ['ds_wyk', 'Numer wykrojnika', 'Die-cut no.'],
    ],
  },
  {
    id: 'mc',
    pl: 'Karton zbiorczy',
    en: 'Master case',
    rows: [
      ['mc_dim', 'Wymiary zewnętrzne', 'Outer dimensions'],
      ['mc_type', 'Typ kartonu', 'Case type'],
      ['mc_print', 'Nadruk / logo na kartonie', 'Printing / logo on case', 'yn'],
      ['mc_note', 'Uwagi (naklejki itp.)', 'Notes (stickers etc.)'],
    ],
  },
];
const LABELS = {
  title: ['KARTA TECHNICZNA PRODUKTU', 'TECHNICAL DATA SHEET'],
  prod: ['Produkt', 'Product'],
  sku: ['SKU / EAN', 'SKU / EAN'],
  client: ['Klient / marka', 'Client / brand'],
  docno: ['Nr dokumentu', 'Document no.'],
  ver: ['Wersja dokumentu', 'Doc. version'],
  date: ['Data wydania', 'Issue date'],
  fname: ['Plik projektu', 'Artwork file'],
  fver: ['Wersja pliku', 'File version'],
  art: ['Projekt graficzny', 'Artwork preview'],
  desc: ['Opis', 'Description'],
  sup: ['Dostawca / producent', 'Supplier / manufacturer'],
  mats: ['Dostawcy materiałów', 'Material suppliers'],
  spec: ['Specyfikacja techniczna', 'Product specification'],
  render: ['Render produktu', 'Product render'],
  proc: ['Proces pakowania', 'Packing process'],
  cert: ['Certyfikaty i zgodność', 'Certificates & compliance'],
  pstruct: ['Struktura opakowań', 'Packaging structure'],
  flowsub: [
    'Produkt → display → karton zbiorczy → paleta',
    'Product → display → master case → pallet',
  ],
  comps: ['Komponenty opakowania', 'Packaging components'],
  stor: ['Przechowywanie', 'Storage'],
  level: ['Poziom', 'Level'],
  comp: ['Element', 'Component'],
  mat: ['Materiał', 'Material'],
  dim: ['Wymiary', 'Dimensions'],
  mass: ['Masa', 'Mass'],
  qty: ['Ilość', 'Qty'],
  page: ['STRONA', 'PAGE'],
  conf: ['DOKUMENT POUFNY', 'CONFIDENTIAL DOCUMENT'],
  issued: ['Wystawił', 'Issued by'],
  appr: ['Zatwierdził', 'Approved'],
  k1: ['Listków / booklet', 'Leaves / booklet'],
  k2: ['Booklety / display', 'Booklets / display'],
  k3: ['Display / karton', 'Displays / master case'],
  k4: ['Kartony / paleta', 'Cases / pallet'],
};
const fieldDefaults = {
  product: 'BEUZ Booklet Rolling Papers – Skull',
  ptype: 'Personalizowany booklet bibułek, king size slim',
  ptypeEn: 'Printed & personalised booklet, king size slim',
  sku: 'BEUZ-BK-01',
  ean: '0000000000000',
  client: 'SAS BRP',
  docno: 'TDS/BEUZ-BK-01/2026',
  ver: '1.0',
  date: '2026-11-27',
  fname: 'BEUZ_BK_Skull_v3_final.pdf',
  fver: 'v3 (2026-11-20)',
  sup: 'Emburn Tobacco s.c.',
  supadr: 'Myśliwska 100, 42-400 Zawiercie, PL',
  supid: 'NIP 649-222-19-15 · info@emburn.pl',
  matsup: 'Papier: [uzupełnij] · Druk: [uzupełnij]',
  descPL:
    'Personalizowany booklet bibułek z autorskim nadrukiem. Okładka i listki drukowane zgodnie z zatwierdzonym plikiem projektu. Booklety składane i pakowane w pełni automatycznie na linii pakującej.',
  descEN:
    'Printed booklet of rolling papers with custom artwork. Cover and leaves are printed per the approved artwork file. Booklets are assembled and packed fully automatically on the packing line.',
  k1: '50',
  k2: '25',
  k3: '12',
  k4: '37',
  format: '108 × 44 mm',
  paper: 'p13',
  bcol: 'Biały 12,5 gsm',
  gum: 'arab',
  finishing: 'matt',
  storage: 'st1',
  apprv: 'Dariusz Łączek',
  bl_gram: '-',
  bl_zad: 'Brak zadruku',
  bl_roz: 'CMYK',
  bl_druk: '-',
  bl_lak: 'brak',
  bl_front: 'Tak',
  bl_tyl: 'Tak',
  ds_type: 'Offset Biały',
  ds_gram: '-',
  ds_zad: '1/0',
  ds_roz: 'CMYK',
  ds_lak: 'brak',
  ds_lakow: 'Tak',
  mc_print: 'yes',
  lang: 'pl',
  tpl: 'booklet',
};
const defaults = () => ({
  S: { ...fieldDefaults },
  IMG: { 1: '', 2: '' },
  dict: clone(DEF),
  blocks: { lf: true, bl: true, ds: true, mc: true },
  inc: {},
  steps: { feed: true, cut: true, asm: true, insp: true, disp: true, case: true },
  comps: Object.fromEntries(
    DEF.comps.map((x) => [x.id, { on: x.on, dim: x.dim, mass: x.mass, qty: x.qty }]),
  ),
  certs: {},
});
function readState(saved = {}) {
  const base = defaults();
  const out = {
    ...base,
    ...saved,
    S: { ...base.S, ...(saved.S || {}) },
    IMG: { ...base.IMG, ...(saved.IMG || {}) },
    blocks: { ...base.blocks, ...(saved.blocks || {}) },
    inc: { ...base.inc, ...(saved.inc || {}) },
    steps: { ...base.steps, ...(saved.steps || {}) },
    comps: { ...base.comps, ...(saved.comps || {}) },
    certs: { ...base.certs, ...(saved.certs || {}) },
    dict: { ...base.dict, ...(saved.dict || {}) },
  };
  for (const [key, defs] of Object.entries(base.dict)) {
    const old = Array.isArray(saved.dict?.[key]) ? saved.dict[key] : [];
    const ids = new Set(old.map((x) => String(x.id)));
    out.dict[key] = [...old, ...defs.filter((x) => !ids.has(String(x.id))).map(clone)];
  }
  for (const c of out.dict.comps || [])
    if (!out.comps[c.id])
      out.comps[c.id] = {
        on: Boolean(c.on),
        dim: c.dim || '',
        mass: c.mass || '',
        qty: c.qty || '1',
      };
  // Keep older saved choices, while adding newly introduced dictionary entries to existing local documents.
  return out;
}

export async function mountTds(root) {
  const token = crypto.randomUUID?.() || String(Date.now());
  root.dataset.tdsMount = token;
  const current = () =>
    root.isConnected && root.dataset.tdsMount === token && location.hash === '#/modul/tds';
  const can = (k) => sharedSession.permissions.has('tds.' + k);
  let state,
    shared,
    store,
    dictBaseline = '',
    dictCat = 'paper',
    view = 'edit',
    legacyAvailable = false;
  root.innerHTML = '<section class="panel">Pobieranie kart technicznych z bazy…</section>';
  try {
    store = await openDocumentStore(
      'tds',
      root,
      current,
      () => {
        const { dict, ...draft } = state;
        if (can('dictionary.manage') && JSON.stringify(dict) !== dictBaseline) {
          shared.dict = structuredClone(dict);
          dictBaseline = JSON.stringify(dict);
        }
        return { draft: can('document.edit') ? draft : null, shared };
      },
      () => mountTds(root),
    );
    if (!current()) return;
    shared = store.snapshot.shared;
    state = readState({ ...store.snapshot.draft, dict: shared.dict });
    dictBaseline = JSON.stringify(state.dict);
    try {
      legacyAvailable = !!localStorage.getItem(STORE);
    } catch {
      warnOptional('tds: opcjonalna operacja nie powiodła się.');
    }
  } catch (error) {
    if (current()) {
      root.innerHTML = `${moduleHeading('TDS — Generator kart technicznych', null, 'Karty techniczne', 'DOKUMENTY · KARTA TECHNICZNA')}<section class="panel" role="alert">${esc(error.message)} <button class="button" id="tds-retry">Ponów</button></section>`;
      bindModuleLogout(root);
      root.querySelector('#tds-retry').onclick = () => mountTds(root);
    }
    return;
  }
  const save = () => store.save();
  const saveNow = () => store.saveNow();
  BLOCKS.forEach((b) =>
    b.rows.forEach((r) => {
      if (
        r[3] &&
        state.dict[r[3]] &&
        !state.dict[r[3]].some((x) => String(x.id) === String(state.S[r[0]]))
      )
        state.S[r[0]] = state.dict[r[3]][0]?.id || '';
      else if (!r[3] && state.S[r[0]] === undefined) state.S[r[0]] = '';
    }),
  );
  const setView = (next) => {
    view = next;
    root.querySelector('.tds-editor').classList.toggle('is-hidden', view !== 'edit');
    root.querySelector('.tds-preview').classList.toggle('is-hidden', view !== 'preview');
    root.querySelectorAll('[data-view-tab]').forEach((b) => {
      b.classList.toggle('active', b.dataset.viewTab === view);
      b.setAttribute('aria-selected', String(b.dataset.viewTab === view));
    });
  };
  const applyTemplate = (id) => {
    state.S.tpl = id;
    if (id === 'boxdisp') {
      Object.assign(state.S, {
        ptype: 'Box + display, 10 pack',
        ptypeEn: 'Box + display, 10 pack',
        descPL:
          'Pudełko (box) z nadrukiem pakowane w display. Box i display drukowane offsetowo zgodnie z zatwierdzonym plikiem projektu. Displaye pakowane w karton zbiorczy, a kartony na paletę EUR zgodnie ze strukturą opakowań.',
        descEN:
          'Printed box packed in a display. Box and display are offset-printed per the approved artwork file. Displays are packed into master cases and cases onto EUR pallets according to the packaging structure.',
        k1: '[uzupełnij]',
        k2: '20',
        k3: '15',
        k4: '[uzupełnij]',
        br_gram: '210',
        br_zad: 'Jednostronnie (C1)',
        br_roz: 'CMYK',
        br_druk: '4/0',
        br_lak: 'brak',
        br_front: 'Tak',
        br_tyl: 'Tak',
        ds_dim: '123 × 109 × 56 mm',
        ds_gram: '250',
        ds_zad: '4/0',
        ds_roz: 'CMYK',
        ds_lak: 'brak',
        mc_dim: '262 × 234 × 296 mm',
        mc_type: 'FEFCO 0201 · E-flute · 3-ply',
      });
      Object.assign(state.blocks, {
        lf: false,
        bl: false,
        ok: false,
        br: true,
        ft: false,
        af: false,
        ds: true,
        mc: true,
      });
      Object.assign(state.steps, {
        feed: false,
        cut: false,
        asm: false,
        insp: false,
        disp: false,
        case: true,
        bfeed: true,
        bdisp: true,
        dfilm: true,
        pal: true,
      });
      state.dict.comps.forEach(
        (c) =>
          (state.comps[c.id].on = [
            'bx',
            'db',
            'dt',
            'sf',
            'mc',
            'tp',
            'ml',
            'pl',
            'bh',
            'pb',
            'lp',
            'th',
            'ps',
            'sw',
            'pt',
          ].includes(c.id)),
      );
      if (!state.dict.comps.some((c) => c.id === 'bx'))
        state.dict.comps.push({
          id: 'bx',
          level: 'product',
          pl: 'Box (pudełko z nadrukiem)',
          en: 'Printed box',
          mat: 'Paper',
          dim: '',
          mass: '',
          qty: '1',
        });
      if (!state.comps.bx) state.comps.bx = { on: true, dim: '', mass: '', qty: '1' };
    } else {
      Object.assign(state.S, {
        ptype: fieldDefaults.ptype,
        ptypeEn: fieldDefaults.ptypeEn,
        descPL: fieldDefaults.descPL,
        descEN: fieldDefaults.descEN,
        k1: fieldDefaults.k1,
        k2: fieldDefaults.k2,
        k3: fieldDefaults.k3,
        k4: fieldDefaults.k4,
        format: fieldDefaults.format,
        paper: fieldDefaults.paper,
        gum: fieldDefaults.gum,
        finishing: fieldDefaults.finishing,
      });
      Object.assign(state.blocks, {
        lf: true,
        bl: true,
        ok: false,
        br: false,
        ft: false,
        af: false,
        ds: true,
        mc: true,
      });
      Object.assign(state.steps, {
        feed: true,
        cut: true,
        asm: true,
        insp: true,
        disp: true,
        case: true,
        bfeed: false,
        bdisp: false,
        dfilm: false,
        pal: false,
      });
      state.dict.comps.forEach((c) => (state.comps[c.id].on = Boolean(c.on)));
    }
    save();
    render();
  };
  const tr = (pl, en) =>
    state.S.lang === 'pl' ? pl : state.S.lang === 'en' ? en : `${pl} / ${en}`;
  const dictName = (key, id) => {
    const x = (state.dict[key] || []).find((y) => String(y.id) === String(id));
    return x ? tr(x.pl, x.en) : String(id || '');
  };
  const txt = (key) => {
    const x = LABELS[key] || [key, key];
    return tr(...x);
  };
  const select = (key, val) =>
    `<select data-s="${key}">${(state.dict[key] || []).map((x) => `<option value="${esc(x.id)}" ${String(x.id) === String(val) ? 'selected' : ''}>${esc(x.pl)} / ${esc(x.en)}</option>`).join('')}</select>`;
  const f = (label, key, wide = false, area = false) =>
    `<label class="tds-field ${wide ? 'wide' : ''}"><span>${esc(label)}</span>${area ? `<textarea data-s="${key}" rows="3">${esc(state.S[key])}</textarea>` : `<input data-s="${key}" value="${esc(state.S[key])}" />`}</label>`;
  const blockForm = (b) =>
    `<section class="tds-subsection"><label class="tds-toggle"><input type="checkbox" data-block="${b.id}" ${state.blocks[b.id] ? 'checked' : ''}><b>${esc(b.pl)} <small>/ ${esc(b.en)}</small></b></label>${state.blocks[b.id] ? `<div class="tds-fields">${b.rows.map((r) => `<label class="tds-field"><span>${esc(r[1])} <small>/ ${esc(r[2])}</small></span>${r[3] ? select(r[3], state.S[r[0]]) : `<input data-s="${r[0]}" value="${esc(state.S[r[0]] || '')}"/>`}<label class="tds-toggle tds-inc"><input type="checkbox" data-inc="${r[0]}" ${state.inc[r[0]] !== false ? 'checked' : ''}> In PDF</label></label>`).join('')}</div>` : ''}</section>`;
  const preview = () => {
    const s = state.S,
      spec = BLOCKS.filter((b) => state.blocks[b.id])
        .map((b) => {
          const rows = b.rows
            .filter((r) => state.inc[r[0]] !== false && String(s[r[0]] || '').trim())
            .map((r) => [r[1], r[2], r[3] ? dictName(r[3], s[r[0]]) : s[r[0]]]);
          return rows.length
            ? `<div class="tds-preview-table"><h4>${esc(tr(b.pl, b.en))}</h4>${rows.map((r) => `<div><span>${esc(tr(r[0], r[1]))}</span><b>${esc(r[2])}</b></div>`).join('')}</div>`
            : '';
        })
        .join('');
    const active = state.dict.comps.filter((c) => state.comps[c.id]?.on),
      steps = state.dict.steps.filter((x) => state.steps[x.id]);
    const page = (num, title, inside) =>
      `<article class="tds-paper"><header><b>EMBURN</b><span>${esc(txt('title'))}</span></header><div class="tds-paper-content">${inside}</div><footer><span>Production Management System - Emburn</span><span>${esc(txt('conf'))} · ${esc(txt('page'))} ${num} / 3</span></footer></article>`;
    const metadata = [
      ['prod', s.product],
      ['sku', `${s.sku} / ${s.ean}`],
      ['client', s.client],
      ['docno', s.docno],
      ['ver', s.ver],
      ['date', s.date],
      ['fname', s.fname],
      ['fver', s.fver],
    ];
    const activeCerts = state.dict.certs.filter((c) => state.certs[c.id]?.on);
    const p1 = page(
      1,
      txt('title'),
      `<h1>${esc(txt('title'))}</h1><p class="tds-subtitle">${esc(s.product)} — ${esc(tr(s.ptype, s.ptypeEn))}</p><div class="tds-meta">${metadata.map(([k, v]) => `<div><small>${esc(txt(k))}</small><b>${esc(v)}</b></div>`).join('')}</div><h3>${esc(txt('art'))}</h3><div class="tds-art">${state.IMG[1] ? `<img src="${state.IMG[1]}">` : 'PNG · podgląd projektu'}</div><div class="tds-kpis">${['k1', 'k2', 'k3', 'k4'].map((k, i) => `<div><small>${esc(txt(k))}</small><b>${esc(s[k])}</b></div>`).join('')}</div><h3>${esc(txt('desc'))}</h3><p>${esc(s.descPL)}</p>${s.lang !== 'pl' ? `<p><i>${esc(s.descEN)}</i></p>` : ''}<h3>${esc(txt('sup'))}</h3><b>${esc(s.sup)}</b><p>${esc(s.supadr)}<br>${esc(s.supid)}</p><p><b>${esc(txt('mats'))}: </b>${esc(s.matsup)}</p>${activeCerts.length ? `<h3>${esc(txt('cert'))}</h3><div class="tds-cert-list">${activeCerts.map((c) => `<div><b>${esc(tr(c.pl, c.en))}</b><span>${esc([state.certs[c.id].scope, state.certs[c.id].no, state.certs[c.id].valid].filter(Boolean).join(' · '))}</span></div>`).join('')}</div>` : ''}`,
    );
    const p2 = page(
      2,
      txt('spec'),
      `<h1>${esc(txt('spec'))}</h1><p class="tds-subtitle">${esc(s.product)} · ${esc(s.sku)} · v${esc(s.ver)}</p><h3>${esc(txt('render'))}</h3><div class="tds-art tds-render">${state.IMG[2] ? `<img src="${state.IMG[2]}">` : 'Render produktu'}</div><h3>${esc(txt('spec'))}</h3><div class="tds-spec-grid">${spec}</div><h3>${esc(txt('proc'))}</h3><div class="tds-step-grid">${steps.map((x, i) => `<div><b>${i + 1}. ${esc(tr(x.pl, x.en))}</b><span>${esc(state.S.lang === 'en' ? x.den : x.dpl)}</span>${state.S.lang === 'both' ? `<i>${esc(x.den)}</i>` : ''}</div>`).join('')}</div>`,
    );
    const flow = state.dict.levels.filter((l) => active.some((c) => c.level === l.id));
    const p3 = page(
      3,
      txt('pstruct'),
      `<h1>${esc(txt('pstruct'))}</h1><p class="tds-subtitle">${esc(txt('flowsub'))}</p><div class="tds-flow">${flow.map((l) => `<b>${esc(tr(l.pl, l.en))}</b>`).join('<span>›</span>')}</div><h3>${esc(txt('comps'))}</h3><table class="tds-component-table"><thead><tr>${['level', 'comp', 'mat', 'dim', 'mass', 'qty'].map((k) => `<th>${esc(txt(k))}</th>`).join('')}</tr></thead><tbody>${active.map((c) => `<tr><td>${esc(dictName('levels', c.level))}</td><td>${esc(tr(c.pl, c.en))}</td><td>${esc(c.mat)}</td><td>${esc(state.comps[c.id].dim)}</td><td>${esc(state.comps[c.id].mass)}</td><td>${esc(state.comps[c.id].qty)}</td></tr>`).join('')}</tbody></table><h3>${esc(txt('stor'))}</h3><p>${esc(dictName('storage', s.storage))}</p><div class="tds-signs"><span>${esc(txt('issued'))}: ${esc(s.sup)}</span><span>${esc(txt('appr'))}: ${esc(s.apprv)}</span><span>${esc(txt('date'))}: ${esc(s.date)}</span></div>`,
    );
    root.querySelector('.tds-preview-pages').innerHTML = p1 + p2 + p3;
  };
  const render = () => {
    const dictEditor = `<div class="tds-dict-editor"><label class="tds-field"><span>Edytowany słownik</span><select data-dict-cat>${Object.keys(
      state.dict,
    )
      .map(
        (k) =>
          `<option value="${esc(k)}" ${k === dictCat ? 'selected' : ''}>${esc(k)} (${state.dict[k].length})</option>`,
      )
      .join(
        '',
      )}</select></label><div class="tds-dict-rows">${(state.dict[dictCat] || []).map((x, i) => `<div class="tds-dict-row"><input data-dict-field="pl" data-dict-index="${i}" value="${esc(x.pl || '')}" placeholder="Polski"><input data-dict-field="en" data-dict-index="${i}" value="${esc(x.en || '')}" placeholder="English">${['steps', 'comps'].includes(dictCat) ? `<input data-dict-field="dpl" data-dict-index="${i}" value="${esc(x.dpl || '')}" placeholder="Opis PL"><input data-dict-field="den" data-dict-index="${i}" value="${esc(x.den || '')}" placeholder="Description EN">` : ''}<button type="button" class="button secondary" data-dict-remove="${i}">Usuń</button></div>`).join('')}</div><button type="button" class="button secondary" data-dict-add>Dodaj pozycję</button></div>`;
    root.innerHTML = `${moduleHeading('TDS — Generator kart technicznych', null, 'Formularz i podgląd kart technicznych', 'DOKUMENTY · KARTA TECHNICZNA')}<div class="tds-heading-actions"><button class="button" data-pdf>Pobierz PDF</button><button class="button secondary" data-save>Zapisz szkic</button><button class="button secondary" data-print>Drukuj</button><small data-document-status role="status"></small></div>${documentRecoveryMarkup}
  <section class="panel"><div class="card-form-actions">
  ${can('archive.manage') && can('document.edit') ? '<button class="button" data-archive-save>Zapisz kartę w archiwum</button>' : ''}
  <select data-archive-select><option value="">Wybierz kartę z archiwum</option>${shared.docs.map((d, i) => `<option value="${i}">${esc(d.number)} · ${esc(d.product)} · ${esc(d.version)}</option>`).join('')}</select>
  ${can('document.edit') ? '<button class="button secondary" data-archive-open>Otwórz kopię</button>' : ''}
  ${can('archive.manage') ? '<button class="button secondary" data-archive-delete>Usuń z archiwum</button>' : ''}
  ${legacyAvailable && can('document.edit') && can('dictionary.manage') ? '<button class="button" data-legacy>Przenieś dane z tej przeglądarki</button>' : ''}
  </div></section><nav class="tds-tabs" role="tablist" aria-label="Widok TDS"><button type="button" class="active" data-view-tab="edit" role="tab" aria-selected="true">Edycja</button><button type="button" data-view-tab="preview" role="tab" aria-selected="false">Podgląd</button></nav><div class="tds-layout"><section class="panel tds-editor"><div class="tds-form-heading"><div><div class="eyebrow">EDYCJA DOKUMENTU</div><h2>Jedna karta, wszystkie pola</h2></div><label class="tds-lang"><span>Język PDF / podglądu</span><select data-lang><option value="pl" ${state.S.lang === 'pl' ? 'selected' : ''}>Polski (PL)</option><option value="en" ${state.S.lang === 'en' ? 'selected' : ''}>English (EN)</option><option value="both" ${state.S.lang === 'both' ? 'selected' : ''}>Polski + English (PL/EN)</option></select></label></div><details class="tds-section" open><summary>1. Dane dokumentu i produktu</summary><div class="tds-fields"><label class="tds-field"><span>Szablon produktu / Product template</span><select data-tpl><option value="booklet" ${state.S.tpl === 'booklet' ? 'selected' : ''}>Booklet bibułek</option><option value="boxdisp" ${state.S.tpl === 'boxdisp' ? 'selected' : ''}>Box + Display (wzór: Medusa)</option></select></label>${f('Produkt', 'product', true)}${f('Typ produktu / podtytuł (PL)', 'ptype')}${f('Product type / subtitle (EN)', 'ptypeEn')}${f('SKU', 'sku')}${f('EAN', 'ean')}${f('Klient / marka', 'client')}${f('Numer dokumentu', 'docno')}${f('Wersja dokumentu', 'ver')}${f('Data wydania', 'date')}${f('Nazwa pliku projektu', 'fname')}${f('Wersja pliku projektu', 'fver')}</div></details><details class="tds-section" open><summary>2. Dostawca, opisy i parametry kluczowe</summary><div class="tds-fields">${f('Nazwa dostawcy / producenta', 'sup')}${f('Adres', 'supadr')}${f('NIP / kontakt', 'supid')}${f('Dostawcy materiałów', 'matsup', true)}${f('Opis PL', 'descPL', true, true)}${f('Description EN', 'descEN', true, true)}${f('Listków / booklet', 'k1')}${f('Booklety / display', 'k2')}${f('Display / karton', 'k3')}${f('Kartony / paleta', 'k4')}${f('Osoba zatwierdzająca', 'apprv')}${f('Format zamknięty', 'format')}${selectLabel('Papier', 'paper', state.S.paper)}${selectLabel('Klej / guma', 'gum', state.S.gum)}${selectLabel('Wykończenie', 'finishing', state.S.finishing)}${selectLabel('Warunki przechowywania', 'storage', state.S.storage)}</div></details><details class="tds-section" open><summary>3. Grafiki i rendery</summary><div class="tds-fields"><label class="tds-field"><span>Strona 1 · projekt graficzny</span><input type="file" accept="image/*" data-image="1"></label><label class="tds-field"><span>Strona 2 · render / zdjęcie produktu</span><input type="file" accept="image/*" data-image="2"></label></div></details><details class="tds-section" open><summary>4. Specyfikacja techniczna — bloki i pola z 1.0</summary><p class="tds-help">Włącz bloki i pola, które mają znaleźć się na karcie. Pola puste nie pojawią się w PDF.</p>${BLOCKS.map(blockForm).join('')}</details><details class="tds-section" open><summary>5. Proces pakowania</summary><div class="tds-check-list">${state.dict.steps.map((x) => `<label><input type="checkbox" data-step="${esc(x.id)}" ${state.steps[x.id] ? 'checked' : ''}>${esc(x.pl)} <small>/ ${esc(x.en)}</small><input class="tds-step-desc" data-step-desc="${esc(x.id)}" data-step-lang="pl" value="${esc(x.dpl)}" aria-label="Opis PL"><input class="tds-step-desc" data-step-desc="${esc(x.id)}" data-step-lang="en" value="${esc(x.den)}" aria-label="Description EN"></label>`).join('')}</div></details><details class="tds-section" open><summary>6. Struktura opakowań i certyfikaty</summary><div class="tds-comp-list">${state.dict.comps.map((c) => `<label class="tds-comp"><span><input type="checkbox" data-comp="${c.id}" ${state.comps[c.id]?.on ? 'checked' : ''}> ${esc(c.pl)} <small>/ ${esc(c.en)}</small></span><input data-comp-key="dim" data-comp-id="${c.id}" value="${esc(state.comps[c.id]?.dim || '')}" aria-label="Wymiary"><input data-comp-key="mass" data-comp-id="${c.id}" value="${esc(state.comps[c.id]?.mass || '')}" aria-label="Masa"><input data-comp-key="qty" data-comp-id="${c.id}" value="${esc(state.comps[c.id]?.qty || '')}" aria-label="Ilość"></label>`).join('')}</div><h3>Certyfikaty i zgodność</h3><div class="tds-check-list">${state.dict.certs.map((c) => `<label><input type="checkbox" data-cert="${c.id}" ${state.certs[c.id]?.on ? 'checked' : ''}>${esc(c.pl)} / ${esc(c.en)}<input data-cert-key="no" data-cert-id="${c.id}" placeholder="Numer" value="${esc(state.certs[c.id]?.no || '')}"><input data-cert-key="scope" data-cert-id="${c.id}" placeholder="Zakres" value="${esc(state.certs[c.id]?.scope || '')}"><input data-cert-key="valid" data-cert-id="${c.id}" placeholder="Ważny do" value="${esc(state.certs[c.id]?.valid || '')}"></label>`).join('')}</div></details><details class="tds-section"><summary>Słownik, import i eksport (bez osobnych zakładek)</summary><p class="tds-help">Edytuj pozycje słownika na tej samej stronie. Import i eksport obejmują cały dokument oraz słowniki.</p>${dictEditor}<div class="tds-actions"><button class="button secondary" data-export>Eksport JSON</button><label class="button secondary tds-file">Import JSON<input type="file" accept="application/json" data-import></label><button class="button secondary" data-reset>Przywróć dane przykładowe</button></div></details></section><section class="panel tds-preview is-hidden"><div class="tds-preview-bar"><div><div class="eyebrow">PODGLĄD WYDRUKU</div><h2>Układ TDS 1.0</h2></div><span class="tds-print-note">A4 · 3 strony · PL / EN / PL+EN</span></div><div class="tds-preview-pages"></div></section></div>`;
    bindModuleLogout(root);
    preview();
    bind();
    store.bind();
  };
  function selectLabel(label, key, val) {
    return `<label class="tds-field"><span>${esc(label)}</span>${select(key, val)}</label>`;
  }
  function bind() {
    const disable = (selector) =>
      root.querySelectorAll(selector).forEach((el) => {
        el.disabled = true;
        el.setAttribute('aria-disabled', 'true');
      });
    if (!can('document.edit'))
      disable(
        '[data-s],[data-lang],[data-tpl],[data-block],[data-inc],[data-step],[data-comp],[data-cert],[data-image],[data-save],[data-reset],[data-import],[data-archive-open]',
      );
    if (!can('dictionary.manage'))
      disable('[data-dict-add],[data-dict-field],[data-dict-remove],[data-import]');
    root.querySelector('[data-archive-save]')?.addEventListener('click', () => {
      const { dict, ...data } = state,
        number = String(state.S.docno || '').trim();
      if (!number) {
        alert('Podaj numer dokumentu.');
        return;
      }
      const version = String(state.S.ver || ''),
        entry = {
          number,
          version,
          product: state.S.product,
          data: structuredClone(data),
          saved_at: new Date().toISOString(),
        };
      const i = shared.docs.findIndex((d) => d.number === number && d.version === version);
      if (i >= 0) {
        if (!confirm('Zastąpić tę wersję karty w archiwum?')) return;
        shared.docs[i] = entry;
      } else shared.docs.unshift(entry);
      save();
      render();
    });
    root.querySelector('[data-archive-open]')?.addEventListener('click', () => {
      const v = root.querySelector('[data-archive-select]').value;
      if (v === '') return;
      state = readState({ ...shared.docs[Number(v)].data, dict: state.dict });
      save();
      render();
    });
    root.querySelector('[data-archive-delete]')?.addEventListener('click', () => {
      const v = root.querySelector('[data-archive-select]').value;
      if (v === '' || !confirm('Usunąć wybraną kartę z archiwum?')) return;
      shared.docs.splice(Number(v), 1);
      save();
      render();
    });
    root.querySelector('[data-legacy]')?.addEventListener('click', () => {
      if (!confirm('Wczytać lokalną kartę i słownik do bieżącego szkicu?')) return;
      try {
        const old = JSON.parse(localStorage.getItem(STORE) || '{}');
        state = readState(old);
        legacyAvailable = false;
        save();
        render();
      } catch (error) {
        alert(error.message);
      }
    });
    root.querySelectorAll('[data-s]').forEach((el) => {
      el.addEventListener('input', () => {
        state.S[el.dataset.s] = el.value;
        save();
        preview();
      });
      el.addEventListener('change', () => {
        state.S[el.dataset.s] = el.value;
        save();
        preview();
      });
    });
    root.querySelector('[data-lang]').addEventListener('change', (e) => {
      state.S.lang = e.target.value;
      save();
      render();
    });
    root
      .querySelector('[data-tpl]')
      .addEventListener('change', (e) => applyTemplate(e.target.value));
    root.querySelectorAll('[data-block]').forEach((el) =>
      el.addEventListener('change', () => {
        state.blocks[el.dataset.block] = el.checked;
        save();
        render();
      }),
    );
    root.querySelectorAll('[data-inc]').forEach((el) =>
      el.addEventListener('change', () => {
        state.inc[el.dataset.inc] = el.checked;
        save();
        preview();
      }),
    );
    root.querySelectorAll('[data-step]').forEach((el) =>
      el.addEventListener('change', () => {
        state.steps[el.dataset.step] = el.checked;
        save();
        preview();
      }),
    );
    root.querySelectorAll('[data-step-desc]').forEach((el) =>
      el.addEventListener('input', () => {
        const x = state.dict.steps.find((s) => s.id === el.dataset.stepDesc);
        if (x) x[el.dataset.stepLang === 'en' ? 'den' : 'dpl'] = el.value;
        save();
        preview();
      }),
    );
    root.querySelectorAll('[data-comp]').forEach((el) =>
      el.addEventListener('change', () => {
        state.comps[el.dataset.comp].on = el.checked;
        save();
        preview();
      }),
    );
    root.querySelectorAll('[data-comp-key]').forEach((el) =>
      el.addEventListener('input', () => {
        state.comps[el.dataset.compId][el.dataset.compKey] = el.value;
        save();
        preview();
      }),
    );
    root.querySelectorAll('[data-cert]').forEach((el) =>
      el.addEventListener('change', () => {
        state.certs[el.dataset.cert] ??= {};
        state.certs[el.dataset.cert].on = el.checked;
        save();
      }),
    );
    root.querySelectorAll('[data-cert-key]').forEach((el) =>
      el.addEventListener('input', () => {
        state.certs[el.dataset.certId] ??= {};
        state.certs[el.dataset.certId][el.dataset.certKey] = el.value;
        save();
      }),
    );
    root.querySelector('[data-dict-cat]').addEventListener('change', (e) => {
      dictCat = e.target.value;
      render();
    });
    root.querySelectorAll('[data-dict-field]').forEach((el) =>
      el.addEventListener('change', () => {
        const item = state.dict[dictCat][Number(el.dataset.dictIndex)];
        item[el.dataset.dictField] = el.value;
        save();
        preview();
      }),
    );
    root.querySelectorAll('[data-dict-remove]').forEach((el) =>
      el.addEventListener('click', () => {
        state.dict[dictCat].splice(Number(el.dataset.dictRemove), 1);
        save();
        render();
      }),
    );
    root.querySelector('[data-dict-add]').addEventListener('click', () => {
      const x = { id: `custom-${Date.now()}`, pl: 'Nowa pozycja', en: 'New item' };
      if (dictCat === 'steps') Object.assign(x, { dpl: '', den: '' });
      if (dictCat === 'comps')
        Object.assign(x, { level: 'product', mat: '', dim: '', mass: '', qty: '1', on: false });
      state.dict[dictCat].push(x);
      if (dictCat === 'comps') state.comps[x.id] = { on: false, dim: '', mass: '', qty: '1' };
      save();
      render();
    });
    root.querySelectorAll('[data-image]').forEach((el) =>
      el.addEventListener('change', () => {
        const file = el.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          state.IMG[el.dataset.image] = reader.result;
          save();
          preview();
        };
        reader.readAsDataURL(file);
      }),
    );
    root
      .querySelectorAll('[data-view-tab]')
      .forEach((el) => el.addEventListener('click', () => setView(el.dataset.viewTab)));
    root.querySelector('[data-save]').addEventListener('click', saveNow);
    root.querySelector('[data-print]').addEventListener('click', () => {
      saveNow();
      preview();
      setView('preview');
      setTimeout(() => window.print(), 80);
    });
    root
      .querySelector('[data-pdf]')
      .addEventListener('click', () => makePdf().catch((e) => alert(`PDF: ${e.message}`)));
    root
      .querySelector('[data-export]')
      .addEventListener('click', () =>
        download(JSON.stringify(state, null, 2), 'tds_dokument.json', 'application/json'),
      );
    root.querySelector('[data-import]').addEventListener('change', async (e) => {
      try {
        const x = JSON.parse(await e.target.files[0].text()),
          base = defaults();
        if (x.S || x.D) {
          state = {
            ...base,
            S: { ...base.S, ...(x.S || {}) },
            IMG: { ...base.IMG, ...(x.IMG || {}) },
            dict: { ...base.dict, ...(x.D || x.dict || {}) },
            blocks: { ...base.blocks, ...(x.BLK || x.blocks || {}) },
            inc: { ...base.inc, ...(x.INC || x.inc || {}) },
            steps: { ...base.steps, ...(x.ST || x.steps || {}) },
            comps: { ...base.comps, ...(x.C || x.comps || {}) },
            certs: { ...base.certs, ...(x.CERT || x.certs || {}) },
          };
        } else if (x.steps && x.comps && x.levels) {
          state = { ...base, dict: { ...base.dict, ...x } };
        } else if (x.S && x.dict) {
          state = { ...base, ...x };
        } else throw new Error('Plik nie zawiera danych karty ani słownika TDS.');
        const importedCompDict =
          x.D?.comps || x.dict?.comps || (!x.S && Array.isArray(x.comps) ? x.comps : null);
        if (importedCompDict && !(x.S && x.comps) && !x.C)
          for (const c of importedCompDict)
            state.comps[c.id] = {
              on: Boolean(c.on),
              dim: c.dim || '',
              mass: c.mass || '',
              qty: c.qty || '1',
            };
        for (const c of state.dict.comps || []) {
          state.comps[c.id] = {
            on: state.comps[c.id]?.on ?? Boolean(c.on),
            dim: state.comps[c.id]?.dim ?? c.dim ?? '',
            mass: state.comps[c.id]?.mass ?? c.mass ?? '',
            qty: state.comps[c.id]?.qty ?? c.qty ?? '1',
          };
        }
        save();
        render();
      } catch (err) {
        alert(`Nie udało się wczytać JSON: ${err.message}`);
      }
    });
    root.querySelector('[data-reset]').addEventListener('click', () => {
      if (confirm('Przywrócić przykładowy dokument?')) {
        const dict = state.dict;
        state = defaults();
        state.dict = dict;
        save();
        render();
      }
    });
  }
  function download(data, name, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function makePdf() {
    if (!window.pdfMake) throw new Error('Generator PDF nie załadował się. Odśwież stronę.');
    const s = state.S,
      lang = s.lang;
    const B = (pl, en) => (lang === 'pl' ? pl : lang === 'en' ? en : `${pl} / ${en}`);
    const optName = (key, id) => {
      const e = (state.dict[key] || []).find((x) => String(x.id) === String(id));
      return e ? B(e.pl, e.en) : String(id || '');
    };
    const px = (n) => +(n * 0.75).toFixed(2),
      grid = {
        hLineColor: () => LINE,
        vLineColor: () => LINE,
        hLineWidth: () => 0.5,
        vLineWidth: () => 0.5,
        paddingLeft: () => 4.5,
        paddingRight: () => 4.5,
        paddingTop: () => 3,
        paddingBottom: () => 3,
      };
    const H = (t) => ({
      margin: [0, px(12), 0, px(6)],
      table: {
        widths: ['*'],
        body: [[{ text: String(t).toUpperCase(), bold: true, fontSize: px(11), color: NAVY }]],
      },
      layout: {
        hLineWidth: () => 0,
        vLineWidth: (i) => (i === 0 ? 2.25 : 0),
        vLineColor: () => BLUE,
        fillColor: () => BAND,
        paddingLeft: () => 6,
        paddingRight: () => 6,
        paddingTop: () => 3,
        paddingBottom: () => 3,
      },
    });
    const para = (pl, en) =>
      lang === 'pl'
        ? [{ text: pl, fontSize: px(9), lineHeight: 1.5, color: TXT, margin: [0, 0, 0, 3] }]
        : lang === 'en'
          ? [{ text: en, fontSize: px(9), lineHeight: 1.5, color: TXT, margin: [0, 0, 0, 3] }]
          : [
              { text: pl, fontSize: px(9), lineHeight: 1.5, color: TXT, margin: [0, 0, 0, 3] },
              {
                text: en,
                fontSize: px(9),
                lineHeight: 1.5,
                color: TXT,
                italics: true,
                margin: [0, 0, 0, 3],
              },
            ];
    const image = async (n) => {
      const src = state.IMG[n];
      if (!src) return null;
      return new Promise((resolve) => {
        const im = new Image();
        im.onload = () => {
          const c = document.createElement('canvas'),
            k = Math.min(1, 1800 / Math.max(im.width, im.height));
          c.width = Math.max(1, Math.round(im.width * k));
          c.height = Math.max(1, Math.round(im.height * k));
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          resolve({ data: c.toDataURL('image/png'), w: c.width, h: c.height });
        };
        im.onerror = () => resolve(null);
        im.src = src;
      });
    };
    const i1 = await image(1),
      i2 = await image(2),
      imageBox = (im, h, label) => ({
        table: {
          widths: ['*'],
          heights: [h],
          body: [
            [
              im
                ? { image: im.data, fit: [505, h - 6], alignment: 'center' }
                : {
                    text: label,
                    alignment: 'center',
                    color: TXT,
                    fontSize: px(10),
                    margin: [0, h / 2 - 6, 0, 0],
                  },
            ],
          ],
        },
        layout: {
          hLineColor: () => LINE,
          vLineColor: () => LINE,
          hLineWidth: () => 0.75,
          vLineWidth: () => 0.75,
          fillColor: () => BG,
          paddingLeft: () => 0,
          paddingRight: () => 0,
          paddingTop: () => 0,
          paddingBottom: () => 0,
        },
      });
    const metadata = [
        ['prod', s.product],
        ['sku', `${s.sku} / ${s.ean}`],
        ['client', s.client],
        ['docno', s.docno],
        ['ver', s.ver],
        ['date', s.date],
        ['fname', s.fname],
        ['fver', s.fver],
      ],
      mrows = [];
    for (let i = 0; i < metadata.length; i += 2)
      mrows.push(
        metadata.slice(i, i + 2).map(([k, v]) => ({
          columns: [
            { text: B(...(LABELS[k] || [k, k])), width: 72, color: TXT, fontSize: px(9) },
            { text: String(v || ''), color: NAVY, fontSize: px(9) },
          ],
        })),
      );
    const kpis = ['k1', 'k2', 'k3', 'k4'].map((k, i) => ({
      table: {
        widths: ['*'],
        body: [
          [
            {
              stack: [
                {
                  text: B(...LABELS[k]).toUpperCase(),
                  fontSize: px(7),
                  bold: true,
                  color: TXT,
                  margin: [0, 0, 0, 3],
                },
                { text: String(s[k] || ''), fontSize: px(16), bold: true, color: NAVY },
              ],
            },
          ],
        ],
      },
      layout: {
        hLineWidth: (r) => (r === 0 ? 2.25 : 0),
        hLineColor: () => BLUE,
        vLineWidth: () => 0,
        fillColor: () => BG,
        paddingLeft: () => 6,
        paddingRight: () => 6,
        paddingTop: () => 5,
        paddingBottom: () => 5,
      },
    }));
    const metaTitle = B(...LABELS.title),
      spec = BLOCKS.filter((b) => state.blocks[b.id])
        .map((b) => ({
          title: B(b.pl, b.en),
          rows: b.rows
            .filter((r) => state.inc[r[0]] !== false && String(s[r[0]] || '').trim())
            .map((r) => [B(r[1], r[2]), r[3] ? optName(r[3], s[r[0]]) : String(s[r[0]])]),
        }))
        .filter((b) => b.rows.length);
    const specTables = spec.map((b) => ({
      margin: [0, 0, 0, 6],
      table: {
        headerRows: 1,
        dontBreakRows: true,
        widths: [px(110), '*'],
        body: [
          [
            {
              text: b.title.toUpperCase(),
              colSpan: 2,
              color: '#fff',
              fillColor: NAVY,
              bold: true,
              fontSize: px(7.5),
            },
            {},
          ],
          ...b.rows.map((r) => [
            { text: r[0], color: NAVY, fontSize: px(8.5) },
            { text: r[1], fontSize: px(8.5) },
          ]),
        ],
      },
      layout: {
        hLineColor: () => LINE,
        vLineColor: () => LINE,
        hLineWidth: () => 0.5,
        vLineWidth: () => 0,
        fillColor: (i) => (i > 0 && i % 2 === 1 ? BG : null),
        paddingLeft: () => 4.5,
        paddingRight: () => 4.5,
        paddingTop: () => 3,
        paddingBottom: () => 3,
      },
    }));
    const steps = state.dict.steps.filter((x) => state.steps[x.id]),
      stepNodes = [];
    for (let i = 0; i < steps.length; i += 3) {
      const row = steps.slice(i, i + 3).map((x, j) => ({
        table: {
          widths: ['*'],
          body: [
            [
              {
                stack: [
                  {
                    text: [
                      { text: `${i + j + 1}. `, color: BLUE, bold: true },
                      { text: B(x.pl, x.en), bold: true, color: NAVY },
                    ],
                    fontSize: px(9),
                  },
                  ...para(x.dpl, x.den),
                ],
              },
            ],
          ],
        },
        layout: {
          hLineColor: () => BLUE,
          vLineColor: () => BLUE,
          hLineWidth: () => 1.1,
          vLineWidth: () => 1.1,
          paddingLeft: () => 6,
          paddingRight: () => 6,
          paddingTop: () => 5,
          paddingBottom: () => 5,
        },
      }));
      while (row.length < 3) row.push({ text: '' });
      stepNodes.push({ columns: row, columnGap: 8, margin: [0, 0, 0, 8], unbreakable: true });
    }
    const comps = state.dict.comps.filter((c) => state.comps[c.id]?.on),
      levels = state.dict.levels.filter((l) => comps.some((c) => c.level === l.id));
    const componentRows = comps.map((c) =>
      [
        optName('levels', c.level),
        B(c.pl, c.en),
        c.mat || '',
        state.comps[c.id].dim || '',
        state.comps[c.id].mass || '',
        state.comps[c.id].qty || '',
      ].map((v) => ({ text: String(v), fontSize: px(8.5), color: NAVY })),
    );
    const tableBody = [
      [
        ...['level', 'comp', 'mat', 'dim', 'mass', 'qty'].map((k) => ({
          text: B(...LABELS[k]).toUpperCase(),
          color: '#fff',
          fillColor: NAVY,
          fontSize: px(7.5),
        })),
      ],
      ...componentRows,
    ];
    const mkTitle = (t, sz = 17) => ({
        text: String(t).toUpperCase(),
        fontSize: px(sz),
        bold: true,
        color: NAVY,
        margin: [0, 0, 0, px(6)],
      }),
      sub = (t) => ({
        text: String(t || ''),
        fontSize: px(10),
        color: TXT,
        margin: [0, 0, 0, px(12)],
      });
    const p1 = [
      {
        text: metaTitle.toUpperCase(),
        fontSize: px(21),
        bold: true,
        color: NAVY,
        margin: [0, px(8), 0, px(6)],
      },
      sub(`${s.product} — ${B(s.ptype, s.ptypeEn)}`),
      { table: { widths: ['*', '*'], body: mrows }, layout: grid, margin: [0, 0, 0, px(12)] },
      H(B(...LABELS.art)),
      imageBox(i1, 190, 'PNG'),
      { columns: kpis, columnGap: px(11), margin: [0, px(14), 0, 0] },
      H(B(...LABELS.desc)),
      ...para(s.descPL, s.descEN),
      H(B(...LABELS.sup)),
      { text: s.sup, bold: true, color: NAVY, fontSize: px(9), lineHeight: 1.5 },
      {
        text: `${s.supadr}\n${s.supid}`,
        fontSize: px(9),
        lineHeight: 1.5,
        color: TXT,
        margin: [0, 0, 0, 3],
      },
      {
        text: [{ text: `${B(...LABELS.mats)}: `, bold: true, color: NAVY }, { text: s.matsup }],
        fontSize: px(9),
        lineHeight: 1.5,
      },
    ];
    const activeCerts = state.dict.certs.filter((c) => state.certs[c.id]?.on);
    if (activeCerts.length) {
      p1.push(H(B(...LABELS.cert)));
      for (let i = 0; i < activeCerts.length; i += 3) {
        const row = activeCerts.slice(i, i + 3).map((c) => ({
          table: {
            widths: ['*'],
            body: [
              [
                {
                  stack: [
                    { text: B(c.pl, c.en), bold: true, color: NAVY, fontSize: px(9) },
                    {
                      text: [state.certs[c.id].scope, state.certs[c.id].no, state.certs[c.id].valid]
                        .filter(Boolean)
                        .join(' · '),
                      color: TXT,
                      fontSize: px(8),
                      margin: [0, 2, 0, 0],
                    },
                  ],
                },
              ],
            ],
          },
          layout: grid,
        }));
        while (row.length < 3) row.push({ text: '' });
        p1.push({ columns: row, columnGap: 8, margin: [0, 0, 0, 6], unbreakable: true });
      }
    }
    const p2 = [
      { ...mkTitle(B(...LABELS.spec)), pageBreak: 'before' },
      sub(`${s.product} · ${s.sku} · v${s.ver}`),
      H(B(...LABELS.render)),
      imageBox(i2, 155, 'Render'),
      H(B(...LABELS.spec)),
      {
        columns: [
          { stack: specTables.filter((_, i) => i % 2 === 0), width: '*' },
          { stack: specTables.filter((_, i) => i % 2 === 1), width: '*' },
        ],
        columnGap: 8,
      },
      H(B(...LABELS.proc)),
      ...stepNodes,
    ];
    const flow = [];
    levels.forEach((l, i) => {
      flow.push({
        table: {
          widths: ['*'],
          body: [
            [
              {
                text: B(l.pl, l.en),
                alignment: 'center',
                bold: true,
                color: NAVY,
                fontSize: px(8.5),
              },
            ],
          ],
        },
        layout: {
          hLineColor: () => BLUE,
          vLineColor: () => BLUE,
          hLineWidth: () => 1.1,
          vLineWidth: () => 1.1,
          paddingTop: () => 7,
          paddingBottom: () => 7,
          paddingLeft: () => 3,
          paddingRight: () => 3,
        },
        width: '*',
      });
      if (i < levels.length - 1)
        flow.push({
          text: '›',
          color: BLUE,
          bold: true,
          width: 12,
          alignment: 'center',
          margin: [0, 6, 0, 0],
        });
    });
    const st = state.dict.storage.find((x) => x.id === s.storage) || {},
      p3 = [
        { ...mkTitle(B(...LABELS.pstruct)), pageBreak: 'before' },
        sub(B(...LABELS.flowsub)),
        { columns: flow, columnGap: 4, margin: [0, 0, 0, 10] },
        H(B(...LABELS.comps)),
        {
          table: {
            headerRows: 1,
            dontBreakRows: true,
            widths: [62, '*', 90, 66, 48, 30],
            body: tableBody,
          },
          layout: grid,
        },
        H(B(...LABELS.stor)),
        ...para(st.pl, st.en),
        {
          columns: [
            B(...LABELS.issued) + `: ${s.sup}`,
            B(...LABELS.appr) + `: ${s.apprv}`,
            B(...LABELS.date) + `: ${s.date}`,
          ].map((t) => ({
            stack: [
              {
                canvas: [
                  { type: 'line', x1: 0, y1: 0, x2: 155, y2: 0, lineWidth: 0.75, lineColor: NAVY },
                ],
              },
              { text: t, fontSize: px(8.5), color: TXT, margin: [0, 3, 0, 0] },
            ],
          })),
          columnGap: px(23),
          margin: [0, px(30), 0, 0],
        },
      ];
    const safe =
      (s.docno || 'TDS').replace(/[^A-Za-z0-9._-]+/g, '_') +
      '_v' +
      (s.ver || '1') +
      '_' +
      s.lang.toUpperCase() +
      '.pdf';
    window.pdfMake
      .createPdf({
        pageSize: 'A4',
        pageMargins: [40, 52, 40, 52],
        defaultStyle: { font: 'Roboto', fontSize: px(9), color: TXT },
        info: { title: s.docno || 'TDS', author: 'Emburn', subject: metaTitle },
        header: () => ({
          margin: [40, 26, 40, 0],
          columns: [
            { text: 'EMBURN', bold: true, characterSpacing: 1.5, fontSize: px(8.5), color: NAVY },
            { text: metaTitle, alignment: 'right', fontSize: px(8.5), color: NAVY },
          ],
        }),
        footer: (cur, tot) => ({
          margin: [40, 0, 40, 0],
          stack: [
            {
              canvas: [
                { type: 'line', x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 0.5, lineColor: LINE },
              ],
            },
            {
              columns: [
                { text: 'Production Management System - Emburn', fontSize: px(8), color: TXT },
                {
                  text: `${B(...LABELS.conf)} • ${B(...LABELS.page)} ${cur} / ${tot}`,
                  alignment: 'right',
                  fontSize: px(8),
                  color: TXT,
                },
              ],
              margin: [0, 4, 0, 0],
            },
          ],
        }),
        content: [...p1, ...p2, ...p3],
      })
      .download(safe);
  }
  render();
}
