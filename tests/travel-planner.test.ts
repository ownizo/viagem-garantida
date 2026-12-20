import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calculateBudget, checkSchengen} from '../src/lib/travel-planner.ts';
test('budget separates group bookings, per-person daily costs, exchange and reserve',()=>{
 const b=calculateBudget({travelers:2,days:10,nights:9,flights:4000,hotelPerNight:100,dailyPerPerson:25,activities:100,insurance:500,otherBRL:200,exchangeRate:5,exchangeMarkup:4,reservePercent:10});
 assert.equal(b.foreign,1500);assert.equal(b.converted,7800);assert.equal(b.reserve,1250);assert.equal(b.total,13750);assert.equal(b.perPerson,6875);
});
test('bad budget rejected',()=>assert.throws(()=>calculateBudget({travelers:0,days:10,nights:9,flights:0,hotelPerNight:0,dailyPerPerson:0,activities:0,insurance:0,otherBRL:0,exchangeRate:1,exchangeMarkup:0,reservePercent:0})));
test('90 days accepted and day 91 reported',()=>{
 assert.equal(checkSchengen([],{entry:'2027-01-01',exit:'2027-03-31'}).firstExcess,null);
 assert.equal(checkSchengen([],{entry:'2027-01-01',exit:'2027-04-01'}).firstExcess,'2027-04-01');
});
test('previous days age out of rolling window and overlaps count once',()=>{
 const prior=[{entry:'2026-07-06',exit:'2026-10-03'},{entry:'2026-09-01',exit:'2026-09-30'}];
 const r=checkSchengen(prior,{entry:'2027-01-02',exit:'2027-01-05'});
 assert.equal(r.usedOnEntry,89);assert.equal(r.peak,90);assert.equal(r.firstExcess,null);
});
test('recent previous stay makes new stay exceed limit',()=>{
 const r=checkSchengen([{entry:'2027-01-01',exit:'2027-02-28'}],{entry:'2027-03-01',exit:'2027-04-01'});
 assert.equal(r.firstExcess,'2027-04-01');
});
test('reversed and invalid dates rejected',()=>{
 assert.throws(()=>checkSchengen([],{entry:'2027-02-30',exit:'2027-03-04'}));
 assert.throws(()=>checkSchengen([],{entry:'2027-03-05',exit:'2027-03-04'}));
});
