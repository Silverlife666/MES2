import test from 'node:test';
import assert from 'node:assert/strict';
import {shiftTable} from '../src/bobina-shift-table.js';

test('Tabela zmian pokazuje pracowników, status i bezpiecznie koduje dane',()=>{
 const row={key:'a',date:'2026-12-17',shift:'1',machine:'Nowa',people:new Set(['u1']),produced:717,hours:4,down:0,effective:4,rate:179.25,ratio:null,flag:false,defaultHours:false};
 const html=shiftTable([row],{employeeName:()=>'<Kamila>',editable:()=>true,canConfirm:false,counts:new Map()});
 assert.match(html,/17\.12\.2026/);
 assert.match(html,/&lt;Kamila&gt;/);
 assert.match(html,/Ustawiono ręcznie/);
 assert.match(html,/data-edit-shift="0"/);
 assert.doesNotMatch(html,/<Kamila>/);
});

test('Zmiana do sprawdzenia ma przycisk potwierdzenia tylko dla uprawnionych',()=>{
 const row={key:'a',date:'2026-12-17',shift:'1',machine:'Nowa',people:new Set(),produced:1,hours:8,down:0,effective:8,rate:1,ratio:.1,flag:true,defaultHours:true};
 const options={employeeName:x=>x,editable:()=>false,canConfirm:true,counts:new Map()};
 assert.match(shiftTable([row],options),/data-confirm-index="0"/);
 assert.doesNotMatch(shiftTable([row],{...options,canConfirm:false}),/data-confirm-index/);
});
