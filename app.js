'use strict';
const $ = id => document.getElementById(id);
const drawing = new FlyDrawing($('fly'));
let previewBody = new FlyBody();
let current = { body: previewBody.snapshot(), brain: {timeMs:0}, events:[] };
let worker, paused=false, ready=false, contactOn=false, trialSeed=1;
let frames=[], renderTimes=[], lastFrame=0, workerSamples=[], rasterEvents=[];
let displayedCounts=[0,0,0], rateDuration=0;
let framesSinceRaster=0;

function experimentWorker(FlyBrain, FlyBody) {
  let brain, body, paused=false, lastWall=0, credit=0, sequence=0, raster=[], config, seed;
  let computeMs=0, stepsSinceReport=0, reportedAt=0;
  let watch;
  function report() {
    const snap=brain.snapshot();
    const m=config.groups.mn9;
    postMessage({type:'state',sequence:sequence++,brain:snap,body:body.snapshot(),events:raster,
      mn9:m.map(i=>({index:i,spikes:brain.counts[i],voltage:brain.voltage(i)})),computeMs,steps:stepsSinceReport,seed,
      memoryBytes:config.buffer.byteLength + brain.size * 65,paused});
    raster=[];computeMs=0;stepsSinceReport=0;reportedAt=brain.tick;
  }
  function initialize(newSeed) {
    seed=newSeed;
    const {meta,buffer}=config, n=meta.neuronCount,m=meta.edgeCount,o=meta.byteOffsets;
    brain=new FlyBrain({offsets:new Uint32Array(buffer,o.offsets,n+1),targets:new Uint32Array(buffer,o.targets,m),
      weights:new Int16Array(buffer,o.weights,m),ids:new BigUint64Array(buffer,o.ids,n),
      groups:{sweet:meta.groups.sweet,bitter:meta.groups.bitter,mn9:meta.groups.mn9,roundup:meta.groups.roundup}},seed);
    body=new FlyBody();watch=new Int16Array(n).fill(-1);
    for(let k=0;k<21;k++){watch[meta.groups.sweet[k]]=k;watch[meta.groups.bitter[k]]=21+k;}
    watch[meta.groups.mn9[0]]=42;watch[meta.groups.mn9[1]]=43;
    raster=[];credit=0;computeMs=0;stepsSinceReport=0;reportedAt=0;lastWall=performance.now();
    config.groups=meta.groups;report();
  }
  onmessage = e => {
    const a=e.data;
    if(a.type==='init'){config=a;initialize(a.seed);postMessage({type:'ready'});setTimeout(run,8);return;}
    if(!brain)return;
    if(a.type==='drop')body.drop={...body.drop,x:a.x,y:a.y};
    if(a.type==='controls'){
      body.bitter=a.bitter;body.blockTaste=a.taste;
      brain.setClamped('mn9',a.motor);
    }
    if(a.type==='pause'){paused=a.value;lastWall=performance.now();credit=0;report();}
    if(a.type==='reset'){initialize(a.seed);}
  };
  function run() {
    const now=performance.now();credit+=paused?0:Math.min(100,now-lastWall);lastWall=now;
    if(!paused){
      const start=performance.now();let count=0;
      // Bounded batches keep interaction responsive even on a slower machine.
      const target=Math.min(1000,Math.floor(credit*10));
      for(let k=0;k<target;k++){
        if(k%100===0&&performance.now()-start>10)break;
        brain.setRates(...body.sensoryRates());
        const spikes=brain.step();let motor=0;
        for(const i of spikes){const row=watch[i];if(row>=0)raster.push([(brain.tick-1)*.1,row]);if(row>=42)motor++;}
        body.step(.1,motor);count++;
      }
      computeMs+=performance.now()-start;stepsSinceReport+=count;credit-=count*.1;
      // Discard excessive wall-time debt, never skip or alter neural steps.
      credit=Math.min(credit,100);
      if(brain.tick-reportedAt>=330)report();
    }
    setTimeout(run,8);
  }
}

