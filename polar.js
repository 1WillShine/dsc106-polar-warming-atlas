/* The story uses 30° polar-band means. The explorer compares single latitude rows. */
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const guidedScroll = matchMedia('(min-width:850px) and (min-height:680px) and (prefers-reduced-motion:no-preference)');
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
  let grid, summary, globe, profile, search;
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
      guidedScroll.matches ? 'Choose a view or scroll to change seasons.' : 'Choose a view to change seasons.';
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
    const matched = profile.rows[state.season][state.index];
    const stripMean = cell.latitude >= 0 ? matched.north : matched.south;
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
  function updateProfile() {
    const row = profile.rows[state.season][state.index];
    const difference = row.north-row.south;
    byId('latitude').value = state.index;
    byId('latitude-value').value = latText(row.latitude);
    byId('latitude').setAttribute('aria-valuetext',latText(row.latitude) + ' from the equator');
    byId('profile-season').value = state.season;
    byId('pair-season').textContent = months[state.season] + ' · Latitude strip';
    byId('pair-title').textContent = latText(row.latitude) + ' north & south';
    byId('pair-n').textContent = delta(row.north);
    byId('pair-s').textContent = delta(row.south);
    byId('pair-insight').textContent = Math.abs(difference) < .01 ? 'The two strips differ by less than 0.01°C.' :
      'The ' + (difference > 0 ? 'northern' : 'southern') + ' strip warms ' + Math.abs(difference).toFixed(2) + '°C more at this distance from the equator.';
    profile.update({season:state.season, index:state.index, global:summary.global[state.season]});
    updatePlace();
  }
  function setIndex(index) {
    if (state.index === index) return;
    state.index = index;
    if (state.place) restoreStory();
    else updateProfile();
  }
  function pick(place, fromGlobe=false) {
    const cell = cellFor(place);
    const mapSeason = state.inspecting ? state.season : scenes[state.step].season;
    state.inspecting = true;
    state.place = {...place,cell};
    const matched = Math.abs(cell.latitude);
    state.index = d3.bisector(row => row.latitude).center(profile.rows[state.season], matched);
    if (fromGlobe) {
      state.season = mapSeason;
      search.setPlace({latitude:Number(place.latitude.toFixed(4)),longitude:Number(place.longitude.toFixed(4))});
    }
    updateProfile();
    globe.update({season:state.season,latitude:cell.latitude,place:cell,view:fromGlobe ? null : [cell.longitude,cell.latitude]});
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
    updateProfile();
  }
  function restoreStory() {
    const selectedSeason = state.season;
    setStep(state.step, true);
    state.season = selectedSeason;
    updateProfile();
  }
  function storyPosition() {
    const track = byId('explore');
    const start = track.getBoundingClientRect().top + window.scrollY;
    return {start, span:Math.max(1,track.offsetHeight-track.firstElementChild.offsetHeight)};
  }
  function storyControls() {
    sceneHint(); guidedScroll.addEventListener('change',sceneHint);
    stepButtons.forEach((button,step) => button.addEventListener('click',() => {
      setStep(step);
      if (guidedScroll.matches) {
        const {start,span}=storyPosition();
        window.scrollTo({top:step === 0 && scrollY < start ? scrollY : start+span*step/2, behavior:'instant'});
      }
    }));
    let queued=false;
    function sync() {
      queued=false;
      if (!guidedScroll.matches || state.inspecting) return;
      const {start,span}=storyPosition();
      const offset=scrollY-start;
      if (offset > span+3) return;
      setStep(Math.max(0,Math.min(2,Math.round(2*offset/span))));
    }
    window.addEventListener('scroll',() => {if (!queued) {queued=true;requestAnimationFrame(sync);}}, {passive:true});
    sync();
  }
  async function initialize() {
    const worldFiles = await Promise.all(['warming-grid','latitude-bands','countries-110m'].map(name => d3.json('data/'+name+'.json')));
    [grid,summary] = worldFiles;
    const world = worldFiles[2];
    byId('colorbar').style.background = 'linear-gradient(90deg,'+d3.range(0,10.01,.25).map(n => color(n)).join(',')+')';
    globe = window.createPolarGlobe({host:byId('globe'), grid, countries:topojson.feature(world,world.objects.countries),land:topojson.feature(world,world.objects.land),color,onPick:place=>pick(place,true)});
    profile = window.createPolarProfile({host:byId('profile'),grid,onSelect:setIndex});
    search = window.initializeLocationSearch(byId('location-search'),place=>pick(place));
    byId('latitude').addEventListener('input', e=>setIndex(Number(e.target.value)));
    byId('profile-season').addEventListener('change',e=>{state.season=e.target.value;updateProfile();if(state.inspecting)globe.update({season:state.season});});
    byId('clear-place').addEventListener('click',restoreStory);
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
