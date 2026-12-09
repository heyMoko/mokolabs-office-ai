import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

test('CSV preflight flags internal duplicates and malformed rows without sending invitations',async()=>{
  const html=await readFile('index.html','utf8');
  const start=html.indexOf('function analyzeEmployeeCsvRows(){');
  const end=html.indexOf('\nfunction updateEmployeeCsvReviewSummary()',start);
  assert.notEqual(start,-1,'CSV validation function exists in the UI');
  assert.ok(end>start,'CSV validation function has a clear boundary');
  const source=html.slice(start,end);
  const csv=(await readFile('deployment/evaluations/employee-import-cases.csv','utf8')).replace(/^\uFEFF/,'').trim().split(/\r?\n/).slice(1).map(line=>line.split(','));
  const employeeCsvRows=csv.map(([name,email,department,position],index)=>({line:index+2,name,email,department,position,validationErrors:[],duplicate:false,state:'ready',error:''}));
  const context={
    employeeCsvRows,
    employeeCsvOrgProposals:[],
    userDirectory:[],
    organization:{departments:[{name:'영업팀',positions:['사원']}]}
  };
  vm.runInNewContext(source+'\nanalyzeEmployeeCsvRows();',context,{timeout:1000});
  const rows=context.employeeCsvRows;
  assert.equal(rows.length,8);
  assert.deepEqual(rows.map(row=>row.duplicate),[false,false,false,true,false,false,false,false]);
  assert.deepEqual(rows.map(row=>row.validationErrors.length>0),[false,false,false,false,true,true,true,false]);
  assert.equal(rows.filter(row=>!row.duplicate&&!row.validationErrors.length).length,4);
  assert.deepEqual(JSON.parse(JSON.stringify(context.employeeCsvOrgProposals.map(p=>[p.kind,p.department,p.position||'']))),[
    ['department','인사팀',''],['position','인사팀','과장'],
    ['department','재무팀',''],['position','재무팀','차장'],
    ['position','영업팀','주임']
  ]);
});