const localFile = location.protocol === 'file:';
const dropLabel = 'A held fruit fly and a sugar drop beside its mouth.';
const fileHelp = localFile
  ? 'Extract the complete ZIP and reopen index.html.'
  : 'Check your connection and try again.';

function readNetwork() {
  // A classic script also works when index.html is opened without an HTTP server.
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'data/connectome.js';
    script.onload = () => {
      script.remove();
      const data = globalThis.FlyData;
      delete globalThis.FlyData;
      if (data?.meta && data.base64) resolve(data);
      else reject(new Error('Missing network data.'));
    };
    script.onerror = () => {
      script.remove();
      reject(new Error('The network file could not load.'));
    };
    document.head.append(script);
  });
}

async function startExperiment() {
  if ($('start').hidden) return;
  $('start').hidden = true;
  $('loading').classList.remove('error');
  if (!globalThis.DecompressionStream || !globalThis.Worker) {
    showFailure('This experiment needs a current browser with gzip decoding and web workers.', false);
    return;
  }
  $('loading').textContent = localFile ? 'Reading the local network…' : 'Loading 61 MB of neural data…';
  try {
    const data = await readNetwork();
    $('loading').textContent = 'Unpacking and checking the network…';
    const buffer = await unpackNetwork(data);
    const {meta} = data;
    $('loading').textContent = 'Starting the simulation…';
    const source = `(${experimentWorker.toString()})(${FlyBrain.toString()},${FlyBody.toString()});`;
    const url = URL.createObjectURL(new Blob([source], {type: 'text/javascript'}));
    try { worker = new Worker(url); }
    finally { URL.revokeObjectURL(url); }
    worker.onerror = () => showFailure('The simulation stopped. Try loading the experiment again.');
    worker.onmessage = receive;
    trialSeed = crypto.getRandomValues(new Uint32Array(1))[0];
    worker.postMessage({type: 'init', buffer, meta, seed: trialSeed}, [buffer]);
    if (document.hidden) worker.postMessage({type: 'pause', value: true});
    $('cells').replaceChildren(...meta.groups.mn9.map((index, i) => {
      const span = document.createElement('span');
      span.textContent = `MN9 ${i + 1} · ${meta.neurons[index].id}`;
      return span;
    }));
  } catch (error) {
    console.error(error);
    showFailure(`The network could not be loaded or verified. ${fileHelp}`);
  }
}

function receive(e) {
  const m=e.data;
  if(m.type==='ready'){
    ready = true;
    $('intro').hidden = true;
    $('loading').textContent = '';
    $('experiment').hidden = $('pause').hidden = false;
    fly.tabIndex = 0;
    fly.setAttribute('aria-label', dropLabel + ' Use the arrow keys to move the drop or Enter to touch the mouth.');
    document.body.dataset.ready = 'true';
    if (!localFile && document.activeElement === document.body) $('touch').focus({preventScroll: true});
    repaint();
    return;
  }
  if(m.type!=='state')return;
  if(m.brain.timeMs<current.brain.timeMs){
    rasterEvents=[];displayedCounts=[0,0,0];rateDuration=0;
    $('motor-rate').textContent='0 · 0 Hz';$('network-rate').textContent='0 / s';
  }
  current=m;contactOn=m.body.contact;
  rasterEvents.push(...m.events);const cutoff=m.brain.timeMs-2000;
  let first=0;while(first<rasterEvents.length&&rasterEvents[first][0]<cutoff)first++;
  if(first)rasterEvents.splice(0,first);
  workerSamples.push({computeMs:m.computeMs,simMs:m.steps*.1});if(workerSamples.length>600)workerSamples.shift();
  for(const [t,row]of m.events){if(row===42)displayedCounts[0]++;if(row===43)displayedCounts[1]++;}
  displayedCounts[2]+=m.brain.windowSpikes;
  rateDuration+=m.brain.windowMs;
  if(rateDuration>=250){
    const factor=1000/rateDuration;
    $('motor-rate').textContent=`${Math.round(displayedCounts[0]*factor)} · ${Math.round(displayedCounts[1]*factor)} Hz`;
    $('network-rate').textContent=`${Math.round(displayedCounts[2]*factor).toLocaleString()} / s`;
    displayedCounts=[0,0,0];rateDuration=0;
  }
  $('input-rate').textContent=m.body.rates[1]?`${m.body.rates[0]} + ${m.body.rates[1]} Hz`:`${m.body.rates[0]} Hz`;
  $('angle').textContent=`${Math.round(m.body.joints.angle)}°`;
  updateInstruction();
  if (paused) repaint();
  document.body.dataset.contact=String(m.body.contact);
  document.body.dataset.extension=String(m.body.extension);
  document.body.dataset.timeMs=String(m.brain.timeMs);
  document.body.dataset.totalSpikes=String(m.brain.totalSpikes);
  document.body.dataset.mn9=m.mn9.map(x=>x.spikes).join(',');
  document.body.dataset.seed=String(m.seed);
}
function showFailure(message, retry = true) {
  ready = false;
  worker?.terminate();
  worker = undefined;
  document.body.dataset.ready = 'false';
  $('fly').removeAttribute('tabindex');
  $('fly').setAttribute('aria-label', dropLabel);
  $('loading').classList.add('error');
  $('loading').textContent = message;
  $('experiment').hidden = $('pause').hidden = true;
  $('intro').hidden = false;
  $('start').hidden = !retry;
  $('load').hidden = !retry;
  $('load').textContent = localFile ? 'Try again' : 'Try again (61 MB)';
  paused = false;
  $('pause').textContent = 'Pause';
  for (const id of ['bitter', 'taste', 'motor']) $(id).checked = false;
}

