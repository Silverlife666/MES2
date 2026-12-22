import test from 'node:test';
import assert from 'node:assert/strict';
import {myRabenHeaders,myRabenRow} from '../../src/packing-exports.js';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const XLSX=require('../../vendor/xlsx-0.18.5.min.js');
test('myRaben zachowuje kolejność i masę brutto',()=>{
 const row=myRabenRow({number:'PL/1',recipient:'Klient',recipient_country:'de',items:[{Produkt:'Produkt'}]}, {pallets:2,cartons:8,grossCartons:12,tare:3});
 assert.equal(row.length,myRabenHeaders.length);
 assert.equal(row[4],'DE');assert.equal(row[13],15);
});
test('arkusz ODS można ponownie odczytać',()=>{
 const wb=XLSX.utils.book_new();
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['Produkt','Kartony'],['Test',8]]),'Packing List');
 const data=XLSX.write(wb,{type:'buffer',bookType:'ods'});
 const read=XLSX.read(data,{type:'buffer'});
 assert.deepEqual(XLSX.utils.sheet_to_json(read.Sheets['Packing List'],{header:1}),[['Produkt','Kartony'],['Test',8]]);
});
