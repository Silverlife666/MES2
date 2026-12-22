import test from 'node:test';
import assert from 'node:assert/strict';
import {paperSelect,setPaperValue} from '../../src/bobina-paper-select.js';
test('lista papierów jest unikalna i bezpieczna',()=>{
 const html=paperSelect(['A',' A ','B & C'],{value:'B & C',required:true});
 assert.equal((html.match(/<option /g)||[]).length,2);
 assert.match(html,/value="B &amp; C" selected/);
 assert.match(html,/required/);
});
test('filtr pozwala wybrać wszystkie papiery',()=>{
 assert.match(paperSelect(['A'],{all:true}),/Wszystkie papiery/);
});
test('zachowuje papier historyczny spoza konfiguracji',()=>{
 assert.match(paperSelect(['A'],{value:'Stary'}),/value="Stary" selected/);
 const select={options:[{value:'A'}],add(o){this.options.push(o)}};
 globalThis.Option=class {constructor(text,value){this.value=value}};
 setPaperValue(select,'Stary');
 assert.equal(select.value,'Stary');assert.equal(select.options.length,2);
});
