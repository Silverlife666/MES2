import {
  reportGroups,
  reportLayouts,
  detailedSummaries,
  isoWeek,
  orderProgress,
  reportMetrics,
} from './bobina-report-layouts.js?v=mes2-42';
import { shiftGroups } from './bobina-shifts.js?v=mes2-42';
import { onlineRemnants, onlineBobbinId } from './bobina-stock.js?v=mes2-42';
const xml = (v) =>
  String(v ?? '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
    .replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c],
    );
const save = (blob, name) => {
  const url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};
export async function exportReport(format, state, filters) {
  const { orderId, from, to } = filters;
  if (from && to && from > to) throw new Error('Data początkowa jest późniejsza od końcowej.');
  const within = (x) =>
      (!orderId || x.orderId === orderId) && (!from || x.date >= from) && (!to || x.date <= to),
    name = (x) => state.orders.find((o) => o.id === x.orderId)?.name || '',
    entries = state.entries.filter(within),
    corr = (state.corrections || []).filter(within);
  const groups = reportGroups(state, entries, filters.group),
    layout = reportLayouts[filters.group] || reportLayouts.orderId,
    groupHeaders = ['Grupa', 'Wykonano z wpisów', 'Odpad'],
    groupRows = groups.map((g) => [g.label, g.produced, g.waste]);
  const open = onlineRemnants(state.entries),
    started = new Map(),
    warehouseRows = [];
  for (const [index, e] of state.entries.entries()) {
    const k = onlineBobbinId(e);
    if (k) {
      const old = started.get(k);
      if (
        !old ||
        String(e.createdAt ?? e.created) > String(old.createdAt ?? old.created) ||
        (String(e.createdAt ?? e.created) === String(old.createdAt ?? old.created) &&
          index > old.index)
      )
        started.set(k, { ...e, index });
    }
  }
  for (const e of started.values()) {
    const key = JSON.stringify([e.paper || 'Nie określono', e.capacity]),
      row = warehouseRows.find((x) => x.key === key) || {
        key,
        paper: e.paper || 'Nie określono',
        capacity: e.capacity,
        started: 0,
        openMetres: 0,
      };
    row.started++;
    if (e.done !== 'TAK' && e.remaining > 0) row.openMetres += e.remaining;
    if (!warehouseRows.includes(row)) warehouseRows.push(row);
  }
  const headers = [
    'Data',
    'Zlecenie',
    'Pracownik',
    'Maszyna',
    'Papier',
    'Zmiana',
    'Bobina',
    'Pojemność [m]',
    'Długość rolki [m]',
    'Wykonano',
    'Odpad szt.',
    'Odpad [m]',
    'Zakończona',
    'Pozostało [m]',
    'Przestój min',
    'Przyczyna odpadu',
    'Przyczyna przestoju',
    'Uwagi',
    'Tydzień',
    'Miesiąc',
    'Kwartał',
  ];
  const erows = entries.map((e) => [
    e.date,
    name(e),
    e.employee,
    e.machine,
    e.paper,
    e.shift,
    e.bobbin,
    e.capacity,
    e.length,
    e.produced,
    e.waste,
    e.wasteM,
    e.done,
    e.remaining,
    e.downMinutes || 0,
    e.reason,
    e.downReason,
    e.notes,
    isoWeek(e.date),
    e.date?.slice(0, 7),
    e.date ? `${e.date.slice(0, 4)}-Q${Math.floor((Number(e.date.slice(5, 7)) - 1) / 3) + 1}` : '',
  ]);
  const detail = detailedSummaries(state, entries),
    metrics = reportMetrics(state, entries);
  const progressHeaders = [
      'Zlecenie',
      'Cel',
      'Wpisy okres',
      'Korekty okres',
      'Razem okres',
      'Wykonano łącznie',
      'Realizacja %',
      'Pozostało',
      'Status',
      'Odpad okres [szt.]',
      'Odpad okres [%]',
      'Prognoza bobin',
    ],
    progress = orderProgress(state, entries, corr, orderId);
  const cheaders = ['Data', 'Zlecenie', 'Stan przed', 'Stan po', 'Różnica', 'Powód', 'Uwagi'];
  const crows = corr.map((c) => [c.date, name(c), c.before, c.counted, c.delta, c.reason, c.note]);
  const sheaders = [
    'Data',
    'Zmiana',
    'Maszyna',
    'Wykonano',
    'Czas h',
    'Przestój min',
    'szt./h',
    '% odniesienia',
    'Status',
  ];
  const srows = (
    orderId
      ? []
      : shiftGroups(state).filter((x) => (!from || x.date >= from) && (!to || x.date <= to))
  ).map((g) => [
    g.date,
    g.shift,
    g.machine,
    g.produced,
    g.hours,
    g.down,
    g.effective ? Number(g.rate.toFixed(2)) : '',
    g.ratio === null ? '' : Number((g.ratio * 100).toFixed(1)),
    g.flag
      ? 'Do sprawdzenia'
      : g.record?.confirmed
        ? 'Potwierdzona'
        : g.defaultHours
          ? 'Domyślny czas'
          : 'Czas ustawiony',
  ]);
  if (format === 'xml') {
    const make = (tag, head, rows) =>
      rows
        .map(
          (row) =>
            `  <${tag}>${row.map((v, i) => `<pole nazwa="${xml(head[i])}">${xml(v)}</pole>`).join('')}</${tag}>`,
        )
        .join('\n');
    save(
      new Blob(
        [
          `<?xml version="1.0" encoding="UTF-8"?>\n<raport-bobina tryb="test" od="${xml(from)}" do="${xml(to)}">\n${make('wskaznik', ['Nazwa', 'Wartość'], metrics)}\n${make('zlecenie', progressHeaders, progress)}\n${make('grupa', groupHeaders, groupRows)}\n${make('wpis', headers, erows)}\n${make('korekta', cheaders, crows)}\n${make('zmiana', sheaders, srows)}\n${make(
            'magazyn',
            ['Papier', 'Pojemność [m]', 'Bobiny rozpoczęte', 'Otwarte resztki [m]'],
            warehouseRows.map((x) => [
              x.paper,
              x.capacity,
              x.started,
              Number(x.openMetres.toFixed(2)),
            ]),
          )}\n${detail.map((g) => ` <podsumowanie nazwa="${xml(g.title)}">\n${make('wiersz', g.headers, g.rows)}\n </podsumowanie>`).join('\n')}\n</raport-bobina>`,
        ],
        { type: 'application/xml;charset=utf-8' },
      ),
      'bobina-raport-test.xml',
    );
    return;
  }
  if (format === 'xlsx') {
    if (!globalThis.XLSX) throw new Error('Nie udało się załadować biblioteki XLSX.');
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([['Wskaźnik', 'Wartość'], ...metrics]),
      'Podsumowanie',
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([['Układ', layout], groupHeaders, ...groupRows]),
      'Zestawienie',
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([progressHeaders, ...progress]),
      'Realizacja zleceń',
    );
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([headers, ...erows]), 'Wpisy');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([cheaders, ...crows]), 'Korekty');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([sheaders, ...srows]), 'Zmiany');
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([
        ['Papier', 'Pojemność [m]', 'Bobiny rozpoczęte', 'Otwarte resztki [m]'],
        ...warehouseRows.map((x) => [
          x.paper,
          x.capacity,
          x.started,
          Number(x.openMetres.toFixed(2)),
        ]),
      ]),
      'Magazyn i bobiny',
    );
    for (const g of detail)
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([g.headers, ...g.rows]), g.title);
    XLSX.writeFile(wb, 'bobina-raport-test.xlsx');
    return;
  }
  if (format === 'pdf') {
    if (!globalThis.jspdf?.jsPDF) throw new Error('Nie udało się załadować biblioteki PDF.');
    const response = await fetch('./vendor/bobina-font.ttf');
    if (!response.ok) throw new Error('Nie udało się załadować czcionki raportu.');
    const bytes = new Uint8Array(await response.arrayBuffer());
    let binary = '';
    for (const b of bytes) binary += String.fromCharCode(b);
    const doc = new jspdf.jsPDF({ unit: 'mm', format: 'a4' });
    doc.addFileToVFS('bobina.ttf', btoa(binary));
    doc.addFont('bobina.ttf', 'Bobina', 'normal');
    const W = 210,
      H = 297,
      M = 14,
      CW = W - M * 2,
      navy = [21, 56, 97],
      ink = [27, 45, 66],
      muted = [100, 120, 143],
      pale = [237, 243, 250],
      line = [206, 219, 233],
      green = [26, 133, 91];
    let y = 0,
      page = 1;
    const setFont = (size, bold = false) => {
      doc.setFont('Bobina', 'normal');
      doc.setFontSize(size);
      doc.setTextColor(...ink);
    };
    const fmt = (n) => Number(n || 0).toLocaleString('pl-PL', { maximumFractionDigits: 2 });
    const date = (d) => {
      if (!d) return '—';
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d));
      return m ? `${m[3]}.${m[2]}.${m[1]}` : String(d);
    };
    const titleForGroup = reportLayouts[filters.group] || reportLayouts.orderId;
    const periodLabel = `${from ? date(from) : 'od początku'} – ${to ? date(to) : 'do końca'}`;
    const firstPageHeader = () => {
      doc.setFillColor(...navy);
      doc.rect(0, 0, W, 29, 'F');
      doc.setFont('Bobina', 'normal');
      doc.setTextColor(226, 237, 249);
      doc.setFontSize(8);
      doc.text(
        `${state.config?.company || 'EMBURN'} MES 2.0  ·  ROZLICZENIE PRODUKCJI BOBIN`,
        M,
        8,
      );
      doc.setFontSize(19);
      doc.setTextColor(255, 255, 255);
      doc.text('Raport wg zleceń', M, 18);
      doc.setFontSize(8);
      doc.setTextColor(211, 225, 241);
      doc.text(`${periodLabel}  ·  ${titleForGroup}`, M, 25);
      y = 36;
    };
    const continuationHeader = () => {
      doc.setFont('Bobina', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...muted);
      doc.text(`Raport wg zleceń  ·  ${periodLabel}`, M, 11);
      doc.setDrawColor(...line);
      doc.line(M, 14, W - M, 14);
      y = 20;
    };
    const addPage = () => {
      doc.addPage();
      page++;
      continuationHeader();
    };
    const ensure = (height) => {
      if (y + height > H - 16) {
        addPage();
        return true;
      }
      return false;
    };
    const section = (label) => {
      ensure(11);
      doc.setFont('Bobina', 'normal');
      doc.setFontSize(11);
      doc.setTextColor(...navy);
      doc.text(String(label), M, y + 4);
      doc.setDrawColor(...line);
      doc.line(M, y + 6, W - M, y + 6);
      y += 10;
    };
    const drawCards = (items, columns = 4) => {
      const gap = 3,
        w = (CW - gap * (columns - 1)) / columns,
        h = 15;
      for (let i = 0; i < items.length; i += columns) {
        ensure(h + 2);
        items.slice(i, i + columns).forEach((item, j) => {
          const x = M + j * (w + gap);
          doc.setFillColor(...pale);
          doc.roundedRect(x, y, w, h, 1.3, 1.3, 'F');
          doc.setFont('Bobina', 'normal');
          doc.setFontSize(6.6);
          doc.setTextColor(...muted);
          doc.text(String(item[0]), x + 2.2, y + 4.5);
          doc.setFontSize(10);
          doc.setTextColor(...navy);
          doc.text(String(item[1]), x + 2.2, y + 11.5);
        });
        y += h + 2;
      }
    };
    const drawTable = (
      label,
      heads,
      rows,
      widths,
      { fontSize = 7.1, empty = 'Brak danych w wybranym okresie.' } = {},
    ) => {
      section(label);
      if (!rows.length) {
        doc.setFont('Bobina', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(...muted);
        doc.text(empty, M, y + 2);
        y += 7;
        return;
      }
      const renderHead = () => {
        const h = 8;
        ensure(h);
        doc.setFillColor(...navy);
        doc.rect(M, y, CW, h, 'F');
        let x = M;
        doc.setFont('Bobina', 'normal');
        doc.setFontSize(6.7);
        doc.setTextColor(255, 255, 255);
        heads.forEach((head, i) => {
          const txt = doc.splitTextToSize(String(head), widths[i] - 2);
          doc.text(txt, x + 1, y + 3.1);
          x += widths[i];
        });
        y += h;
      };
      renderHead();
      rows.forEach((row, index) => {
        const cells = row.map((value, i) =>
          doc.splitTextToSize(String(value ?? '—'), Math.max(4, widths[i] - 2.2)),
        );
        const count = Math.max(1, ...cells.map((c) => c.length));
        const rh = Math.min(38, Math.max(6, count * 3.1 + 2.6));
        if (y + rh > H - 16) {
          addPage();
          renderHead();
        }
        if (index % 2 === 0) {
          doc.setFillColor(246, 249, 252);
          doc.rect(M, y, CW, rh, 'F');
        }
        doc.setDrawColor(...line);
        doc.line(M, y + rh, W - M, y + rh);
        let x = M;
        doc.setFont('Bobina', 'normal');
        doc.setFontSize(fontSize);
        doc.setTextColor(...ink);
        cells.forEach((parts, i) => {
          const clipped = parts.length > 11 ? [...parts.slice(0, 10), '…'] : parts;
          const numeric =
            typeof row[i] === 'number' || String(row[i] ?? '').match(/^[+\-]?\d[\d ,.]*%?$/);
          if (numeric) {
            doc.text(clipped, x + widths[i] - 1.2, y + 2.5, { align: 'right' });
          } else doc.text(clipped, x + 1.2, y + 2.5);
          x += widths[i];
        });
        y += rh;
      });
      y += 3;
    };
    const metricMap = Object.fromEntries(metrics),
      weekly = new Map();
    for (const e of entries) {
      const key = isoWeek(e.date),
        g = weekly.get(key) || {
          dates: [],
          shifts: new Set(),
          count: 0,
          produced: 0,
          waste: 0,
          done: 0,
        };
      g.dates.push(e.date);
      g.shifts.add(`${e.date}|${e.shift}`);
      g.count++;
      g.produced += Number(e.produced) || 0;
      g.waste += Number(e.waste) || 0;
      g.done += e.done === 'TAK' ? 1 : 0;
      weekly.set(key, g);
    }
    const weekStart = (key) => {
      const m = /^(\d{4})-W(\d{2})$/.exec(key);
      if (!m) return null;
      const jan4 = new Date(Date.UTC(Number(m[1]), 0, 4)),
        day = jan4.getUTCDay() || 7;
      jan4.setUTCDate(jan4.getUTCDate() - day + 1 + (Number(m[2]) - 1) * 7);
      return jan4;
    };
    const weekRows = [...weekly]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, g]) => {
        const start = weekStart(key),
          end = start ? new Date(start.getTime() + 6 * 86400000) : null;
        const short = (d) =>
          d
            ? `${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}`
            : '';
        return [
          `Tydzień ${short(start)} – ${short(end)}.${start?.getUTCFullYear() || ''}`,
          new Set(g.dates).size,
          g.shifts.size,
          g.count,
          g.produced,
          g.waste,
          g.produced + g.waste
            ? Number(((g.waste / (g.produced + g.waste)) * 100).toFixed(1)) + '%'
            : '0%',
          g.done,
        ];
      });
    const activeOrders = state.orders.filter(
      (o) => entries.some((e) => e.orderId === o.id) || corr.some((c) => c.orderId === o.id),
    );
    const overviewProgress = activeOrders
      .map((o) => orderProgress(state, entries, corr, o.id)[0])
      .filter(Boolean);
    const overviewRows = overviewProgress.map((r) => [
      r[0],
      r[1],
      r[2],
      `${fmt(r[6])}%`,
      r[9],
      `${fmt(r[10])}%`,
      r[7],
      r[11],
      r[8],
    ]);
    const paperSummary = detail.find((g) => g.title === 'Wg papieru');
    const paperRows = (paperSummary?.rows || []).map((r) => [
      r[0],
      r[3],
      r[1],
      r[8],
      r[4],
      r[5],
      `${fmt(r[6])}%`,
    ]);
    firstPageHeader();
    const generated = new Date().toLocaleString('pl-PL', {
        dateStyle: 'short',
        timeStyle: 'short',
      }),
      correctionTotal = corr.reduce((n, c) => n + (Number(c.delta) || 0), 0),
      normGroups = shiftGroups(state).filter(
        (g) =>
          entries.some(
            (e) => e.date === g.date && String(e.shift) === g.shift && e.machine === g.machine,
          ) &&
          !g.missing &&
          g.effective > 0 &&
          !g.flag,
      ),
      normHours = normGroups.reduce((n, g) => n + g.effective, 0),
      standardHours = normGroups.reduce((n, g) => n + g.standard, 0),
      normPct = normHours ? `${Math.round((standardHours / normHours) * 100)}%` : '—';
    const people = new Set(entries.map((e) => e.employee).filter(Boolean)).size;
    doc.setFillColor(...pale);
    doc.roundedRect(M, y, CW, 13, 1.4, 1.4, 'F');
    doc.setFont('Bobina', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...muted);
    doc.text('WYGENEROWANO', M + 3, y + 4);
    doc.text('OKRES', M + 51, y + 4);
    doc.text('WPISY PRODUKCYJNE', M + 101, y + 4);
    doc.text('WYKONANO W OKRESIE', M + 146, y + 4);
    doc.setFontSize(9);
    doc.setTextColor(...ink);
    doc.text(generated, M + 3, y + 9.5);
    doc.text(periodLabel, M + 51, y + 9.5);
    doc.text(String(entries.length), M + 101, y + 9.5);
    doc.text(`${fmt(metricMap['Wykonano [szt.]'])} szt.`, M + 146, y + 9.5);
    y += 18;
    section('Podsumowanie okresu');
    drawCards([
      ['Dni produkcji', metricMap['Dni produkcji'] ?? 0],
      ['Zmiany', metricMap['Zmiany'] ?? 0],
      ['Wpisy', entries.length],
      ['Wykonano [szt.]', fmt(metricMap['Wykonano [szt.]'])],
      ['Odpad [szt.]', fmt(metricMap['Odpad [szt.]'])],
      ['Odpad [%]', `${fmt(metricMap['Odpad [%]'])}%`],
      ['Wydajność [szt./h]', metricMap['Wydajność [szt./h]'] ?? '—'],
      ['Śr. / pełną zmianę', metricMap['Śr. / pełną zmianę'] ?? '—'],
      ['% normy', normPct],
      ['Bobiny zakończone', metricMap['Bobiny zakończone'] ?? 0],
      ['Osoby', people],
      ['Zlecenia w okresie', activeOrders.length],
    ]);
    drawTable(
      'Rozbicie w czasie (tygodnie)',
      [
        'Okres',
        'Dni',
        'Zmiany',
        'Wpisy',
        'Wykonano [szt.]',
        'Odpad [szt.]',
        'Odpad [%]',
        'Bobiny zakoń.',
      ],
      weekRows,
      [45, 12, 16, 15, 27, 22, 20, 25],
      { fontSize: 6.8 },
    );
    drawTable(
      'Przegląd zleceń w okresie',
      [
        'Zlecenie',
        'Docelowo',
        'W okresie [szt.]',
        'Realizacja',
        'Odpad szt.',
        'Odpad %',
        'Pozostało',
        'Prognoza bob.',
        'Status',
      ],
      overviewRows,
      [35, 18, 24, 17, 18, 16, 18, 19, 17],
      { fontSize: 6.3 },
    );
    drawTable(
      'Typy papieru w okresie',
      [
        'Typ papieru',
        'Wpisy',
        'Bobiny',
        'Zakończone',
        'Wykonano [szt.]',
        'Odpad [szt.]',
        'Odpad [%]',
      ],
      paperRows,
      [48, 18, 18, 22, 29, 25, 22],
      { fontSize: 6.8 },
    );
    for (const order of activeOrders) {
      addPage();
      const oe = entries.filter((e) => e.orderId === order.id),
        oc = corr.filter((c) => c.orderId === order.id),
        p = orderProgress(state, entries, corr, order.id)[0],
        summary = detailedSummaries(state, oe),
        findSummary = (title) => summary.find((s) => s.title === title)?.rows || [];
      doc.setFont('Bobina', 'normal');
      doc.setFontSize(14);
      doc.setTextColor(...navy);
      doc.text(`Zlecenie: ${order.name}`, M, y + 4);
      doc.setFontSize(8);
      doc.setTextColor(...muted);
      doc.text(order.closed ? 'zamknięte' : 'otwarte', W - M, y + 4, { align: 'right' });
      y += 9;
      const progressLine = `okres: ${fmt(p?.[4])} szt.  ·  łącznie: ${fmt(p?.[5])} / ${fmt(p?.[1])} szt. (${fmt(p?.[6])}%)  ·  pozostało: ${fmt(p?.[7])} szt.  ·  prognoza: ${p?.[11] ?? '—'} bob.`;
      doc.setFontSize(8);
      doc.setTextColor(...ink);
      doc.text(doc.splitTextToSize(progressLine, CW), M, y);
      y += 8;
      drawCards(
        [
          ['Dni', new Set(oe.map((e) => e.date)).size],
          ['Zmiany', new Set(oe.map((e) => `${e.date}|${e.shift}`)).size],
          ['Wpisy', oe.length],
          ['Wykonano [szt.]', fmt(oe.reduce((n, e) => n + (Number(e.produced) || 0), 0))],
          ['Odpad [szt.]', fmt(oe.reduce((n, e) => n + (Number(e.waste) || 0), 0))],
          ['Odpad [%]', `${fmt(p?.[10])}%`],
          ['Bobiny zakończone', oe.filter((e) => e.done === 'TAK').length],
          ['Korekty w okresie', fmt(oc.reduce((n, c) => n + (Number(c.delta) || 0), 0))],
        ],
        4,
      );
      drawTable(
        'Typy papieru',
        [
          'Typ papieru',
          'Wpisy',
          'Bobiny',
          'Zakończone',
          'Wykonano [szt.]',
          'Odpad [szt.]',
          'Odpad [%]',
        ],
        findSummary('Wg papieru').map((r) => [r[0], r[3], r[1], r[8], r[4], r[5], `${fmt(r[6])}%`]),
        [48, 18, 18, 22, 29, 25, 22],
        { fontSize: 6.8 },
      );
      for (const [label, key] of [
        ['Pracownik', 'Wg pracowników'],
        ['Maszyna', 'Wg maszyn'],
      ])
        drawTable(
          label,
          [label, 'Zmiany', 'Wpisy', 'Wykonano [szt.]', 'Odpad [szt.]', 'Bobiny zakończone'],
          findSummary(key).map((r) => [r[0], r[2], r[3], r[4], r[5], r[8]]),
          [42, 20, 20, 32, 28, 40],
          { fontSize: 6.8 },
        );
      const latest = new Map();
      for (const e of state.entries.filter((x) => x.orderId === order.id)) {
        const k = onlineBobbinId(e);
        if (!k) continue;
        const prev = latest.get(k);
        if (!prev || String(e.createdAt ?? e.created) > String(prev.createdAt ?? prev.created))
          latest.set(k, e);
      }
      const history = oe.map((e) => {
        const last = latest.get(onlineBobbinId(e)),
          status =
            e.done === 'TAK'
              ? 'Zakończona'
              : last?.done === 'TAK'
                ? `Kontynuowana · zakończona ${date(last.date)}`
                : last?.id === e.id
                  ? `W toku (${fmt(e.remaining)} m)`
                  : 'Kontynuowana';
        return [
          date(e.date),
          e.bobbin || '—',
          e.paper || '—',
          e.employee || '—',
          e.machine || '—',
          e.shift || '—',
          fmt(e.produced),
          fmt(e.waste),
          fmt(e.wasteM),
          status,
          e.notes || '',
        ];
      });
      drawTable(
        'Historia wpisów',
        [
          'Data',
          'Bobina',
          'Typ papieru',
          'Pracownik',
          'Maszyna',
          'Zm.',
          'Wykonano',
          'Odpad szt.',
          'Odpad m',
          'Status',
          'Uwagi',
        ],
        history,
        [18, 26, 19, 25, 15, 8, 15, 14, 12, 16, 14],
        { fontSize: 6.2 },
      );
    }
    addPage();
    const openRows = open.map((e) => [
      date(e.date),
      e.bobbin || '—',
      name(e),
      e.paper || '—',
      fmt(e.capacity),
      fmt(e.remaining),
      e.employee || '—',
    ]);
    drawTable(
      'Resztki i bobiny w toku',
      ['Data', 'Bobina', 'Zlecenie', 'Papier', 'Pojemność [m]', 'Pozostało [m]', 'Pracownik'],
      openRows,
      [20, 18, 40, 35, 22, 22, 25],
      { fontSize: 6.8 },
    );
    drawTable(
      'Magazyn i zapotrzebowanie',
      ['Papier', 'Pojemność [m]', 'Bobiny rozpoczęte', 'Otwarte resztki [m]'],
      warehouseRows.map((r) => [r.paper, fmt(r.capacity), r.started, fmt(r.openMetres)]),
      [70, 35, 37, 40],
      { fontSize: 7 },
    );
    const shiftRows = (
      orderId
        ? []
        : shiftGroups(state).filter((g) => (!from || g.date >= from) && (!to || g.date <= to))
    ).map((g) => [
      date(g.date),
      g.shift,
      g.machine,
      fmt(g.produced),
      fmt(g.hours),
      fmt(g.down),
      g.effective ? fmt(g.rate) : '—',
      g.ratio === null ? '—' : `${fmt(g.ratio * 100)}%`,
      g.flag
        ? 'Do sprawdzenia'
        : g.record?.confirmed
          ? 'Potwierdzona'
          : g.defaultHours
            ? 'Domyślny czas'
            : 'Czas ustawiony',
    ]);
    drawTable(
      'Zmiany i wydajność',
      [
        'Data',
        'Zm.',
        'Maszyna',
        'Wykonano',
        'Czas [h]',
        'Przestój [min]',
        'szt./h',
        '% normy',
        'Status',
      ],
      shiftRows,
      [20, 10, 26, 22, 18, 24, 18, 18, 26],
      {
        fontSize: 6.5,
        empty: orderId
          ? 'Zestawienie pełnych zmian dostępne dla raportu wszystkich zleceń.'
          : 'Brak zmian w wybranym okresie.',
      },
    );
    drawTable(
      'Korekty stanu w okresie',
      ['Data', 'Zlecenie', 'Różnica [szt.]', 'Powód'],
      crows.map((r) => [date(r[0]), r[1], fmt(r[4]), r[5] || '—']),
      [20, 42, 28, 92],
      { fontSize: 7 },
    );
    if (corr.length) {
      doc.setFont('Bobina', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...navy);
      doc.text(
        `Suma korekt: ${fmt(correctionTotal)} szt.  ·  korekty są oddzielone od produkcji i odpadu we wpisach.`,
        M,
        y,
      );
      y += 7;
    }
    for (let i = 1; i <= doc.getNumberOfPages(); i++) {
      doc.setPage(i);
      doc.setDrawColor(...line);
      doc.line(M, H - 10, W - M, H - 10);
      doc.setFont('Bobina', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...muted);
      doc.text(
        state.config?.footer || `${state.config?.company || 'Emburn'} MES 2.0  ·  Dane firmowe`,
        M,
        H - 5,
      );
      doc.text(`Strona ${i} / ${doc.getNumberOfPages()}`, W - M, H - 5, { align: 'right' });
    }
    doc.save('bobina-raport-test.pdf');
  }
}
