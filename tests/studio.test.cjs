const assert=require('node:assert/strict');
const core=require('../js/studio-core.js');
const imported=core.parse('```json\n{"title":"A , ] string", "scenes":[{"text":"One two three.","visual":"valve","custom":true,},],"extra":42,}\n```');
assert.equal(imported.title,'A , ] string');assert.equal(imported.extra,42);
const plan=core.beats(imported);assert(plan.scenes[0].visual_beats.length>1);assert.equal(plan.scenes[0].custom,true);
plan.scenes[0].visual_beats[0].candidates=[{id:'test'}];assert(!core.compact(plan).scenes[0].visual_beats[0].candidates);
assert.equal(core.state({status:'failed',youtube:{id:'abc'}},false,null),'done');
assert.equal(core.state({status:'failed'},true,null),'done');
assert.equal(core.state({status:'rendering'},false,{status:'completed',conclusion:'failure'}),'failed');
assert.equal(core.state({status:'cancelled'},false,null),'failed');
assert.equal(core.estimate({scenes:[{visual_beats:[{generate:'video',duration:10},{generate:'image',reference_url:'https://example.org/a.png'}]}]}),.78);
assert.throws(()=>core.parse('{"scenes": [ bad ]}'));

// autoApprove: mechanical gate only — never a judgment call on whether the script is good.
const goodScript={title:'A fine title',hook:'BOLD HOOK',hashtags:['#a','#b'],
  scenes:Array.from({length:4},(_,i)=>({text:`Scene ${i} has plenty of real narration words in it to count towards the target word range right here in this sentence.`,visual:`query ${i}`}))};
{const r=core.autoApprove(goodScript);assert.equal(r.ok,true,r.reasons.join('; '));}
{const r=core.autoApprove({title:'',hook:'',scenes:[{text:'short',visual:''}],hashtags:[]});
 assert.equal(r.ok,false);
 assert(r.reasons.some(x=>/title/i.test(x)));
 assert(r.reasons.some(x=>/hook/i.test(x)));
 assert(r.reasons.some(x=>/visual/i.test(x)));
 assert(r.reasons.some(x=>/hashtag/i.test(x)));}
{const longHook=core.autoApprove({...goodScript,hook:'This hook has way more than six words in it'});
 assert.equal(longHook.ok,false);assert(longHook.reasons.some(x=>/hook/i.test(x)));}
console.log('PASS: imports, metadata, planning, cost estimate, state reconciliation, auto-approve gate');
assert.equal(core.state({status:'review'},false,null),'review');
assert.equal(core.state({status:'writing'},false,null),'rendering');
console.log('PASS: review + writing job states');
