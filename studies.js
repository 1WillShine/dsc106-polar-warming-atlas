(() => {
  'use strict';
  const periods = [
    { id:'annual', label:'Annual' },
    { id:'DJF', label:'Dec–Feb', color:'#ffad75' },
    { id:'MAM', label:'Mar–May', color:'#8bc6c8' },
    { id:'JJA', label:'Jun–Aug', color:'#a5afe7' },
    { id:'SON', label:'Sep–Nov', color:'#e9d087' }
  ];
  const seasons = periods.slice(1);
  const fmt = value => d3.format('+.2f')(value) + '°C';
  const geographic = value => value === 0 ? '0°' : Math.abs(value) + '°' + (value > 0 ? 'N' : 'S');
  const bandName = (low, high) => low >= 0 ? geographic(low) + '–' + geographic(high) : geographic(high) + '–' + geographic(low);
  const el = id => document.getElementById(id);
  const line = d3.line();
  const gridColor = '#c8ccc7';
  const heat = d3.scaleLinear().domain([0,4,8,12,16]).range(['#efeae0','#edc097','#d97b50','#a33f2e','#5e1721']).clamp(true);
  const ratio = Math.PI / 180;
  let rows, slices, summary;
  let selectedRow = 0, selectedCol = 1;

  function segment(g, a, b, stroke, width = 1) {
    return g.append('path').attr('d',line([a,b])).attr('fill','none').attr('stroke',stroke).attr('stroke-width',width);
  }
  function label(g, text, x, y, anchor = 'start') {
    return g.append('text').attr('x',x).attr('y',y).attr('text-anchor',anchor).text(text);
  }
  function surface(id, height) {
    const svg = d3.select('#' + id);
    const width = Math.round(svg.node().getBoundingClientRect().width);
    svg.attr('viewBox',[0,0,width,height].join(' '));
    svg.selectAll('*').remove();
    return { svg, width };
  }

  function drawRidges() {
    const { svg, width } = surface('ridge-svg', 342);
    const narrow = width < 530;
    const tilt = Number(el('ridge-tilt').value);
    const active = el('ridge-season').value;
    const activeDepth = seasons.findIndex(s => s.id === active);
    const t = Math.sin(tilt * ratio);
    el('angle').value = tilt + '°';
    const left = narrow ? 38 : 62, right = width - (narrow ? 30 : 70);
    const x = d3.scaleLinear().domain([-90,90]).range([left,right]);
    const center = (left + right) / 2;
    const base = 270;
    function project(latitude, warming, season) {
      const depth = season / 3;
      const perspective = 1 / (1 + depth * t * .24);
      return [
        center + (x(latitude) - center) * perspective + depth * t * (narrow ? 20 : 50),
        base - warming * 12.5 * perspective - depth * t * 75
      ];
    }
    svg.attr('aria-label','Four seasonal profiles of projected warming from 90 degrees south to 90 degrees north. ' + periods.find(p => p.id === active).label + ' is highlighted. Viewing angle ' + tilt + ' degrees.');
    const axis = svg.append('g').attr('fill','#d4dfe0').attr('font-size', narrow ? 10 : 12);
    for (const s of [3,2,1,0]) {
      segment(axis,project(-90,0,s),project(90,0,s),s === activeDepth ? '#8c9ba0' : '#3b4a50');
    }
    for (const l of [-90,-45,0,45,90]) segment(axis,project(l,0,0),project(l,0,3),'#37474f');
    for (const h of [0,5,10,15]) {
      const a = project(-90,h,0);
      segment(axis,a,project(90,h,0), '#374750').attr('stroke-dasharray','2 5');
      label(axis,h + '°',a[0] - 6,a[1] + 4,'end');
    }
    label(axis,'Warming (°C)',5,25);
    for (const l of (narrow ? [-90,0,90] : [-90,-45,0,45,90])) {
      const p = project(l,0,0);
      label(axis,l === 0 ? 'Equator' : geographic(l), p[0],base + 19,'middle');
    }
    label(axis,'Latitude',center,base + 43,'middle');
    // Draw all dots on their own projected seasonal plane. The active curve uses
    // its own drop to zero as a reference when the seasons are staggered.
    for (const s of [...seasons].reverse()) {
      const z = seasons.indexOf(s), chosen = s.id === active;
      const g = svg.append('g').attr('fill',s.color).attr('opacity',chosen ? 1 : .55);
      const points = rows.map(row => project(row.lat,row[s.id],z));
      g.selectAll('circle').data(points).join('circle')
        .attr('cx',p => p[0]).attr('cy',p => p[1]).attr('r', chosen ? (narrow ? 1.9 : 2.55) : (narrow ? 1 : 1.65));
      if (chosen) {
        const last = points.at(-1), floor = project(rows.at(-1).lat,0,z);
        segment(g,last,floor,s.color).attr('stroke-dasharray','3 4');
        g.append('circle').attr('cx',last[0]).attr('cy',last[1]).attr('r',4).attr('stroke','#101b23').attr('stroke-width',1.5);
      }
    }
  }

  function drawMatrix() {
    const { svg, width } = surface('matrix-svg',353);
    const narrow = width < 550;
    const left = narrow ? 67 : 110, right = width - (narrow ? 4 : 15);
    const x = d3.scaleBand().domain(d3.range(periods.length)).range([left,right]).paddingInner(.04);
    const y = d3.scaleBand().domain(d3.range(slices.length)).range([42,345]).paddingInner(.07);
    const text = svg.append('g').attr('fill','#415153').attr('font-size',narrow ? 10 : 12);
    periods.forEach((p,i) => label(text, p.label, x(i) + x.bandwidth()/2,30,'middle'));
    slices.forEach((b,i) => label(text,bandName(b.lo,b.hi),left - 7, y(i) + y.bandwidth()/2 + 4,'end'));
    const cells = slices.flatMap((slice,row) => periods.map((period,col) => ({
      row,col, value:slice[period.id], name:bandName(slice.lo,slice.hi) + ', ' + period.label
    })));
    const squares = svg.selectAll('.heat-cell').data(cells).join('rect').attr('class','heat-cell')
      .attr('x',d => x(d.col)).attr('y',d => y(d.row)).attr('height',y.bandwidth()).attr('width',x.bandwidth())
      .attr('fill',d => heat(d.value)).attr('role','button')
      .attr('aria-label',d => d.name + ', ' + fmt(d.value));
    function select(row,col,focus) {
      selectedRow = row; selectedCol = col;
      const d = cells[row * periods.length + col];
      const isCurrent = v => v.row === row && v.col === col;
      squares.attr('tabindex',v => isCurrent(v) ? 0 : -1).attr('aria-pressed',v => isCurrent(v))
        .attr('stroke',v => isCurrent(v) ? '#101b23' : 'none').attr('stroke-width',2);
      el('matrix-readout').textContent = d.name + '  ·  ' + fmt(d.value);
      if (focus) squares.filter(isCurrent).node().focus();
    }
    squares.on('click',(_,d) => select(d.row,d.col,false)).on('pointerenter',(event,d) => {
      if (event.pointerType === 'mouse') select(d.row,d.col,false);
    }).on('focus',(_,d) => select(d.row,d.col,false)).on('keydown',(event,d) => {
      const keys = { ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1],Enter:[0,0],' ':[0,0] };
      const move = keys[event.key];
      if (!move) return;
      event.preventDefault();
      select(Math.max(0,Math.min(11,d.row + move[0])),Math.max(0,Math.min(4,d.col + move[1])),true);
    });
    select(selectedRow,selectedCol,false);
  }

  function drawPairs() {
    const { svg, width } = surface('pair-svg',331);
    const narrow = width < 545;
    const latitude = Number(el('pair-lat').value);
    const north = summary.bands.find(b => b.latitude_min === latitude);
    const south = summary.bands.find(b => b.latitude_max === -latitude);
    const pairs = periods.map(p => ({...p,n:north.warming[p.id],s:south.warming[p.id]}));
    const x = d3.scaleLinear().domain([0,10]).range([narrow ? 60 : 98, width - (narrow ? 19 : 30)]);
    const y = d3.scalePoint().domain(periods.map(p => p.id)).range([47,252]);
    const grid = svg.append('g').attr('fill','#415153').attr('font-size',narrow ? 10 : 12);
    for (const tick of [0,2,4,6,8,10]) {
      segment(grid,[x(tick),20],[x(tick),272],gridColor).attr('stroke-dasharray','2 4');
      label(grid,tick,x(tick),290,'middle');
    }
    label(grid,'Projected warming (°C)',(x(0)+x(10))/2,316,'middle');
    pairs.forEach(p => {
      const cy = y(p.id);
      label(grid,p.label,x(0)-10,cy+4,'end');
      segment(grid,[x(p.n),cy],[x(p.s),cy],'#869593',2);
      svg.append('circle').attr('cx',x(p.n)).attr('cy',cy).attr('r',5.5).attr('fill','#af391b').attr('stroke','#fbf9f1');
      svg.append('path').attr('transform','translate(' + x(p.s) + ' ' + cy + ')')
        .attr('d','M0 -6 L6 0 L0 6 L-6 0 Z').attr('fill','#106778').attr('stroke','#fbf9f1');
      label(grid,p.n.toFixed(2),x(p.n),cy-10,'middle').attr('fill','#923014');
      label(grid,p.s.toFixed(2),x(p.s),cy+19,'middle').attr('fill','#145b69');
    });
    const biggest = d3.greatest(pairs.slice(1),p => Math.abs(p.n-p.s));
    const lead = biggest.n > biggest.s ? 'north' : 'south';
    el('pair-readout').textContent = 'Largest seasonal gap at ' + latitude + '–' + (latitude+30) + '°  ·  ' + biggest.label + ', ' + Math.abs(biggest.n-biggest.s).toFixed(2) + '°C more warming in the ' + lead + '.';
    svg.attr('aria-label',latitude + ' to ' + (latitude+30) + ' degrees from the equator. ' + pairs.map(p => p.label+', north '+fmt(p.n)+', south '+fmt(p.s)).join('. '));
  }

  async function setup() {
    const [grid, bands] = await Promise.all([d3.json('data/warming-grid.json'),d3.json('data/latitude-bands.json')]);
    summary = bands;
    const n = grid.grid.longitudes.length;
    rows = grid.grid.latitudes.map((lat,i) => {
      const row = {lat};
      periods.forEach(p => { row[p.id] = d3.mean(grid.warming[p.id].slice(i*n,(i+1)*n)); });
      return row;
    });
    slices = d3.range(75,-91,-15).map(lo => {
      const hi = lo + 15;
      const selected = rows.filter(r => r.lat >= lo && r.lat < hi);
      const weight = d3.sum(selected,r => Math.cos(r.lat*ratio));
      const band = {lo,hi};
      periods.forEach(p => { band[p.id] = d3.sum(selected,r => r[p.id] * Math.cos(r.lat*ratio)) / weight; });
      return band;
    });
    for (const s of seasons) {
      const key = d3.select('.ridge-key').append('span');
      key.append('i').style('background',s.color);
      key.append('span').text(s.label);
    }
    el('color-ramp').style.background = 'linear-gradient(90deg,' + heat.range().join(',') + ')';
    el('ridge-season').addEventListener('change',drawRidges);
    el('ridge-tilt').addEventListener('input',drawRidges);
    el('pair-lat').addEventListener('change',drawPairs);
    function draw() { drawRidges(); drawMatrix(); drawPairs(); }
    draw();
    let lastWidth = el('ridge-svg').getBoundingClientRect().width;
    const observer = new ResizeObserver(() => {
      const width = el('ridge-svg').getBoundingClientRect().width;
      if (Math.abs(width-lastWidth) < 1) return;
      lastWidth=width; draw();
    });
    observer.observe(el('ridges'));
    el('status').textContent = '';
  }
  setup().catch(() => { el('status').textContent = 'The climate data could not be loaded. Reload this page to try again.'; });
})();
