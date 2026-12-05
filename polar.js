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
  let surfacePaths, yearOffsets, profiles;
  const line=d3.line().digits(1);
  let flight, entrances=[];
  function cancelMotion() {
    if(flight){flight.interrupt().remove();flight=null;}
    entrances.forEach(animation=>animation.cancel());
    entrances=[];
  }
  reduced.addEventListener('change',cancelMotion);
  function reveal(node,direction,delay=0) {
    if(reduced.matches)return;
    entrances.push(node.animate([
      {opacity:0,transform:'translateY('+direction*21+'px)',clipPath:direction>0?'inset(0 0 95% 0)':'inset(95% 0 0 0)'},
      {opacity:1,transform:'none',clipPath:'inset(0)'}
    ],{duration:480,delay,fill:'backwards',easing:'cubic-bezier(.18,.75,.22,1)'}));
  }
  function prepareRidges(data) {
    surfacePaths=window.createSpatialChart(data);
    yearOffsets=d3.range(0,data.years.length,5);
    profiles=yearOffsets.map((row,i)=>data.warming[row].map((v,j)=>[
      1000*j/(data.latitude.length-1),185-i*4-v*8
    ]));
    d3.select('#ridge-etching').selectAll('path').data(profiles).join('path')
      .attr('d',line).attr('stroke',(_,i)=>d3.interpolateRgb('#73999d','#fac49a')(i/(profiles.length-1)));
  }
  let bandGeometry;
  function setupBands() {
    const svg=d3.select('#band-chart'), control=byId('band-season');
    const rows=[0,30,60].map((edge,i)=>({
      name:['Near the equator','Middle latitudes','Polar latitudes'][i],
      range:edge+'–'+(edge+30)+'°',
      north:summary.bands.find(b=>b.latitude_min===edge).warming,
      south:summary.bands.find(b=>b.latitude_max===-edge).warming
    }));
    function render(animate=false) {
      const season=control.value,w=svg.node().clientWidth;
      if(!w)return;
      const narrow=w<610, left=narrow?16:155, right=w-(narrow?18:34);
      const top=narrow?32:30, spacing=narrow?82:68, axis=top+3*spacing-8;
      const x=d3.scaleLinear([0,10],[left,right]);
      svg.attr('viewBox',[0,0,w,axis+45]).attr('height',axis+45);
      svg.selectAll('.band-guides').data([null]).join('g').attr('class','band-guides').attr('transform','translate(0,'+axis+')')
        .call(d3.axisBottom(x).tickValues([0,2,4,6,8,10]).tickSize(-axis+12).tickFormat(n=>n+'°C'));
      const entries=svg.selectAll('.band-entry').data(rows).join(enter=>{
        const g=enter.append('g').attr('class','band-entry');
        g.append('line');g.append('circle').attr('r',5.5);g.append('path').attr('d',d3.symbol(d3.symbolDiamond,85)());
        for(const name of ['band-name','north-value','south-value'])g.append('text').attr('class',name);
        return g;
      });
      entries.each(function(row,i){
        const g=d3.select(this),y=top+i*spacing+(narrow?20:6);
        const nx=x(row.north[season]),sx=x(row.south[season]);
        g.select('.band-name').attr('x',narrow?left:0).attr('y',narrow?y-29:y+5).text(row.name+' · '+row.range);
        const draw=sel=>{sel.interrupt();return animate&&!reduced.matches?sel.transition().duration(390).ease(d3.easeCubicOut):sel;};
        draw(g.select('line')).attr('x1',sx).attr('x2',nx).attr('y1',y).attr('y2',y);
        draw(g.select('circle')).attr('cx',nx).attr('cy',y);
        draw(g.select('path')).attr('transform','translate('+sx+','+y+')');
        for(const [key,pos,dy] of [['north',nx,-10],['south',sx,20]]) {
          const label=g.select('.'+key+'-value').text(delta(row[key][season])).attr('text-anchor','middle');
          draw(label).attr('x',pos).attr('y',y+dy);
        }
      });
      const diff=rows[2].north[season]-rows[2].south[season];
      byId('band-finding').textContent=months[season]+' · At 60–90°, the '+(diff>0?'northern':'southern')+' band warms '+Math.abs(diff).toFixed(2)+'°C more.';
      svg.attr('aria-label',months[season]+'. '+rows.map(r=>r.name+' '+r.range+', north '+delta(r.north[season])+', south '+delta(r.south[season])).join('. '));
      bandGeometry=(i,n)=>{
        const rect=svg.node().getBoundingClientRect(),r=i%3,row=rows[r];
        const a=x(row.south[season]),b=x(row.north[season]);
        return d3.range(n).map(j=>[rect.left+a+(b-a)*j/(n-1),rect.top+top+r*spacing+(narrow?20:6)]);
      };
    }
    control.addEventListener('change',()=>render(true));
    new ResizeObserver(()=>render()).observe(svg.node().parentElement);
    render();
  }
  function scenePaths(step) {
    if(step===5)return surfacePaths(yearOffsets);
    if(step===3)return profiles.map((row,i)=>bandGeometry(i,row.length));
    if(step===4){
      const r=byId('ridge-etching').getBoundingClientRect();
      return profiles.map(row=>row.map(([x,y])=>[r.left+x*r.width/1000,r.top+y*r.height/200]));
    }
    const r=byId('globe').getBoundingClientRect(),radius=Math.min(r.width,r.height)/2-6;
    // A fan of meridians opens into the latitude-by-year profiles.
    return profiles.map((row,i)=>row.map((_,j)=>{
      const angle=Math.PI*(j/(row.length-1)-.5);
      return [r.left+r.width/2+radius*Math.cos(angle)*Math.sin((i/(profiles.length-1)-.5)*Math.PI),
        r.top+r.height/2-radius*Math.sin(angle)];
    }));
  }
  function crossScene(from,to,target) {
    cancelMotion();
    const animate=profiles && !reduced.matches;
    const start=animate && scenePaths(from);
    target.scrollIntoView({block:'start',behavior:animate?'smooth':'instant'});
    if(!animate)return;
    const end=scenePaths(to);
    const offset=to<3 ? -window.scrollY : target.getBoundingClientRect().top;
    const paths=start.map((row,i)=>row.map(([x,y],j)=>{
      const [tx,ty]=end[i][j];return [x,y,tx-x,ty-offset-y];
    }).filter((_,j)=>j%3===0 || j===row.length-1));
    const layer=d3.select(document.body).append('svg').attr('class','ridge-flight').attr('aria-hidden','true');
    flight=layer;
    const curves=layer.selectAll('path').data(paths).join('path')
      .attr('stroke',(_,i)=>d3.interpolateRgb('#83bbc6','#ffb982')(i/(paths.length-1)));
    layer.transition().duration(840).ease(d3.easeLinear).tween('contours',()=>t=>{
      const k=d3.easeCubicInOut(t);
      curves.attr('d',row=>line(row.map(([x,y,dx,dy])=>[x+k*dx,y+k*dy])))
        .attr('opacity',.8*Math.sin(t*Math.PI));
    }).on('end',()=>{layer.remove();if(flight===layer)flight=null;});
    const direction=Math.sign(to-from);
    const text=to===3?byId('bands-title'):to===4?byId('bridge-title'):to===5?byId('compare-title'):byId('scene-copy');
    reveal(text,direction,160);
    if(to===5) {
      const surface=byId('warming-3d');
      entrances.push(surface.animate([
        {clipPath:'inset(80% 0 0 0)',opacity:.15},
        {clipPath:'inset(0)',opacity:1}
      ],{duration:480,delay:210,fill:'backwards',easing:'cubic-bezier(.22,.65,.25,1)'}));
    }
  }
  function setStep(step, initial=false) {
    if (!initial && !state.inspecting && step === state.step) return;
    const direction=Math.sign(step-state.step)||1;
    state.inspecting = false;
    const scene = scenes[step];
    state.step = step;
    state.season = scene.season;
    byId('band-season').value=scene.season;
    byId('band-season').dispatchEvent(new Event('change'));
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
      cancelMotion();
      reveal(byId('title-first'),direction);
      reveal(byId('title-last'),direction,55);
      reveal(byId('scene-deck'),direction,100);
      reveal(document.querySelector('.hero-stats'),direction,140);
    }
    if (state.place) { state.place=null; search.reset(); }
    globe.update({season:scene.season,latitude:scene.edge,place:null,view:scene.view,trace:!initial});
    updatePlace();
  }
  function restoreStory() {
    setStep(state.step, true);
  }
  function storyControls() {
    stepButtons.forEach((button,step) => button.addEventListener('click',()=>setStep(step)));
    // A new gesture advances one scene. Keep native scrolling within a tall scene.
    const bands=byId('bands'), bridge=byId('interlude'), chart=byId('compare');
    const targetOf=step=>step===5?chart:step===4?bridge:step===3?bands:byId('top');
    let lastWheel = -Infinity, lastDirection = 0, landing = null;
    function advance(direction) {
      const mid = bridge.getBoundingClientRect().top, end = chart.getBoundingClientRect().top;
      const bandTop=bands.getBoundingClientRect().top;
      let current = landing ?? (end <= 4 ? 5 : mid <= 4 ? 4 : bandTop <= 4 ? 3 : state.step);
      if(current===3 && landing===null && ((direction<0 && bandTop < -6) || (direction>0 && mid>innerHeight+30)))return false;
      if (current === 5 && (direction > 0 || end < -6) && landing === null) return false;
      if (current < 3 && direction < 0 && scrollY > 6 && mid > 4 && landing === null) return false;
      if (current < 3 && direction > 0 && bandTop > innerHeight+80 && landing === null) return false;
      const next = current + direction;
      if(next<0 || next>5) return false;
      if(next<3) {setStep(next); if(current<3) landing=null;}
      if(current>=3 || next>=3) {
        landing=next;
        clearTimeout(advance.timer);
        const target=targetOf(next);
        crossScene(current,next,target);
        advance.timer=setTimeout(()=>{landing=null;},700);
      }
      return true;
    }
    // The visible story links use the same choreography as a scroll gesture.
    for(const link of document.querySelectorAll('.read-on,#bands a,#interlude a,#globe-pick a')) {
      link.addEventListener('click',event=>{
        if(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)return;
        event.preventDefault();
        const next=link.hash==='#compare'?5:link.hash==='#interlude'?4:3;
        const from=link.closest('#interlude')?4:link.closest('#bands')?3:state.step;
        landing=next;
        clearTimeout(advance.timer);
        history.pushState(null,'',link.hash);
        const target=targetOf(next);
        target.tabIndex=-1;
        target.focus({preventScroll:true});
        crossScene(from,next,target);
        advance.timer=setTimeout(()=>{landing=null;},700);
      });
    }
    const editing = el => el.closest('input,select,textarea,[role=listbox],details,.surface-frame');
    let captured=false, wheelReady=0, idleGap=165;
    window.addEventListener('wheel',e=>{
      if(editing(e.target)||e.ctrlKey||Math.abs(e.deltaY)<=Math.abs(e.deltaX)) return;
      const now=performance.now(),direction=Math.sign(e.deltaY);
      const fresh=direction!==lastDirection || (now-lastWheel>idleGap && now>=wheelReady);
      lastWheel=now;lastDirection=direction;
      if(fresh) {
        captured=advance(direction);
        // Do not interpret the delayed tail of a trackpad gesture as a new chapter.
        if(captured) {
          const scrolling=landing!==null && !reduced.matches;
          idleGap=scrolling?360:165;
          wheelReady=now+(scrolling?700:170);
        }
      }
      if(captured) e.preventDefault();
    },{passive:false});
    let touch;
    window.addEventListener('touchstart',e=>{
      touch=e.touches.length===1 && !e.target.closest('input,select,textarea,[role=listbox],details') && !(e.target.closest('canvas') && byId('draw-area').getAttribute('aria-pressed')==='true') ? {x:e.touches[0].clientX,y:e.touches[0].clientY} : null;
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
    setupBands();
    const world = worldFiles[2];
    byId('colorbar').style.background = 'linear-gradient(90deg,'+d3.range(0,10.01,.25).map(n => color(n)).join(',')+')';
    globe = window.createPolarGlobe({host:byId('globe'), grid, countries:world.countries,land:world.land,color,onPick:place=>pick(place,true),onArea:result=>{
      const output=byId('area-reading');
      output.hidden=!result;byId('clear-area').hidden=!result;
      output.textContent=result ? result.hint || (months[result.season]+' · '+delta(result.mean)+' area-weighted average · '+result.count.toLocaleString()+' cell centers') : '';
    }});
    d3.json('data/latitude-surface.json').then(prepareRidges).catch(()=>{byId('warming-3d').textContent='Surface data could not load. Reload to try again.';});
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
