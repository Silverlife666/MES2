import test from 'node:test';
import assert from 'node:assert/strict';
import {thickness,meters,initialCalibrations,summarize,importWorkspace,emptyData} from '../src/workspace-model.js';
test('kalibracja odtwarza długość wzorcową',()=>{
 for(const [d,m] of [[365,5000],[280,3000],[359,5000]])
  assert.ok(Math.abs(meters(d,thickness(d,m))-m)<1e-8);
 assert.throws(()=>meters(130,1));assert.throws(()=>thickness(120,5000));
 assert.equal(Object.keys(initialCalibrations()).length,6);
});
test('zapotrzebowanie łączy pozycje i uwzględnia nadwyżkę',()=>{
 const d=emptyData();
 d.stock=[{position:'1',name:'Papier',type:'A',quantity:7},{position:'1',name:'Papier',type:'A',quantity:2}];
 d.orders=[{position:'1',name:'papier',type:'A',quantity:12},{position:'2',name:'Inny',type:'',quantity:4}];
 const s=summarize(d);assert.equal(s.length,2);assert.equal(s[0].toOrder,3);assert.equal(s[0].difference,-3);
 assert.equal(s[1].toOrder,4);
});
test('import starego archiwum zachowuje dane i nadaje identyfikatory',()=>{
 let i=0;
 const r=importWorkspace('zapotrzebowanie',{stock:[{name:'A',quantity:3}],order:[],executors:{},
  archive:[{name:'Stare',data:{stock:[{name:'B',quantity:1}],order:[],executors:{}}}]},()=>String(++i));
 assert.ok(r.stock[0].id);assert.equal(r.archive[0].title,'Stare');assert.equal(r.archive[0].stock[0].name,'B');
 assert.throws(()=>importWorkspace('calc-swm',{calibrations:{A:{thickness:0}},records:[]},()=>''));
});
test('powiązania, produkcja wewnętrzna i prognoza',()=>{
 const d=emptyData();
 d.stock=[{position:'1',name:'Półprodukt',quantity:10},{position:'2',name:'Gotowy',quantity:4}];
 d.orders=[{position:'1',name:'Półprodukt',quantity:20}];
 d.relations=[{id:'r',semi_key:'1|półprodukt|',finished_key:'2|gotowy|',factor:2}];
 d.conversions=[{id:'c',semi_key:'1|półprodukt|',finished_key:'2|gotowy|',consume:3,waste:1}];
 d.planned['2|gotowy|']=2;d.corrections['1|półprodukt|']=-1;
 const [semi,finished]=summarize(d);
 assert.equal(semi.covered,8);assert.equal(semi.toOrder,2);assert.equal(semi.forecast,6);
 assert.equal(finished.made,2);assert.equal(finished.forecast,8);
});
