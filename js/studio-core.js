/* Pure schema helpers shared by UI and offline tests. */
(function(root){
  'use strict';
  const clamp=(v,d=0,min=0,max=1)=>Number.isFinite(Number(v))?Math.max(min,Math.min(max,Number(v))):d;
  // Must stay in step with SHOT_SECONDS in pipeline/visual_plan.py. The hub plans the beats
  // and the pipeline honours whatever it is sent, so a shorter value here means more shots
  // competing for the one search query a scene has, and shots that cannot be filled.
  const SHOT_SECONDS=4;
  // Shot-card labels: clause boundaries, not blind word slices (see narration_slices in
  // pipeline/visual_plan.py). Written without lookbehind so older phone browsers are fine.
  function narrationSlices(text,count){
    const parts=(String(text).match(/[^.!?,;:]+[.!?,;:]*/g)||[]).map(p=>p.trim()).filter(Boolean);
    const units=parts.length>=count?parts:String(text).split(/\s+/);
    return Array.from({length:count},(_,j)=>units.slice(Math.round(j*units.length/count),Math.round((j+1)*units.length/count)).join(' ').trim());
  }
  function beats(script){
    const total=script.scenes.reduce((n,s)=>n+s.text.split(/\s+/).length,0)||1;
    script.scenes.forEach((s,i)=>{
      if(!s.visual_beats?.length){
        const duration=(script.target_seconds||60)*s.text.split(/\s+/).length/total;
        const count=Math.max(1,Math.min(12,Math.round(duration/SHOT_SECONDS)));
        s.visual_beats=Array.from({length:count},()=>({visual:s.visual,duration:duration/count,motion:'auto',focal_point:{x:.5,y:.5},locked:false}));
      }
      const labels=narrationSlices(s.text,s.visual_beats.length);
      s.visual_beats.forEach((b,j)=>{b.id=`s${i+1}-b${j+1}`;b.visual||=s.visual;b.duration=clamp(b.duration,SHOT_SECONDS,.5,15);b.narration??=labels[j];});
    });return script;
  }
  function estimate(script){return Math.round(script.scenes.flatMap(s=>s.visual_beats||[]).reduce((n,b)=>n+(b.locked?0:b.generate==='image'?((b.reference_url||b.reference_id)? .08 : .02):b.generate==='video'?(b.duration>5? .70 : .35):0),0)*100)/100;}
  function compact(script){
    const copy=JSON.parse(JSON.stringify(script));delete copy.resolved_shots;
    copy.scenes.forEach(s=>(s.visual_beats||[]).forEach(b=>{delete b.candidates;}));return copy;
  }
  function parse(text){
    text=String(text).replace(/[\u200B-\u200F\uFEFF]/g,'').trim().replace(/^```(?:json)?\s*|\s*```$/g,'');
    const a=text.indexOf('{'),z=text.lastIndexOf('}');if(a>=0&&z>a)text=text.slice(a,z+1);
    // Remove only commas outside JSON strings. Never eval or rewrite narration.
    let out='',quoted=false,escaped=false;
    for(let i=0;i<text.length;i++){
      const c=text[i];if(!quoted&&c===','&&/^\s*[}\]]/.test(text.slice(i+1)))continue;
      out+=c;if(quoted){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c==='"')quoted=false;}else if(c==='"')quoted=true;
    }return JSON.parse(out);
  }
  function state(status,hasVideo,run){
    if(status?.youtube||hasVideo||status?.status==='done')return 'done';
    if(['failed','cancelled'].includes(status?.status))return 'failed';
    if(status?.status==='review')return 'review';
    if(run?.status==='completed'&&run.conclusion!=='success')return 'failed';
    if(status?.status)return 'rendering';return null;
  }
  function applyCast(script){
    beats(script);script.cast_errors=[];
    const cast=Array.isArray(script.cast)?script.cast:[];
    const words=s=>' '+String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()+' ';
    for(const scene of script.scenes)for(const b of scene.visual_beats){
      if(b.auto_reference_id){if(b.reference_id===b.auto_reference_id){delete b.reference_id;delete b.reference_asset;delete b.reference_url;}delete b.auto_reference_id;}
      if(b.auto_generate){delete b.generate;delete b.auto_generate;}
      delete b.cast_direction;delete b.cast_required;
      if(!cast.length||script.production_mode==='stock'||b.locked)continue;
      const explicit=b.cast_ids??scene.cast_ids;
      const find=text=>cast.filter(c=>[c.name,...(c.aliases||[])].some(n=>n&&words(text).includes(words(n))));
      const shotMatches=find([b.image_prompt,b.visual].filter(Boolean).join(' '));
      const matches=shotMatches.length?shotMatches:find(scene.text);
      const ids=Array.isArray(explicit)?explicit:matches.length?matches.map(c=>c.id):script.cast_default_id?[script.cast_default_id]:[];
      const members=ids.map(id=>cast.find(c=>c.id===id));
      if(members.some(c=>!c)){script.cast_errors.push(`${b.id}: a selected character is missing from the cast.`);continue;}
      if(!members.length){b.cast_required=true;b.cast_direction='Create one illustrated environment or object shot matching the story. No recurring characters, no reference sheet, no collage, no text.';if(!b.generate){b.generate='image';b.auto_generate=true;}continue;}
      if(members.length>1&&!b.reference_id&&!b.reference_url){script.cast_errors.push(`${b.id}: choose a combined reference for ${members.map(c=>c.name).join(' and ')}, or split them into separate shots.`);continue;}
      if(!b.reference_id&&!b.reference_url){b.reference_id=members[0].id;b.auto_reference_id=b.reference_id;}
      b.cast_required=true;
      b.cast_direction='Use the reference only for character identity. Create ONE complete scene, never a reference sheet or collage. Preserve face, clothing, colors and proportions. Cast: '+members.map(c=>`${c.name}: ${c.description||'match the reference'}`).join('; ')+'. No text or captions in the image.';
      if(!b.generate){b.generate='image';b.auto_generate=true;}
    }return script;
  }
  function castPrompt(config){return config?.cast?.length?'\nSelected cast: '+JSON.stringify(config.cast)+'. For every visual beat set cast_ids to the array of character IDs visible in that shot; use [] for scenery or objects only. Describe their action and environment in image_prompt. Use separate shots for different characters unless a combined reference is available. Preserve character appearance. Default viewpoint character: '+(config.cast_default_id||'none')+'.':'';}
  // Mechanical, structural gate only — never a judgment call on whether the script is GOOD.
  // Mirrored (duplicated on purpose, keep thresholds in sync) by cloud/auto_review.py for the
  // scheduled batch-write workflow, since that step runs in Python, not the browser.
  function autoApprove(script,opts={}){
    const minW=opts.minW||70,maxW=opts.maxW||220,minScenes=opts.minScenes||3,maxScenes=opts.maxScenes||14,maxHookWords=opts.maxHookWords||6;
    const reasons=[];
    const scenes=Array.isArray(script.scenes)?script.scenes:[];
    const words=scenes.reduce((n,s)=>n+(String(s.text||'').trim()?String(s.text).trim().split(/\s+/).length:0),0);
    if(!scenes.length)reasons.push('No scenes.');
    if(scenes.length&&scenes.length<minScenes)reasons.push(`Only ${scenes.length} scene${scenes.length===1?'':'s'} — usually wants at least ${minScenes}.`);
    if(scenes.length>maxScenes)reasons.push(`${scenes.length} scenes is more than the usual ${maxScenes} max.`);
    if(words<minW)reasons.push(`${words} words is short of the ${minW}-${maxW} target range.`);
    if(words>maxW)reasons.push(`${words} words runs over the ${minW}-${maxW} target range.`);
    if(!String(script.title||'').trim())reasons.push('Missing title.');
    if(!String(script.hook||'').trim())reasons.push('Missing on-screen hook.');
    else if(String(script.hook).trim().split(/\s+/).length>maxHookWords)reasons.push(`On-screen hook is longer than ${maxHookWords} words.`);
    scenes.forEach((s,i)=>{
      if(!String(s.text||'').trim())reasons.push(`Scene ${i+1} has no narration.`);
      if(!String(s.visual||'').trim())reasons.push(`Scene ${i+1} has no visual search query.`);
    });
    if(!Array.isArray(script.hashtags)||!script.hashtags.length)reasons.push('No hashtags.');
    const blob=JSON.stringify([script.title,script.hook,...scenes.map(s=>s.text)]).toLowerCase();
    for(const bad of['{theme}','{{','undefined','[object object]','todo:','lorem ipsum'])
      if(blob.includes(bad))reasons.push(`A template artifact ("${bad}") slipped into the text.`);
    return{ok:reasons.length===0,reasons};
  }
  const api={beats,estimate,compact,parse,state,clamp,applyCast,castPrompt,autoApprove};root.StudioCore=api;
  if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
