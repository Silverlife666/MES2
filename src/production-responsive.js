// Etykiety komórek są potrzebne w widoku telefonu. Tabele zachowują semantykę na komputerze.
export function installProductionResponsive(root) {
  const update = () => {
    if (!root.classList.contains('production-wide')) return;
    for (const table of root.querySelectorAll('table')) {
      const headers = [...(table.tHead?.rows[0]?.cells || [])].map((c) => c.textContent.trim());
      if (!headers.length) continue;
      table.classList.add('production-responsive-table');
      for (const body of table.tBodies)
        for (const row of body.rows)
          [...row.cells].forEach((cell, i) => {
            cell.dataset.label = headers[i] || 'Akcje';
          });
    }
  };
  const observer = new MutationObserver(update);
  observer.observe(root, { childList: true, subtree: true });
  update();
}
