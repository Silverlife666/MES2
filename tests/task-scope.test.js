import test from 'node:test';
import assert from 'node:assert/strict';
import {scopedTasks,canSeeAll} from '../src/task-scope.js';
const rows=['Dariusz','Kasia','Katarzyna',' JULIA ','julia@emburn.pl',''].map(employee=>({employee}));
test('widok osobisty łączy imię i adres, bez pustych przypisań',()=>{
 assert.deepEqual(scopedTasks(rows,{email:'Julia@emburn.pl',role:'operator'},'Julia'),rows.slice(3,5));
 assert.deepEqual(scopedTasks(rows,{email:'info@emburn.pl',role:'owner'},'Dariusz'),rows.slice(0,1));
 assert.deepEqual(scopedTasks(rows,{email:'kasia@emburn.pl',role:'owner'},'Kasia'),rows.slice(1,3));
 assert.deepEqual(scopedTasks(rows,null),[]);
});
test('operator nie może wymusić widoku zespołu zapamiętaną preferencją',()=>{
 globalThis.localStorage={getItem:()=> 'all'};
 try{
 for(const role of ['owner','admin'])assert.equal(scopedTasks(rows,{role,email:'a@b.pl'}),rows);
 const operator={role:'operator',email:'julia@emburn.pl'};
 assert.equal(canSeeAll(operator),false);
 assert.deepEqual(scopedTasks(rows,operator,'Julia'),rows.slice(3,5));
 }finally{delete globalThis.localStorage}
});