function sendDrop(x, y) {
  x = Math.max(-160, Math.min(205, x));
  y = Math.max(-90, Math.min(125, y));
  previewBody.drop = {...previewBody.drop, x, y};
  current.body.drop = {...previewBody.drop};
  worker.postMessage({type: 'drop', x, y});
  repaint();
}

function updateInstruction() {
  let text = 'Drag the drop to the mouth or choose “Touch mouth”.';
  if (paused) text = 'Paused. Resume to see the effect of your changes.';
  else if (contactOn) {
    if ($('taste').checked) text = 'Taste input is blocked. Watch the remaining activity decay.';
    else if ($('motor').checked) text = 'MN9 is silent. Compare the taste input and joint angle.';
    else if ($('bitter').checked) text = 'Switch off “Add bitter” to compare MN9 activity.';
    else text = 'Choose “Add bitter” and watch the two MN9 firing rates.';
  }
  if ($('instruction').textContent !== text) $('instruction').textContent = text;
}

function controls() {
  worker.postMessage({type:'controls',bitter:$('bitter').checked,taste:$('taste').checked,motor:$('motor').checked});
  updateInstruction();
}
for (const id of ['bitter','taste','motor']) $(id).onchange = controls;
$('touch').onclick = () => sendDrop(105,23);
$('pause').onclick = () => {
  paused = !paused;
  $('pause').textContent = paused ? 'Resume' : 'Pause';
  worker.postMessage({type:'pause',value:paused});
  updateInstruction();
  repaint();
};
$('reset').onclick = () => {
  for (const id of ['bitter','taste','motor']) $(id).checked=false;
  trialSeed=crypto.getRandomValues(new Uint32Array(1))[0];
  worker.postMessage({type:'reset',seed:trialSeed});
  rasterEvents=[];previewBody=new FlyBody();
};
document.addEventListener('visibilitychange',()=>worker?.postMessage({type:'pause',value:document.hidden||paused}));

