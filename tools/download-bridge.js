(() => {
 const files=window.MesFiles||parent.MesFiles;
 if(!files)return;
 document.addEventListener('click',event=>{
  const a=event.target.closest?.('a[download]');
  if(!a||!a.href.startsWith('blob:'))return;
  event.preventDefault();event.stopImmediatePropagation();
  fetch(a.href).then(r=>r.blob()).then(blob=>{
   const reader=new FileReader();
   reader.onload=()=>files.saveFile(a.download||'plik',String(reader.result).split(',')[1]);
   reader.readAsDataURL(blob);
  }).catch(()=>{});
 },true);
})();
