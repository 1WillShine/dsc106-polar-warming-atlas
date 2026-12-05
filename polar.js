/* The story uses 30° polar-band means. The explorer compares single latitude rows. */
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const scenes = [
    { season:'annual', first:'The north', last:'pulls away.', view:[-29,35], edge:60,
      copy:'In this projection, the far north warms more than twice as much as the world overall. Turn the seasons to see when that gap opens.' },
    { season:'DJF', first:'Winter opens', last:'the gap.', view:[-18,69], edge:60,
      copy:'In December–February, the far north warms about three times as much as the world. The brightest dots cluster around the pole.' },
    { season:'JJA', first:'Summer flips', last:'the order.', view:[15,-61], edge:-60,
      copy:'In June–August, it is winter in the Southern Hemisphere. Now the southern polar band warms more than its northern counterpart.' }
  ];
  const months = { annual:'Annual average', DJF:'December–February', MAM:'March–May', JJA:'June–August', SON:'September–November' };
  const color = d3.scaleLinear().domain([0,2,4,6,8,10]).range(['#657c9f','#8eafb5','#d2a489','#ed8663','#ffae69','#ffe1a0']).interpolate(d3.interpolateLab).clamp(true);
  const delta = n => d3.format('+.2f')(n) + '°C';
  const coord = (n,axis) => Math.abs(n).toFixed(2) + '°' + (axis === 'lat' ? (n < 0 ? 'S' : 'N') : (n < 0 ? 'W' : 'E'));
  const latText = n => d3.format('.3~f')(n) + '°';
  const stepButtons = Array.from(document.querySelectorAll('[data-step]'));
  const state = { step:0, season:'annual', index:55, place:null, inspecting:false };
  let grid, summary, globe, search;
  function cellFor(place) {
    const {latitudes,longitudes} = grid.grid;
    const row = Math.min(latitudes.length-1, Math.max(0, Math.floor((place.latitude+90) / grid.grid.cell_size_degrees.latitude)));
    // The antimeridian shares a single longitude on the periodic model grid.
    const lon = place.longitude === 180 ? -180 : place.longitude;
    const col = Math.min(longitudes.length-1, Math.max(0, Math.floor((lon+180) / grid.grid.cell_size_degrees.longitude)));
    return {row, col, latitude:latitudes[row], longitude:longitudes[col], offset:row*longitudes.length+col};
  }
  function styleSteps(active) {
    stepButtons.forEach((button,i) => button.setAttribute('aria-pressed', String(i === active)));
  }
  function sceneHint() {
    byId('story-hint').textContent = state.inspecting ? 'Choose a season above to return to the guided globe.' :
      'Scroll or use the arrow keys to step through the seasons.';
  }
  function updatePlace() {
    const p = state.place;
    byId('cell-summary').hidden = !p;
    byId('globe-pick').hidden = !p;
    byId('globe-hint').hidden = Boolean(p);
    if (!p) return;
    const cell = p.cell;
    const label = p.name || (coord(cell.latitude,'lat') + ', ' + coord(cell.longitude,'lon'));
    const local = grid.warming[state.season][cell.offset];
    const cols = grid.grid.longitudes.length;
    const stripMean = d3.mean(grid.warming[state.season].slice(cell.row*cols,(cell.row+1)*cols));
    byId('place-season').value = state.season;
    byId('place-name').textContent = [label,p.region].filter(Boolean).join(', ');
    byId('place-reading').textContent = months[state.season] + ' · ' + delta(local) + ' in this model cell, compared with ' + delta(stripMean) + ' around its latitude and ' + delta(summary.global[state.season]) + ' globally.';
    byId('globe-reading').textContent = label + ' · ' + delta(local);
    if (state.inspecting) {
      byId('title-first').textContent = 'Your place,';
      byId('title-last').textContent = 'in focus.';
      byId('scene-deck').textContent = 'The model cell covering ' + label + ' warms by ' + delta(local) + ' for this period. Compare it with other places the same distance from the equator.';
      byId('first-stat-label').textContent = 'Selected model cell';
      byId('north-stat').textContent = delta(local);
      byId('second-stat-label').textContent = 'World average';
      byId('second-stat').textContent = delta(summary.global[state.season]);
      byId('earth-season').textContent = months[state.season];
      styleSteps(-1); sceneHint();
    }
  }
  function pick(place, fromGlobe=false) {
    const cell = cellFor(place);
    const mapSeason = state.inspecting ? state.season : scenes[state.step].season;
    globe.clearArea(); globe.stopSpin();
    state.inspecting = true;
    state.place = {...place,cell};
    if (fromGlobe) {
      state.season = mapSeason;
      search.setPlace({latitude:Number(place.latitude.toFixed(4)),longitude:Number(place.longitude.toFixed(4))});
    }
    updatePlace();
    const surfaceLatitude=byId('spatial-latitude');
    surfaceLatitude.value=cell.row;
    surfaceLatitude.dispatchEvent(new Event('input'));
    globe.update({season:state.season,latitude:cell.latitude,place:cell,view:[cell.longitude,cell.latitude]});
  }
  function setStep(step, initial=false) {
    if (!initial && !state.inspecting && step === state.step) return;
    state.inspecting = false;
    const scene = scenes[step];
    state.step = step;
    state.season = scene.season;
    byId('title-first').textContent = scene.first;
    byId('title-last').textContent = scene.last;
    byId('scene-deck').textContent = scene.copy;
    byId('earth-season').textContent = months[scene.season];
    const north = summary.bands.find(b => b.latitude_min === 60);
    const south = summary.bands.find(b => b.latitude_max === -60);
    byId('first-stat-label').textContent = 'Far north · 60–90°N';
    byId('north-stat').textContent = delta(north.warming[scene.season]);
    byId('second-stat-label').textContent = step === 2 ? 'Far south · 60–90°S' : 'World average';
    byId('second-stat').textContent = delta(step === 2 ? south.warming[scene.season] : summary.global[scene.season]);
    byId('globe-hint').textContent = 'Polar band starts at ' + Math.abs(scene.edge) + '°' + (scene.edge < 0 ? 'S' : 'N') + ' (dashed) · Drag to rotate or select a point.';
    styleSteps(step); sceneHint();
    if (!initial && !reduced.matches) {
      byId('scene-copy').getAnimations().forEach(animation => animation.cancel());
      byId('scene-copy').animate([{opacity:.45,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{duration:310,easing:'ease-out'});
    }
    if (state.place) { state.place=null; search.reset(); }
    globe.update({season:scene.season,latitude:scene.edge,place:null,view:scene.view});
    updatePlace();
  }
  function restoreStory() {
    setStep(state.step, true);
  }
  function storyControls() {
    stepButtons.forEach((button,step) => button.addEventListener('click',()=>setStep(step)));
    // A new gesture advances one scene. Keep native scrolling within a tall scene.
    const bridge = byId('interlude'), chart = byId('compare');
    let lastWheel = -Infinity, lastDirection = 0, landing = null;
    function advance(direction) {
      const mid = bridge.getBoundingClientRect().top, end = chart.getBoundingClientRect().top;
      let current = landing ?? (end <= 4 ? 4 : mid <= 4 ? 3 : state.step);
      if (current === 4 && (direction > 0 || end < -6) && landing === null) return false;
      if (current < 3 && direction < 0 && scrollY > 6 && mid > 4 && landing === null) return false;
      if (current < 3 && direction > 0 && mid > innerHeight+80 && landing === null) return false;
      const next = current + direction;
      if(next<0 || next>4) return false;
      if(next<3) {setStep(next); if(current<3) landing=null;}
      if(current>=3 || next>=3) {
        landing=next;
        clearTimeout(advance.timer);
        const target=next===4 ? chart : next===3 ? bridge : byId('top');
        target.scrollIntoView({block:'start',behavior:reduced.matches?'instant':'smooth'});
        advance.timer=setTimeout(()=>{landing=null;},700);
      }
      return true;
    }
    const editing = el => el.closest('input,select,textarea,[role=listbox],details,.surface-frame');
    let captured=false, wheelReady=0;
    window.addEventListener('wheel',e=>{
      if(editing(e.target)||e.ctrlKey||Math.abs(e.deltaY)<=Math.abs(e.deltaX)) return;
      const now=performance.now(),direction=Math.sign(e.deltaY);
      const fresh=direction!==lastDirection || (now-lastWheel>165 && now>=wheelReady);
      lastWheel=now;lastDirection=direction;
      if(fresh) {
        captured=advance(direction);
        // Do not interpret the delayed tail of a trackpad gesture as a new chapter.
        if(captured) wheelReady=now+(landing!==null && !reduced.matches ? 640 : 170);
      }
      if(captured) e.preventDefault();
    },{passive:false});
    let touch;
    window.addEventListener('touchstart',e=>{
      touch=e.touches.length===1 && !editing(e.target) && !(e.target.closest('canvas') && byId('draw-area').getAttribute('aria-pressed')==='true') ? {x:e.touches[0].clientX,y:e.touches[0].clientY} : null;
    },{passive:true});
    window.addEventListener('touchmove',e=>{
      if(!touch || e.touches.length!==1) return;
      const dy=touch.y-e.touches[0].clientY;
      if(Math.abs(dy)<5 || Math.abs(dy)<Math.abs(touch.x-e.touches[0].clientX)) return;
      if(!touch.done){touch.done=true;touch.captured=advance(Math.sign(dy));}
      if(touch.captured && e.cancelable)e.preventDefault();
    },{passive:false});
    window.addEventListener('keydown',e=>{
      if(editing(e.target)||e.target.closest('button,canvas,a')||e.altKey||e.metaKey||e.ctrlKey)return;
      const direction={ArrowDown:1,PageDown:1,ArrowUp:-1,PageUp:-1}[e.key];
      if(direction && !e.repeat && advance(direction))e.preventDefault();
    });
    const spin = byId('spin');
    function showSpin(active) {
      spin.textContent = active ? 'Ⅱ' : '▷';
      spin.setAttribute('aria-label', active ? 'Pause rotation' : 'Start rotation');
      spin.title = spin.getAttribute('aria-label');
    }
    globe.onSpin(showSpin);
    spin.addEventListener('click',()=>globe.toggleSpin());
    byId('globe').addEventListener('wheel',e=>{
      if(!e.shiftKey || e.ctrlKey)return;
      e.preventDefault();e.stopPropagation();
      const delta=(e.deltaY||e.deltaX)*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1);
      globe.zoom(Math.exp(-Math.max(-300,Math.min(300,delta))*.002));
    },{passive:false});
    byId('zoom-in').addEventListener('click',()=>globe.zoom(1.35));
    byId('zoom-out').addEventListener('click',()=>globe.zoom(1/1.35));
  }
  async function initialize() {
    const worldFiles = await Promise.all(['warming-grid','latitude-bands','atlas-boundaries'].map(name => d3.json('data/'+name+'.json')));
    [grid,summary] = worldFiles;
    const world = worldFiles[2];
    byId('colorbar').style.background = 'linear-gradient(90deg,'+d3.range(0,10.01,.25).map(n => color(n)).join(',')+')';
    globe = window.createPolarGlobe({host:byId('globe'), grid, countries:world.countries,land:world.land,color,onPick:place=>pick(place,true),onArea:result=>{
      const output=byId('area-reading');
      output.hidden=!result;byId('clear-area').hidden=!result;
      output.textContent=result ? result.hint || (months[result.season]+' · '+delta(result.mean)+' area-weighted average · '+result.count.toLocaleString()+' cell centers') : '';
    }});
    d3.json('data/latitude-surface.json').then(window.createSpatialChart).catch(()=>{byId('warming-3d').textContent='Surface data could not load. Reload to try again.';});
    search = window.initializeLocationSearch(byId('location-search'),place=>{state.season=state.inspecting ? state.season : scenes[state.step].season;pick(place);});

    for (const id of ['place-season']) {
      byId(id).addEventListener('change',event=>{
        state.season = event.target.value;
        updatePlace();
        if(state.inspecting) globe.update({season:state.season});
      });
    }
    byId('clear-place').addEventListener('click',restoreStory);
    byId('clear-area').addEventListener('click',()=>globe.clearArea());
    byId('left-turn').addEventListener('click',()=>globe.turn(-30));
    byId('right-turn').addEventListener('click',()=>globe.turn(30));
    setStep(0,true);storyControls();
    // Direct hash links should land correctly after the charts acquire their final height.
    if (location.hash === '#methods') byId('methods').open = true;
    document.querySelector('nav a[href="#methods"]').addEventListener('click',()=>{byId('methods').open=true;});
    if (location.hash === '#compare' || location.hash === '#local-explore' || location.hash === '#methods') document.getElementById(location.hash.slice(1)).scrollIntoView();
  }
  initialize().catch(error => {
    console.error(error);
    byId('load-error').hidden=false;
    byId('load-error').textContent='The atlas could not load its local data. Reload the page to try again.';
  });
})();