const fly = $('fly');
function pointerPosition(event) {
  const rect = fly.getBoundingClientRect();
  return drawing.point(event.clientX - rect.left, event.clientY - rect.top);
}
fly.addEventListener('pointerdown', event => {
  if (!ready || !event.isPrimary || event.button !== 0) return;
  const point = pointerPosition(event);
  const drop = current.body.drop;
  fly.setPointerCapture(event.pointerId);
  // A single click or tap also moves the drop without a dragging gesture.
  if (Math.hypot(point.x - drop.x, point.y - drop.y) > drop.radius) sendDrop(point.x, point.y);
});
fly.addEventListener('pointermove', event => {
  if (!ready || !event.isPrimary || !fly.hasPointerCapture(event.pointerId)) return;
  const point = pointerPosition(event);
  sendDrop(point.x, point.y);
});
fly.addEventListener('keydown', e => {
  if (!ready) return;
  if (e.key === 'Enter') { e.preventDefault(); sendDrop(105,23); return; }
  const d={ArrowLeft:[-4,0],ArrowRight:[4,0],ArrowUp:[0,-4],ArrowDown:[0,4]}[e.key];
  if (d) { e.preventDefault(); sendDrop(current.body.drop.x+d[0], current.body.drop.y+d[1]); }
});
function drawRaster() {
  const canvas=$('raster'),r=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);
  if(canvas.width!==Math.round(r.width*dpr)){canvas.width=Math.round(r.width*dpr);canvas.height=150*dpr;}
  const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,r.width,150);
  const left=104,span=r.width-left-8,now=current.brain.timeMs;
  c.font='11px -apple-system,sans-serif';c.fillStyle='#676459';
  const rows=[['Sugar · 21 cells',25],['Bitter · 21 cells',62],['MN9 1',98],['MN9 2',120]];
  for(const [label,y]of rows){c.fillText(label,0,y);c.strokeStyle='#e2dfd5';c.beginPath();c.moveTo(left,y);c.lineTo(r.width,y);c.stroke();}
  const counts = [0, 0, 0, 0];
  for(const [t,row]of rasterEvents){const x=left+(t-now+2000)/2000*span;let y;
    counts[row < 21 ? 0 : row < 42 ? 1 : row - 40]++;
    if(row<21)y=12+row*1.25;else if(row<42)y=49+(row-21)*1.25;else y=row===42?92:114;
    c.fillStyle=row<21?'#6f765a':row<42?'#8e7964':'#914535';c.fillRect(x,y,.9,row<42?1.3:9);
  }
  const description = `Simulated spikes over the last two seconds. Sugar ${counts[0]}, bitter ${counts[1]}, first MN9 ${counts[2]}, second MN9 ${counts[3]}.`;
  if (canvas.getAttribute('aria-label') !== description) canvas.setAttribute('aria-label', description);
  c.fillStyle='#635f55';c.fillText('−2 s',left,146);c.textAlign='right';c.fillText('now',r.width,146);c.textAlign='left';
  const quant=(arr,q)=>{const a=[...arr].sort((a,b)=>a-b);return a[Math.floor((a.length-1)*q)]||0;};
  const work=workerSamples.filter(x=>x.simMs>0);
  const ratio=work.reduce((a,x)=>a+x.computeMs,0)/Math.max(1,work.reduce((a,x)=>a+x.simMs,0));
  const memory=current.memoryBytes?`${(current.memoryBytes/1048576).toFixed(1)} MiB network + state (estimate)`:'loading';
  $('performance').textContent=`${(current.brain.timeMs/1000).toFixed(1)} s simulated · seed ${trialSeed} · frame p95 ${quant(frames,.95).toFixed(1)} ms · drawing p95 ${quant(renderTimes,.95).toFixed(2)} ms · neural + body compute ${(ratio*100).toFixed(1)}% of simulated time · ${memory}`;
}
let frameRequest;
function repaint() {
  if (frameRequest === undefined) frameRequest = requestAnimationFrame(frame);
}
function frame(t) {
  frameRequest = undefined;
  if (lastFrame && t-lastFrame < 250) { frames.push(t-lastFrame); if (frames.length > 600) frames.shift(); }
  lastFrame = t;
  const start = performance.now();
  drawing.draw(current.body, contactOn);
  if (!ready) return;
  renderTimes.push(performance.now()-start);
  if (renderTimes.length > 600) renderTimes.shift();
  if ($('inspect').open && (paused || ++framesSinceRaster % 3 === 0)) drawRaster();
  if (!paused) repaint();
}
new ResizeObserver(() => { drawing.resize(); repaint(); }).observe($('stage'));
$('inspect').addEventListener('toggle', repaint);
$('load').onclick = startExperiment;
repaint();
if (localFile) startExperiment();
else $('load').hidden = false;
