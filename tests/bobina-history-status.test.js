import test from 'node:test';
import assert from 'node:assert/strict';
import {historyStatuses} from '../src/bobina-history-status.js';

test('Przekazanie bobiny między zmianami i osobna bobina',()=>{
 const base={day:'2026-12-09',order_id:'roll',bobbin:'2',paper:'Czeski',capacity:3000,roll_length:5};
 const rows=[{...base,id:'a',shift:1,produced:166,done:false},
  {...base,id:'b',shift:2,produced:469,done:true},
  {...base,id:'c',bobbin:'1',shift:1,produced:635,done:true},
  {...base,id:'d',bobbin:'3',shift:2,done:false}];
 const status=historyStatuses(rows.reverse());
 assert.equal(status.get('a'),'resumed');
 assert.equal(status.get('b'),'complete');
 assert.equal(status.get('c'),'complete');
 assert.equal(status.get('d'),'open');
});
