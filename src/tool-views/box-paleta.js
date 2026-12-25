import { downloadToolAnchor } from './download.js?v=mes2-42';
// Widok przeniesiony z oryginalnego modułu narzędziowego.
export function mountView(shadow, storage, send, reset) {
  const host = globalThis.document.createElement('div');
  host.className = 'tool-body';
  host.innerHTML =
    '\n  <main class="shell">\n    <header class="app-header">\n      <div>\n        <p class="eyebrow">NARZĘDZIE PRODUKCYJNE</p>\n        <h1>Karton i Paleta</h1>\n        <p class="lead">Najpierw zaprojektuj Master Case, potem przelicz układ na palecie i obejrzyj wizualizację 2D.</p>\n        <p id="saveStatus" class="status" aria-live="polite">Dane firmowe · zapis w bazie MES.</p>\n      </div>\n      <div class="actions">\n        <button id="demoBtn" type="button">Wczytaj przykład</button>\n        <button id="exportBtn" type="button">Eksportuj projekt</button>\n        <button id="importBtn" type="button">Importuj projekt</button>\n        <button id="clearBtn" class="danger" type="button">Wyczyść</button>\n        <input id="importFile" type="file" accept="application/json" hidden>\n      </div>\n    </header>\n\n    <nav class="steps" aria-label="Kroki generatora">\n      <button class="step active" type="button" data-step="1"><span>1</span> Master Case</button>\n      <button class="step" type="button" data-step="2"><span>2</span> Paleta i wizualizacja 2D</button>\n      <button class="step" type="button" data-step="3"><span>3</span> Przekaż do Packing List</button>\n    </nav>\n\n    <section id="step1" class="step-panel">\n      <div class="notice">Wymiary wyrobu wpisz w milimetrach, masę w kilogramach. Generator porówna układy i wybierze wariant z najmniejszą liczbą pustych miejsc oraz najlepszym wykorzystaniem palety.</div>\n      <section class="card">\n        <div class="heading"><div><h2>1. Dane produktu lub displaya</h2><p>Parametry pojedynczego elementu wkładanego do kartonu zbiorczego.</p></div></div>\n        <div class="grid three">\n          <label>Nazwa produktu / displaya<input id="productName" type="text" placeholder="np. Display Beuze"></label>\n          <label>SKU / indeks<input id="sku" type="text" placeholder="np. BEUZE-001"></label>\n          <label>Masa pełnego displaya [kg]<input id="itemMass" type="number" min="0" step="0.001" value="0.250"></label>\n          <label>Sztuk w displayu<input id="piecesPerDisplay" type="number" min="1" step="1" value="1"></label>\n          <label>Długość [mm]<input id="itemLength" type="number" min="1" step="1" value="131"></label>\n          <label>Szerokość [mm]<input id="itemWidth" type="number" min="1" step="1" value="114"></label>\n          <label>Wysokość [mm]<input id="itemHeight" type="number" min="1" step="1" value="55"></label>\n        </div>\n      </section>\n      <section class="card">\n        <div class="heading"><div><h2>2. Parametry Master Case</h2><p>Ustaw pojemność oraz ograniczenia produkcyjne kartonu.</p></div></div>\n        <div class="grid three">\n          <label>Docelowa liczba displayów<input id="targetQty" type="number" min="1" step="1" value="24"></label>\n          <label>Luz montażowy boczny łącznie [mm]<input id="sideMargin" type="number" min="0" step="1" value="5"></label>\n          <label>Luz montażowy górny [mm]<input id="topMargin" type="number" min="0" step="1" value="2"></label>\n          <label>Grubość ścianki [mm]<input id="wall" type="number" min="0" step="0.1" value="2"></label>\n          <label>Tara pustego kartonu [kg]<input id="tare" type="number" min="0" step="0.001" value="0.180"></label>\n          <label>Maks. masa brutto [kg]<input id="grossLimit" type="number" min="0" step="0.1" value="15"></label>\n          <label>Maks. liczba warstw w kartonie<input id="maxLayers" type="number" min="1" max="20" step="1" value="3"></label>\n        </div>\n        <div class="grid limits">\n          <label><input id="useMaxLength" type="checkbox"> Limit długości kartonu [mm]<input id="maxLength" type="number" min="1" value="600" disabled></label>\n          <label><input id="useMaxWidth" type="checkbox"> Limit szerokości kartonu [mm]<input id="maxWidth" type="number" min="1" value="400" disabled></label>\n        </div>\n        <button id="calculateCase" class="primary" type="button">Oblicz optymalny Master Case</button>\n      </section>\n      <section id="caseResult" class="result-area empty-state"><strong>Wynik pojawi się tutaj.</strong><span>Uzupełnij parametry i oblicz Master Case.</span></section>\n    </section>\n\n    <section id="step2" class="step-panel" hidden>\n      <div class="notice">Krok 2 wykorzystuje wymiary obliczonego Master Case. Możesz zmienić paletę, limity transportowe i liczbę kartonów do wysyłki.</div>\n      <section class="card">\n        <div class="heading"><div><h2>3. Parametry palety</h2><p>Układ jest badany w dwóch orientacjach; wykres przedstawia warstwę oraz boczny przekrój załadunku.</p></div></div>\n        <div class="grid three">\n          <label>Typ palety<select id="palletType"><option value="euro">EUR / EPAL (1200 × 800 mm)</option><option value="industrial">Przemysłowa (1200 × 1000 mm)</option><option value="half">Półpaleta (800 × 600 mm)</option></select></label>\n          <label>Liczba kartonów do wysyłki<input id="shipmentQty" type="number" min="1" step="1" value="100"></label>\n          <label>Maks. wysokość całkowita [mm]<input id="maxPalletHeight" type="number" min="1" step="1" value="1800"></label>\n          <label>Maks. masa brutto palety [kg]<input id="maxPalletWeight" type="number" min="1" step="1" value="800"></label>\n          <label>Wysokość palety [mm]<input id="palletHeight" type="number" min="1" step="1" value="144"></label>\n          <label>Masa palety [kg]<input id="palletWeight" type="number" min="0" step="0.1" value="25"></label>\n        </div>\n        <button id="calculatePallet" class="primary" type="button">Oblicz palety i utwórz wizualizację 2D</button>\n      </section>\n      <section id="palletResult" class="result-area empty-state"><strong>Najpierw oblicz Master Case.</strong><span>Po uzyskaniu wyniku w kroku 1 tu pojawi się plan paletyzacji.</span></section>\n    </section>\n\n    <section id="step3" class="step-panel" hidden>\n      <div class="notice">Ten krok nie tworzy osobnego dokumentu. Przygotowuje plik JSON z pozycją, Master Case oraz przypisaniem kartonów do palet. Plik jest przeznaczony do wczytania w Packing List.</div>\n      <section class="card">\n        <div class="heading"><div><h2>Eksport do Packing List</h2><p>Eksport obejmuje liczbę sztuk, kartonów, masę netto i brutto oraz rozkład kartonów na paletach.</p></div></div>\n        <section id="packingPreview" class="result-area empty-state"><strong>Najpierw oblicz Master Case i palety.</strong><span>Następnie wróć tutaj, aby pobrać plik transferowy.</span></section>\n      </section>\n    </section>\n\n    <section class="card future-card"><h2>Przekazanie danych</h2><p>Eksporter zapisuje plik JSON, nie tworzy duplikatu Packing List. Kolejny etap to jego import po stronie Packing List.</p></section>\n  </main>\n  <template id="metric"><article class="metric"><small></small><strong></strong></article></template>\n  \n';
  shadow.replaceChildren();
  const style = globalThis.document.createElement('link');
  style.rel = 'stylesheet';
  style.href = new URL('./box-paleta.css', import.meta.url).href;
  shadow.append(style, host);
  const nativeDocument = globalThis.document;
  const document = {
    getElementById: (id) => shadow.getElementById(id),
    querySelectorAll: (s) => shadow.querySelectorAll(s),
    createElement: (...args) => nativeDocument.createElement(...args),
  };
  const $ = (id) => document.getElementById(id);
  const fields = [
    'productName',
    'sku',
    'itemMass',
    'piecesPerDisplay',
    'itemLength',
    'itemWidth',
    'itemHeight',
    'targetQty',
    'sideMargin',
    'topMargin',
    'wall',
    'tare',
    'grossLimit',
    'maxLayers',
    'useMaxLength',
    'maxLength',
    'useMaxWidth',
    'maxWidth',
    'palletType',
    'shipmentQty',
    'maxPalletHeight',
    'maxPalletWeight',
    'palletHeight',
    'palletWeight',
  ];
  const key = 'emburn-carton-pallet-generator-v1';
  let state = { caseResult: null, palletResult: null };
  const num = (value) => Number(value) || 0;
  const fmt = (value, digits = 1) =>
    new Intl.NumberFormat('pl-PL', {
      maximumFractionDigits: digits,
      minimumFractionDigits: digits,
    }).format(value);
  const esc = (value) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[char],
    );

  function readForm() {
    const data = {};
    fields.forEach(
      (id) =>
        (data[id] = ['useMaxLength', 'useMaxWidth'].includes(id) ? $(id).checked : $(id).value),
    );
    return data;
  }
  function applyForm(data) {
    if (data.margin !== undefined && data.sideMargin === undefined) data.sideMargin = data.margin;
    fields.forEach((id) => {
      if (data[id] !== undefined) {
        if (['useMaxLength', 'useMaxWidth'].includes(id)) $(id).checked = Boolean(data[id]);
        else $(id).value = data[id];
      }
    });
    toggleLimits();
  }
  function persist(message = 'Zapisano w MES.') {
    storage.setItem(key, JSON.stringify({ form: readForm(), state }));
    $('saveStatus').textContent = message;
  }
  function toggleLimits() {
    $('maxLength').disabled = !$('useMaxLength').checked;
    $('maxWidth').disabled = !$('useMaxWidth').checked;
  }
  function metric(label, value) {
    const node = $('metric').content.firstElementChild.cloneNode(true);
    node.querySelector('small').textContent = label;
    node.querySelector('strong').textContent = value;
    return node.outerHTML;
  }
  function allInputs() {
    return {
      l: num($('itemLength').value),
      w: num($('itemWidth').value),
      h: num($('itemHeight').value),
      mass: num($('itemMass').value),
      pieces: Math.floor(num($('piecesPerDisplay').value)),
      target: Math.floor(num($('targetQty').value)),
      sideMargin: num($('sideMargin').value),
      topMargin: num($('topMargin').value),
      wall: num($('wall').value),
      tare: num($('tare').value),
      limit: num($('grossLimit').value),
      layers: Math.floor(num($('maxLayers').value)),
      maxL: num($('maxLength').value),
      maxW: num($('maxWidth').value),
    };
  }

  function calculateCase() {
    const x = allInputs();
    if ([x.l, x.w, x.h, x.mass, x.pieces, x.target, x.layers].some((v) => v <= 0)) {
      showCaseError('Wpisz dodatnie wymiary, masę, liczbę sztuk w displayu, displayów i warstw.');
      return;
    }
    const candidates = [];
    for (let z = 1; z <= x.layers; z++)
      for (let y = 1; y <= x.target; y++)
        for (let q = 1; q <= x.target; q++) {
          const total = q * y * z,
            waste = total - x.target;
          if (waste < 0 || waste > 3) continue;
          const inside = {
            l: q * x.l + x.sideMargin,
            w: y * x.w + x.sideMargin,
            h: z * x.h + x.topMargin,
          };
          if (
            ($('useMaxLength').checked && inside.l > x.maxL) ||
            ($('useMaxWidth').checked && inside.w > x.maxW)
          )
            continue;
          const outside = {
            l: inside.l + 2 * x.wall,
            w: inside.w + 2 * x.wall,
            h: inside.h + 2 * x.wall,
          };
          const gross = x.tare + total * x.mass,
            fit = Math.max(
              Math.floor(1200 / outside.l) * Math.floor(800 / outside.w),
              Math.floor(1200 / outside.w) * Math.floor(800 / outside.l),
            );
          const utilisation = fit ? (fit * outside.l * outside.w) / (1200 * 800) : 0;
          const ratio =
            Math.max(outside.l, outside.w, outside.h) / Math.min(outside.l, outside.w, outside.h);
          candidates.push({
            q,
            y,
            z,
            total,
            waste,
            inside,
            outside,
            gross,
            fit,
            utilisation,
            score: waste * 50 + ratio * 10 - utilisation * 100,
          });
        }
    if (!candidates.length) {
      showCaseError(
        'Nie znaleziono układu spełniającego ograniczenia. Zwiększ limity lub liczbę warstw.',
      );
      return;
    }
    candidates.sort((a, b) => a.score - b.score);
    state.caseResult = { ...candidates[0], variants: candidates.slice(0, 6), input: x };
    state.palletResult = null;
    renderCase();
    renderPallet();
    persist('Obliczono Master Case i zapisano w MES.');
  }
  function showCaseError(text) {
    $('caseResult').className = 'result-area';
    $('caseResult').innerHTML = `<div class="warning">${esc(text)}</div>`;
  }
  function renderCase() {
    const r = state.caseResult;
    if (!r) return;
    const grossWarning = r.input.limit > 0 && r.gross > r.input.limit;
    $('caseResult').className = 'result-area';
    $('caseResult').innerHTML = `
  <div class="metrics">${metric('Displayów w kartonie', r.total)}${metric('Sztuk w kartonie', r.total * r.input.pieces)}${metric('Masa brutto', `${fmt(r.gross, 3)} kg`)}${metric('Kartonów / warstwę EUR', r.fit)}</div>
  <div class="result-grid"><article class="summary"><h3>Rekomendowany układ</h3><dl class="data-list"><dt>Układ displayów</dt><dd>${r.q} × ${r.y} × ${r.z}</dd><dt>Wymiary wewnętrzne</dt><dd>${fmt(r.inside.l, 0)} × ${fmt(r.inside.w, 0)} × ${fmt(r.inside.h, 0)} mm</dd><dt>Puste miejsca</dt><dd>${r.waste}</dd><dt>Wykorzystanie EUR</dt><dd>${fmt(r.utilisation * 100, 1)}%</dd><dt>Ściana / luzy</dt><dd>${fmt(r.input.wall, 1)} / ${fmt(r.input.sideMargin, 0)} boczny / ${fmt(r.input.topMargin, 0)} górny mm</dd></dl>${grossWarning ? '<div class="warning">Masa brutto przekracza ustawiony limit kartonu.</div>' : '<div class="ok">Masa brutto mieści się w ustawionym limicie.</div>'}<button id="downloadCasePdf" class="primary" type="button">Pobierz kartę kartonu PDF</button></article><article class="visual"><h3>Wizualizacja 2D - warstwa kartonu</h3>${caseSvg(r)}</article></div>
  <table class="variant-table"><thead><tr><th>Układ</th><th>Displaye</th><th>Puste miejsca</th><th>Wymiary zewnętrzne [mm]</th><th>Kartony / warstwę EUR</th><th>Wykorzystanie</th></tr></thead><tbody>${r.variants.map((v, i) => `<tr class="${i === 0 ? 'selected' : ''}"><td data-label="Układ">${v.q} × ${v.y} × ${v.z}</td><td data-label="Displaye">${v.total}</td><td data-label="Puste miejsca">${v.waste}</td><td data-label="Wymiary zewnętrzne [mm]">${fmt(v.outside.l, 0)} × ${fmt(v.outside.w, 0)} × ${fmt(v.outside.h, 0)}</td><td data-label="Kartony / warstwę EUR">${v.fit}</td><td data-label="Wykorzystanie">${fmt(v.utilisation * 100, 1)}%</td></tr>`).join('')}</tbody></table>`;
    $('downloadCasePdf').onclick = downloadCasePdf;
  }
  function caseSvg(r) {
    const W = 520,
      H = 330,
      p = 55,
      scale = Math.min((W - 2 * p) / r.inside.l, (H - 2 * p) / r.inside.w),
      cw = r.input.l * scale,
      ch = r.input.w * scale;
    let boxes = '';
    for (let y = 0; y < r.y; y++)
      for (let x = 0; x < r.q; x++) {
        const X = p + x * cw,
          Y = p + (r.y - 1 - y) * ch;
        boxes += `<rect x="${X}" y="${Y}" width="${cw}" height="${ch}" fill="#3182ce" stroke="#173f70" stroke-width="1.2"/><text x="${X + cw / 2}" y="${Y + ch / 2}" fill="#fff" font-size="10" font-weight="700" text-anchor="middle" dominant-baseline="middle">${x + 1},${y + 1}</text>`;
      }
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Układ displayów w kartonie"><rect x="${p}" y="${p}" width="${r.inside.l * scale}" height="${r.inside.w * scale}" fill="#ed8936" fill-opacity=".22" stroke="#c05621" stroke-width="2"/>${boxes}<text x="${W / 2}" y="${H - 10}" fill="#26364d" font-size="12" text-anchor="middle">długość wewnętrzna ${fmt(r.inside.l, 0)} mm</text><text x="11" y="${H / 2}" fill="#26364d" font-size="12">szer.</text></svg><div class="legend"><span><i style="background:#3182ce"></i>display</span><span><i style="background:#ed8936"></i>obrys kartonu</span></div>`;
  }

  function calculatePallet() {
    const c = state.caseResult;
    if (!c) {
      activateStep(1);
      showCaseError('Najpierw oblicz Master Case.');
      return;
    }
    const types = {
      euro: { name: 'EUR / EPAL', l: 1200, w: 800 },
      industrial: { name: 'Przemysłowa', l: 1200, w: 1000 },
      half: { name: 'Półpaleta', l: 800, w: 600 },
    };
    const pallet = types[$('palletType').value],
      carton = c.outside,
      maxH = num($('maxPalletHeight').value),
      maxWeight = num($('maxPalletWeight').value),
      palletH = num($('palletHeight').value),
      palletWeight = num($('palletWeight').value),
      shipment = Math.floor(num($('shipmentQty').value));
    if (shipment < 1 || maxH <= palletH || maxWeight <= palletWeight) {
      showPalletError('Sprawdź ilość wysyłki i limity palety.');
      return;
    }
    const variants = [
      ['Oryginalna', carton.l, carton.w],
      ['Obrót 90°', carton.w, carton.l],
    ]
      .map(([name, l, w]) => {
        const cols = Math.floor(pallet.l / l),
          rows = Math.floor(pallet.w / w),
          perLayer = cols * rows,
          byH = Math.floor((maxH - palletH) / carton.h),
          byW = Math.floor((maxWeight - palletWeight) / (c.gross || 1)),
          layers = Math.max(0, Math.min(byH, byW)),
          capacity = perLayer * layers;
        return {
          name,
          l,
          w,
          cols,
          rows,
          perLayer,
          byH,
          byW,
          layers,
          capacity,
          utilisation: (perLayer * l * w) / (pallet.l * pallet.w),
        };
      })
      .filter((x) => x.capacity > 0);
    if (!variants.length) {
      showPalletError('Żaden układ nie mieści się w ograniczeniach wysokości i masy.');
      return;
    }
    variants.sort((a, b) => b.capacity - a.capacity || b.utilisation - a.utilisation);
    const best = variants[0],
      full = Math.floor(shipment / best.capacity),
      remainder = shipment % best.capacity,
      count = full + (remainder ? 1 : 0),
      last = remainder || best.capacity,
      lastLayers = Math.ceil(last / best.perLayer),
      loadLayers = full ? best.layers : lastLayers,
      displayCartons = Math.min(best.capacity, shipment),
      loadedHeight = palletH + loadLayers * carton.h,
      gross = Math.min(best.capacity, shipment) * c.gross + palletWeight;
    state.palletResult = {
      pallet,
      variants,
      best,
      full,
      remainder,
      count,
      last,
      lastLayers,
      displayCartons,
      loadedHeight,
      gross,
      shipment,
      palletH,
      palletWeight,
    };
    renderPallet();
    persist('Obliczono palety i zapisano wynik lokalnie.');
  }
  function showPalletError(text) {
    $('palletResult').className = 'result-area';
    $('palletResult').innerHTML = `<div class="warning">${esc(text)}</div>`;
  }
  function renderPallet() {
    const r = state.palletResult;
    if (!r) return;
    const b = r.best;
    $('palletResult').className = 'result-area';
    $('palletResult').innerHTML =
      `<div class="metrics">${metric('Kartonów / warstwę', b.perLayer)}${metric('Pełnych warstw', b.layers)}${metric('Liczba palet', r.count)}${metric('Wysokość pełnej palety', `${fmt(r.palletH + b.layers * state.caseResult.outside.h, 0)} mm`)}</div><div class="result-grid"><article class="summary"><h3>Rekomendacja: ${b.name}</h3><dl class="data-list"><dt>Paleta</dt><dd>${r.pallet.name} ${r.pallet.l} × ${r.pallet.w} mm</dd><dt>Kartony na pełnej palecie</dt><dd>${b.capacity}</dd><dt>Ostatnia paleta</dt><dd>${r.last} kart. / ${r.lastLayers} warstw</dd><dt>Masa brutto (widok)</dt><dd>${fmt(r.gross, 1)} kg</dd><dt>Wykorzystanie powierzchni</dt><dd>${fmt(b.utilisation * 100, 1)}%</dd><dt>Wymiary ładunku</dt><dd>${fmt(b.cols * b.l, 0)} × ${fmt(b.rows * b.w, 0)} mm</dd></dl><div class="ok">Układ spełnia ustawione limity wysokości i masy.</div><button id="downloadPalletPdf" class="primary" type="button">Pobierz kartę palety PDF</button></article><article class="visual"><h3>Wizualizacja 2D rekomendowanej palety</h3>${palletSvg(r)}</article></div><table class="variant-table"><thead><tr><th>Orientacja</th><th>Kartony / warstwę</th><th>Warstwy - wysokość</th><th>Warstwy - masa</th><th>Pojemność palety</th><th>Wykorzystanie</th></tr></thead><tbody>${r.variants.map((v, i) => `<tr class="${i === 0 ? 'selected' : ''}"><td data-label="Orientacja">${v.name}</td><td data-label="Kartony / warstwę">${v.perLayer}</td><td data-label="Warstwy - wysokość">${v.byH}</td><td data-label="Warstwy - masa">${v.byW}</td><td data-label="Pojemność palety">${v.capacity}</td><td data-label="Wykorzystanie">${fmt(v.utilisation * 100, 1)}%</td></tr>`).join('')}</tbody></table>`;
    $('downloadPalletPdf').onclick = downloadPalletPdf;
  }
  function palletSvg(r) {
    const b = r.best,
      W = 560,
      H = 420,
      p = 42,
      topH = 230,
      scale = Math.min((W - 2 * p) / r.pallet.l, (topH - 2 * p) / r.pallet.w),
      bw = b.l * scale,
      bh = b.w * scale;
    let boxes = '';
    for (let row = 0; row < b.rows; row++)
      for (let col = 0; col < b.cols; col++) {
        const n = row * b.cols + col + 1;
        if (n > r.displayCartons % b.perLayer && r.displayCartons < b.perLayer) continue;
        const x = p + col * bw,
          y = p + (b.rows - 1 - row) * bh;
        boxes += `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" fill="#53a36b" stroke="#27643b"/><text x="${x + bw / 2}" y="${y + bh / 2}" fill="#fff" font-size="9" font-weight="700" text-anchor="middle" dominant-baseline="middle">${n}</text>`;
      }
    const sideY = 300,
      sideW = Math.min(260, (W - 2 * p) * 0.55),
      sideH = Math.min(85, (r.loadedHeight / r.pallet.l) * sideW),
      layerCount = r.full ? r.best.layers : r.lastLayers;
    let layers = '';
    for (let i = 0; i < layerCount; i++) {
      const y = sideY + sideH - (i + 1) * (sideH / layerCount);
      layers += `<rect x="${p}" y="${y}" width="${sideW}" height="${sideH / layerCount}" fill="#53a36b" stroke="#27643b"/>`;
    }
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Wizualizacja warstwy i bocznego przekroju palety"><rect x="${p}" y="${p}" width="${r.pallet.l * scale}" height="${r.pallet.w * scale}" fill="#d79a3e" fill-opacity=".28" stroke="#a86713" stroke-width="2"/>${boxes}<text x="${W / 2}" y="${topH + 4}" fill="#26364d" font-size="12" text-anchor="middle">widok z góry - ${b.perLayer} kart. / warstwę</text><rect x="${p}" y="${sideY + sideH}" width="${sideW}" height="12" fill="#a86713"/>${layers}<text x="${p + sideW + 16}" y="${sideY + 28}" fill="#26364d" font-size="12">przekrój boczny</text><text x="${p + sideW + 16}" y="${sideY + 50}" fill="#26364d" font-size="12">${layerCount} warstw</text><text x="${p + sideW + 16}" y="${sideY + 72}" fill="#26364d" font-size="12">${fmt(r.loadedHeight, 0)} mm</text></svg><div class="legend"><span><i style="background:#53a36b"></i>karton</span><span><i style="background:#d79a3e"></i>paleta</span></div>`;
  }

  function pdfBlob(canvas) {
    return new Promise((resolve) =>
      canvas.toBlob(
        async (blob) => {
          const bytes = new Uint8Array(await blob.arrayBuffer()),
            enc = new TextEncoder(),
            content = 'q\n595 0 0 842 0 0 cm\n/Im0 Do\nQ\n',
            objects = [];
          const add = (text) => (objects.push({ text }), objects.length),
            catalog = add('<< /Type /Catalog /Pages 2 0 R >>'),
            pages = add('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
            page = add(
              '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>',
            ),
            stream = add('<< /Length ' + content.length + ' >>\nstream\n' + content + 'endstream'),
            image = add(
              '<< /Type /XObject /Subtype /Image /Width ' +
                canvas.width +
                ' /Height ' +
                canvas.height +
                ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' +
                bytes.length +
                ' >>\nstream\n',
            );
          objects[image - 1].bytes = bytes;
          objects[image - 1].tail = '\nendstream';
          let chunks = [enc.encode('%PDF-1.4\n')],
            size = chunks[0].length,
            offset = [0];
          objects.forEach((o, i) => {
            offset[i + 1] = size;
            let a = enc.encode(i + 1 + ' 0 obj\n' + o.text);
            chunks.push(a);
            size += a.length;
            if (o.bytes) {
              chunks.push(o.bytes);
              size += o.bytes.length;
              a = enc.encode(o.tail + '\nendobj\n');
            } else a = enc.encode('\nendobj\n');
            chunks.push(a);
            size += a.length;
          });
          let xref = size,
            text = 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n';
          for (let i = 1; i <= objects.length; i++)
            text += String(offset[i]).padStart(10, '0') + ' 00000 n \n';
          text +=
            'trailer\n<< /Size ' +
            (objects.length + 1) +
            ' /Root ' +
            catalog +
            ' 0 R >>\nstartxref\n' +
            xref +
            '\n%%EOF';
          chunks.push(enc.encode(text));
          resolve(new Blob(chunks, { type: 'application/pdf' }));
        },
        'image/jpeg',
        0.94,
      ),
    );
  }
  function canvasText(ctx, text, x, y, size = 22, bold = false, color = '#142d55') {
    ctx.fillStyle = color;
    ctx.font = (bold ? '700 ' : '') + size + 'px Arial';
    ctx.fillText(String(text), x, y);
  }
  function pdfTableRow(ctx, y, label, value) {
    ctx.fillStyle = '#edf3fa';
    ctx.fillRect(70, y, 310, 38);
    ctx.fillStyle = '#fff';
    ctx.fillRect(380, y, 740, 38);
    ctx.strokeStyle = '#c4d3e5';
    ctx.strokeRect(70, y, 310, 38);
    ctx.strokeRect(380, y, 740, 38);
    canvasText(ctx, label, 84, y + 25, 18, true, '#173f70');
    canvasText(ctx, value, 397, y + 25, 18, false, '#17233a');
  }
  function drawGrid(ctx, x, y, w, h, cols, rows, fill, stroke) {
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = fill;
        ctx.strokeStyle = stroke;
        ctx.fillRect(x + (c * w) / cols, y + ((rows - 1 - r) * h) / rows, w / cols, h / rows);
        ctx.strokeRect(x + (c * w) / cols, y + ((rows - 1 - r) * h) / rows, w / cols, h / rows);
        canvasText(
          ctx,
          c + 1 + ',' + (r + 1),
          x + ((c + 0.5) * w) / cols - 14,
          y + ((rows - r - 0.5) * h) / rows + 6,
          14,
          true,
          '#fff',
        );
      }
  }
  async function downloadCasePdf() {
    const r = state.caseResult;
    if (!r) return;
    const c = document.createElement('canvas');
    c.width = 1190;
    c.height = 1684;
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    canvasText(g, $('productName').value || 'Master Case', c.width / 2 - 180, 78, 34, true);
    g.fillStyle = '#174578';
    g.fillRect(60, 105, 1070, 34);
    canvasText(g, 'Parametr', 75, 129, 18, true, '#fff');
    canvasText(g, 'Wartość', 395, 129, 18, true, '#fff');
    const rows = [
      ['Źródło / produkt', $('productName').value || '-'],
      ['SKU / indeks', $('sku').value || '-'],
      ['Układ displayów', `${r.q} × ${r.y} × ${r.z}`],
      ['Displayów w Master Case', r.total],
      [
        'Wymiary wewnętrzne',
        `${fmt(r.inside.l, 1)} mm × ${fmt(r.inside.w, 1)} mm × ${fmt(r.inside.h, 1)} mm`,
      ],
      [
        'Wymiary zewnętrzne',
        `${fmt(r.outside.l, 1)} mm × ${fmt(r.outside.w, 1)} mm × ${fmt(r.outside.h, 1)} mm`,
      ],
      ['Luz boczny / górny', `${fmt(r.input.sideMargin, 1)} mm / ${fmt(r.input.topMargin, 1)} mm`],
      ['Masa brutto', `${fmt(r.gross, 3)} kg`],
      ['Kartonów w warstwie EUR', r.fit],
    ];
    rows.forEach((row, i) => pdfTableRow(g, 139 + i * 38, row[0], row[1]));
    canvasText(g, 'Wizualizacje 2D', 70, 523, 22, true);
    canvasText(g, 'Rzut z góry pojedynczej warstwy', 70, 560, 18);
    canvasText(g, 'Przekrój pionowy warstwy', 635, 560, 18);
    drawGrid(g, 150, 610, 330, 290, r.q, r.y, '#3182ce', '#173f70');
    drawGrid(g, 710, 610, 330, 290, r.q, r.z, '#53a36b', '#27643b');
    canvasText(g, `Warstwa w kartonie: ${r.q} kolumny × ${r.y} rzędy`, 150, 930, 18, true);
    canvasText(g, `Przekrój pionowy: ${r.q} displayów × ${r.z} warstw`, 710, 930, 18, true);
    canvasText(
      g,
      'Dokument wygenerowany przez Kalkulator Karton i Paleta. Wymiary należy zweryfikować przed produkcją.',
      70,
      1000,
      17,
      false,
      '#26364d',
    );
    const blob = await pdfBlob(c),
      a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'karta_mastercase_' + ($('sku').value || 'projekt') + '.pdf';
    downloadToolAnchor(a);
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  async function downloadPalletCanvasPdf() {
    const r = state.palletResult;
    if (!r) return;
    const c = document.createElement('canvas');
    c.width = 1190;
    c.height = 1684;
    const g = c.getContext('2d'),
      b = r.best,
      cargoL = b.cols * b.l,
      cargoW = b.rows * b.w,
      cargoH = b.layers * state.caseResult.outside.h;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    canvasText(g, 'Raport paletyzacji - układ 2D', 350, 78, 34, true);
    g.fillStyle = '#174578';
    g.fillRect(60, 105, 1070, 34);
    canvasText(g, 'Parametr', 75, 129, 18, true, '#fff');
    canvasText(g, 'Wartość', 395, 129, 18, true, '#fff');
    [
      ['Produkt / SKU', `${$('productName').value || '-'} / ${$('sku').value || '-'}`],
      ['Paleta / orientacja', `${r.pallet.name} / ${b.name}`],
      ['Kartonów na warstwę / warstw', `${b.perLayer} / ${b.layers}`],
      ['Kartonów na pełnej palecie', b.capacity],
      ['Kartonów na palecie w raporcie', r.displayCartons],
      [
        'Wymiary całkowite palety',
        `${r.pallet.l} mm × ${r.pallet.w} mm × ${fmt(r.loadedHeight, 0)} mm`,
      ],
      [
        'Wymiary ładunku X × Y × Z',
        `${fmt(cargoL, 0)} mm × ${fmt(cargoW, 0)} mm × ${fmt(cargoH, 0)} mm`,
      ],
      ['Masa brutto palety', `${fmt(r.gross, 1)} kg`],
      ['Wykorzystanie powierzchni', `${fmt(b.utilisation * 100, 1)}%`],
    ].forEach((row, i) => pdfTableRow(g, 139 + i * 38, row[0], row[1]));
    canvasText(g, 'Rzut z góry jednej warstwy i przekrój pionowy pełnej palety', 70, 523, 18);
    drawGrid(g, 125, 580, 520, 290, b.cols, b.rows, '#3182ce', '#173f70');
    canvasText(g, `Rzut z góry (${b.perLayer} kart. / warstwę)`, 125, 900, 18, true);
    canvasText(g, 'Przekrój pionowy', 760, 550, 18, true);
    g.fillStyle = '#a86713';
    g.fillRect(750, 890, 300, 18);
    for (let i = 0; i < b.layers; i++) {
      g.fillStyle = '#3182ce';
      g.strokeStyle = '#173f70';
      g.fillRect(750, 890 - (i + 1) * 35, 300, 35);
      g.strokeRect(750, 890 - (i + 1) * 35, 300, 35);
    }
    canvasText(g, `${b.layers} warstw · ${fmt(r.loadedHeight, 0)} mm`, 760, 940, 18, true);
    canvasText(
      g,
      'Dokument wygenerowany przez Kalkulator Karton i Paleta. Układ należy zweryfikować przed przygotowaniem wysyłki.',
      70,
      1020,
      17,
      false,
      '#26364d',
    );
    const blob = await pdfBlob(c),
      a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'raport_paletyzacji_2d_' + ($('sku').value || 'projekt') + '.pdf';
    downloadToolAnchor(a);
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const pdfAscii = (value) =>
    String(value ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[\\()]/g, '\\$&');
  function nativePalletPdf(content) {
    const enc = new TextEncoder(),
      stream = enc.encode(content),
      objects = [
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
        `<< /Length ${stream.length} >>\nstream\n`,
      ],
      chunks = [enc.encode('%PDF-1.4\n')],
      offset = [0];
    let size = chunks[0].length;
    objects.forEach((object, index) => {
      offset[index + 1] = size;
      const head = enc.encode(`${index + 1} 0 obj\n${object}`);
      chunks.push(head);
      size += head.length;
      if (index === 5) {
        chunks.push(stream);
        size += stream.length;
        const tail = enc.encode('\nendstream\nendobj\n');
        chunks.push(tail);
        size += tail.length;
      } else {
        const tail = enc.encode('\nendobj\n');
        chunks.push(tail);
        size += tail.length;
      }
    });
    const xref = size;
    let trailer = `xref\n0 7\n0000000000 65535 f \n`;
    for (let i = 1; i <= 6; i++) trailer += `${String(offset[i]).padStart(10, '0')} 00000 n \n`;
    trailer += `trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    chunks.push(enc.encode(trailer));
    return new Blob(chunks, { type: 'application/pdf' });
  }
  function nativePalletContent(r) {
    const b = r.best,
      c = state.caseResult,
      cargoL = b.cols * b.l,
      cargoW = b.rows * b.w,
      cargoH = b.layers * c.outside.h,
      cmd = [],
      H = 842;
    const color = (hex, stroke = false) => {
        const n = hex.match(/\w\w/g).map((v) => parseInt(v, 16) / 255);
        cmd.push(`${n.join(' ')} ${stroke ? 'RG' : 'rg'}`);
      },
      rect = (x, top, w, h, fill, stroke) => {
        if (fill) color(fill);
        if (stroke) color(stroke, true);
        cmd.push(`${x} ${H - top - h} ${w} ${h} re ${fill && stroke ? 'B' : fill ? 'f' : 'S'}`);
      },
      line = (x1, t1, x2, t2, hex = 'c7d4e4', dash = '') => {
        color(hex, true);
        cmd.push(dash ? `[${dash}] 0 d` : '[] 0 d');
        cmd.push(`${x1} ${H - t1} m ${x2} ${H - t2} l S`);
      },
      text = (value, x, top, size = 10, bold = false, colorHex = '17233a') => {
        color(colorHex);
        cmd.push(
          `BT /${bold ? 'F2' : 'F1'} ${size} Tf 1 0 0 1 ${x} ${H - top} Tm (${pdfAscii(value)}) Tj ET`,
        );
      };
    text('Raport paletyzacji - uklad 2D', 192, 48, 18, true, '174578');
    rect(38, 64, 519, 22, '174578');
    text('Parametr', 45, 79, 8, true, 'ffffff');
    text('Wartosc', 207, 79, 8, true, 'ffffff');
    const rows = [
      ['Produkt / SKU', `${$('productName').value || '-'} / ${$('sku').value || '-'}`],
      ['Paleta / orientacja', `${r.pallet.name} / ${b.name}`],
      ['Kartonow na warstwe / warstw', `${b.perLayer} / ${b.layers}`],
      ['Kartonow na pelnej palecie', b.capacity],
      ['Kartonow na palecie w raporcie', r.displayCartons],
      [
        'Wymiary calkowite palety',
        `${r.pallet.l} mm x ${r.pallet.w} mm x ${fmt(r.loadedHeight, 0)} mm`,
      ],
      [
        'Wymiary ladunku X x Y x Z',
        `${fmt(cargoL, 0)} mm x ${fmt(cargoW, 0)} mm x ${fmt(cargoH, 0)} mm`,
      ],
      ['Masa brutto palety', `${fmt(r.gross, 1)} kg`],
      ['Wykorzystanie powierzchni', `${fmt(b.utilisation * 100, 1)}%`],
    ];
    rows.forEach((row, index) => {
      const y = 86 + index * 20;
      rect(38, y, 160, 20, 'edf3fa', 'c7d4e4');
      rect(198, y, 359, 20, 'ffffff', 'c7d4e4');
      text(row[0], 45, y + 13, 8, true, '174578');
      text(row[1], 205, y + 13, 8, false);
    });
    text('Rzut z gory jednej warstwy i przekroj pionowy pelnej palety', 38, 286, 9, false);
    const left = { x: 68, y: 325, w: 230, h: 180 },
      right = { x: 350, y: 315, w: 200, h: 190 },
      sx = left.w / r.pallet.l,
      sy = left.h / r.pallet.w;
    rect(left.x, left.y, left.w, left.h, 'f7f9fc', '26364d');
    for (let mm = 0; mm <= r.pallet.l; mm += 200) {
      const x = left.x + mm * sx;
      line(x, left.y, x, left.y + left.h, 'dbe5f0', '2 2');
      text(mm, x - 4, left.y + left.h + 13, 6, false, '52657f');
    }
    for (let mm = 0; mm <= r.pallet.w; mm += 200) {
      const y = left.y + left.h - mm * sy;
      line(left.x, y, left.x + left.w, y, 'dbe5f0', '2 2');
      text(mm, left.x - 18, y + 2, 6, false, '52657f');
    }
    const ox = (r.pallet.l - cargoL) / 2,
      oy = (r.pallet.w - cargoW) / 2;
    rect(
      left.x + ox * sx,
      left.y + left.h - (oy + cargoW) * sy,
      cargoL * sx,
      cargoW * sy,
      'f6bc8d',
      'd28a48',
    );
    for (let row = 0; row < b.rows; row++)
      for (let col = 0; col < b.cols; col++) {
        const x = left.x + (ox + col * b.l) * sx,
          y = left.y + left.h - (oy + (row + 1) * b.w) * sy;
        rect(x, y, b.l * sx, b.w * sy, '3182ce', '174578');
        text(
          '#' + (row * b.cols + col + 1),
          x + (b.l * sx) / 2 - 7,
          y + (b.w * sy) / 2 + 3,
          6,
          true,
          'ffffff',
        );
      }
    text(`Rzut z gory (${b.perLayer} kart. / warstwe)`, 68, 522, 9, true, '174578');
    rect(right.x, right.y, right.w, right.h, 'f7f9fc', '26364d');
    for (let mm = 0; mm <= r.loadedHeight; mm += 200) {
      const y = right.y + right.h - ((mm / right.h) * right.h) / (r.loadedHeight / right.h);
      if (y >= right.y && y <= right.y + right.h) {
        line(right.x, y, right.x + right.w, y, 'dbe5f0', '2 2');
        text(mm, right.x - 20, y + 2, 6, false, '52657f');
      }
    }
    const palletH = Math.max(12, (r.palletH / r.loadedHeight) * right.h),
      boxH = ((right.h - palletH) * b.layers) / (b.layers || 1),
      boxW = Math.min(right.w * 0.85, (cargoL / r.pallet.l) * right.w),
      boxX = right.x + (right.w - boxW) / 2;
    rect(boxX, right.y + right.h - palletH, boxW, palletH, 'd79a3e', 'a86713');
    for (let layer = 0; layer < b.layers; layer++)
      rect(boxX, right.y + right.h - palletH - (layer + 1) * boxH, boxW, boxH, '3182ce', '174578');
    text('Przekroj pionowy', 395, 300, 9, true, '174578');
    text(`${b.layers} warstw - ${fmt(r.loadedHeight, 0)} mm`, 395, 522, 9, true, '174578');
    text(
      'Dokument wygenerowany przez Kalkulator Karton i Paleta. Uklad nalezy zweryfikowac przed przygotowaniem wysylki.',
      38,
      575,
      8,
      false,
      '52657f',
    );
    return cmd.join('\n');
  }
  function downloadPalletPdf() {
    const r = state.palletResult;
    if (!r) return;
    const blob = nativePalletPdf(nativePalletContent(r)),
      a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'raport_paletyzacji_2d_' + ($('sku').value || 'projekt') + '.pdf';
    downloadToolAnchor(a);
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function packingPayload() {
    const c = state.caseResult,
      p = state.palletResult;
    if (!c) throw Error('Najpierw oblicz Master Case.');
    const cartons = p ? p.shipment : Math.floor(num($('shipmentQty').value)),
      piecesPerCase = c.total * c.input.pieces,
      netPerCase = c.total * c.input.mass,
      palletType =
        { euro: 'EUR', industrial: 'Przemysłowa', half: 'Półpaleta' }[$('palletType').value] ||
        'Inna',
      palettes = [];
    if (p) {
      for (let index = 0; index < p.count; index++) {
        const cartonCount = index < p.full ? p.best.capacity : p.remainder || p.best.capacity;
        palettes.push({
          number: index + 1,
          type: palletType,
          length_cm: p.pallet.l / 10,
          width_cm: p.pallet.w / 10,
          height_cm: (p.palletH + Math.ceil(cartonCount / p.best.perLayer) * c.outside.h) / 10,
          tare_kg: p.palletWeight,
          gross_kg: cartonCount * c.gross + p.palletWeight,
          status: 'oczekuje',
          lines: [{ item_key: 'main', cartons: cartonCount }],
        });
      }
    }
    return {
      type: 'emburn-packing-list-handoff-v1',
      created_at: new Date().toISOString(),
      source: 'Karton i Paleta',
      item: {
        key: 'main',
        Produkt: $('productName').value || 'Master Case',
        SKU: $('sku').value || '',
        EAN_P: '',
        EAN_D: '',
        EAN_MC: '',
        LOT: '',
        Jedn: 'szt',
        Sztuki: cartons * piecesPerCase,
        Kartony: cartons,
        Masa: cartons * netPerCase,
        MasaBr: cartons * c.gross,
        SztMC: piecesPerCase,
        MasaMC: netPerCase,
        MasaBrMC: c.gross,
        master_case: {
          length_mm: c.outside.l,
          width_mm: c.outside.w,
          height_mm: c.outside.h,
          displays: c.total,
          pieces_per_display: c.input.pieces,
        },
      },
      pallets: palettes,
      calculation: { case: c, pallet: p || null },
    };
  }
  function renderPacking() {
    const target = $('packingPreview');
    if (!target) return;
    try {
      const x = packingPayload(),
        p = x.pallets.length;
      target.className = 'result-area';
      target.innerHTML = `<div class="metrics">${metric('Sztuki do Packing List', x.item.Sztuki)}${metric('Kartony', x.item.Kartony)}${metric('Masa brutto', `${fmt(x.item.MasaBr, 2)} kg`)}${metric('Palety', p || 'brak obliczeń')}</div><div class="summary"><h3>Zakres transferu</h3><dl class="data-list"><dt>Pozycja</dt><dd>${esc(x.item.Produkt)}</dd><dt>SKU</dt><dd>${esc(x.item.SKU || 'brak')}</dd><dt>Sztuk / karton</dt><dd>${x.item.SztMC}</dd><dt>Masa brutto / karton</dt><dd>${fmt(x.item.MasaBrMC, 3)} kg</dd><dt>Przypisanie do palet</dt><dd>${p ? 'gotowe' : 'brak - najpierw oblicz krok 2'}</dd></dl><button id="downloadPackingJson" class="primary" type="button">Pobierz JSON do Packing List</button> <button id="sendPacking" class="primary" type="button">Przekaż do Packing List</button></div>`;
      $('sendPacking').onclick = () => send?.(packingPayload());
      $('downloadPackingJson').onclick = () => {
        const blob = new Blob([JSON.stringify(packingPayload(), null, 2)], {
            type: 'application/json',
          }),
          a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'packing-list-karton-paleta.json';
        downloadToolAnchor(a);
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      };
    } catch (error) {
      target.className = 'result-area empty-state';
      target.innerHTML = `<strong>${esc(error.message)}</strong><span>Oblicz dane w kroku 1, a następnie - aby przekazać palety - w kroku 2.</span>`;
    }
  }
  function activateStep(step) {
    document
      .querySelectorAll('.step')
      .forEach((button) => button.classList.toggle('active', button.dataset.step === String(step)));
    $('step1').hidden = step !== 1;
    $('step2').hidden = step !== 2;
    $('step3').hidden = step !== 3;
    if (step === 3) renderPacking();
  }
  document
    .querySelectorAll('.step')
    .forEach((button) =>
      button.addEventListener('click', () => activateStep(Number(button.dataset.step))),
    );
  $('useMaxLength').addEventListener('change', toggleLimits);
  $('useMaxWidth').addEventListener('change', toggleLimits);
  $('calculateCase').addEventListener('click', calculateCase);
  $('calculatePallet').addEventListener('click', calculatePallet);
  $('demoBtn').addEventListener('click', () => {
    applyForm({
      productName: 'Display Beuze',
      sku: 'BEUZE-001',
      itemMass: '0.250',
      piecesPerDisplay: '1',
      itemLength: '131',
      itemWidth: '114',
      itemHeight: '55',
      targetQty: '24',
      sideMargin: '5',
      topMargin: '2',
      wall: '2',
      tare: '0.180',
      grossLimit: '15',
      maxLayers: '3',
      palletType: 'euro',
      shipmentQty: '100',
      maxPalletHeight: '1800',
      maxPalletWeight: '800',
      palletHeight: '144',
      palletWeight: '25',
    });
    calculateCase();
    activateStep(1);
  });
  $('clearBtn').addEventListener('click', () => {
    if (confirm('Wyczyścić bieżący projekt?')) {
      storage.removeItem(key);
      state = { caseResult: null, palletResult: null };
      reset();
    }
  });
  $('exportBtn').addEventListener('click', () => {
    const blob = new Blob(
        [JSON.stringify({ type: 'emburn-carton-pallet-v1', form: readForm(), state }, null, 2)],
        { type: 'application/json' },
      ),
      a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'karton-paleta-projekt.json';
    downloadToolAnchor(a);
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $('importBtn').addEventListener('click', () => $('importFile').click());
  $('importFile').addEventListener('change', (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (data.type !== 'emburn-carton-pallet-v1')
          throw Error('To nie jest plik projektu generatora Karton i Paleta.');
        applyForm(data.form || {});
        state = data.state || { caseResult: null, palletResult: null };
        renderCase();
        renderPallet();
        persist('Zaimportowano projekt.');
      } catch (error) {
        alert(error.message || 'Nie udało się odczytać pliku.');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  });
  fields.forEach((id) => $(id).addEventListener('change', () => persist()));
  try {
    const stored = JSON.parse(storage.getItem(key));
    if (stored) {
      applyForm(stored.form || {});
      state = stored.state || state;
      renderCase();
      renderPallet();
    }
  } catch {
    storage.removeItem(key);
  }
  toggleLimits();
}
