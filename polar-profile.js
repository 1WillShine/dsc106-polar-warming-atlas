(() => {
  const paper = '#f6f2e9';
  const ink = '#182728';
  const north = '#ac4429';
  const south = '#286779';
  const quiet = '#566260';
  const guides = '#cbc9bf';

  window.createPolarProfile = function createPolarProfile({ host, grid, onSelect }) {
    const { latitudes, longitudes } = grid.grid;
    const seasons = Object.keys(grid.warming);
    const equator = latitudes.findIndex(latitude => latitude > 0);
    const offsets = latitudes.slice(equator);

    // Within one latitude row the cells have equal area.
    const rows = Object.fromEntries(seasons.map(season => {
      const field = grid.warming[season];
      const means = latitudes.map((_, row) => {
        const start = row * longitudes.length;
        return d3.mean(field.slice(start, start + longitudes.length));
      });
      return [season, offsets.map((latitude, i) => ({
        latitude, north: means[equator + i], south: means[equator - 1 - i]
      }))];
    }));

    const maxValue = d3.max(Object.values(rows).flat(), row => Math.max(row.north, row.south));
    const y = d3.scaleLinear().domain([0, Math.ceil(maxValue / 2) * 2]);
    const x = d3.scaleLinear().domain([0, 90]);
    const container = d3.select(host);
    const svg = (container.node().tagName.toLowerCase() === 'svg' ? container : container.append('svg'))
      .attr('role', 'img')
      .attr('aria-label', 'Projected warming at matching northern and southern latitudes.')
      .attr('width', '100%')
      .style('display', 'block')
      .style('overflow', 'visible')
      .style('color', ink)
      .style('font-family', 'inherit');
    const description = svg.append('desc');
    const yTitle = svg.append('text').attr('fill', quiet).attr('font-size', 12)
      .text('Projected warming (°C)');
    const xTitle = svg.append('text').attr('fill', quiet).attr('text-anchor', 'middle')
      .attr('font-size', 12).text('Distance from the equator');
    const cap = svg.append('rect').attr('fill','#e7e4d9').attr('opacity',.65);
    const capLabel = svg.append('text').attr('fill',quiet).attr('font-size',11).attr('text-anchor','end')
      .text('60–90° polar bands');
    const xAxis = svg.append('g');
    const yAxis = svg.append('g');
    const globalRule = svg.append('line').attr('stroke', quiet)
      .attr('stroke-width', 1.9).attr('stroke-dasharray', '1 4').attr('stroke-linecap', 'round');
    const hemispheres = ['north', 'south'];
    const paths = svg.append('g').attr('fill', 'none').attr('stroke-linecap', 'round')
      .attr('stroke-linejoin', 'round').selectAll('path').data(hemispheres).join('path')
      .attr('stroke', h => h === 'north' ? north : south).attr('stroke-width', 2.8)
      .attr('stroke-dasharray', h => h === 'south' ? '6 4' : null);
    const cursor = svg.append('line').attr('stroke', ink).attr('stroke-width', 1)
      .attr('stroke-dasharray', '3 4').attr('opacity', 0.58);
    const markers = svg.append('g').selectAll('circle').data(hemispheres).join('circle')
      .attr('r', 4.7).attr('stroke', h => h === 'north' ? north : south)
      .attr('stroke-width', 2).attr('fill', h => h === 'north' ? north : paper);
    const hit = svg.append('rect').attr('fill', 'transparent')
      .style('cursor', 'crosshair').style('touch-action', 'pan-y');

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const curves = Object.fromEntries(hemispheres.map(h => [
      h, d3.line().x(row => x(row.latitude)).y(row => y(row[h]))
    ]));
    let width = 0, height = 0;
    let season = null, index = 0, targetGlobal = null;
    let visibleRows = null, visibleGlobal = null;

    // Unfold the two halves of a meridian into the latitude profiles once on entry.
    let unfold;
    function finishUnfold() {
      if (!unfold) return;
      unfold.interrupt().remove();
      unfold = null;
    }
    function revealProfile() {
      if (reduceMotion.matches || !visibleRows) return;
      const target = rows[season];
      const radius = Math.min((height - 90) / 2, width * .22);
      const cx = width * .5 - radius * .5;
      const cy = (height - 20) / 2;
      unfold = svg.append('g').attr('aria-hidden','true').attr('pointer-events','none').attr('class','profile-unfold');
      const veil = unfold.append('rect').attr('width',width).attr('height',height).attr('fill',paper);
      const marks = hemispheres.flatMap(h => target.map(row => {
        const angle = row.latitude * Math.PI / 180 * (h === 'north' ? 1 : -1);
        return { h, x0:cx + radius * Math.cos(angle), y0:cy - radius * Math.sin(angle), x1:x(row.latitude), y1:y(row[h]) };
      }));
      const dots = unfold.selectAll('circle').data(marks).join('circle')
        .attr('cx',d => d.x0).attr('cy',d => d.y0).attr('r',2.1)
        .attr('fill',d => d.h === 'north' ? north : south);
      const caption = unfold.append('text').attr('text-anchor','middle').attr('x',width/2).attr('y',height-14)
        .attr('font-size',12).attr('fill',quiet).text('One dot per latitude strip');
      unfold.transition().duration(1050).ease(d3.easeLinear).tween('unfold',() => t => {
        const mix = d3.easeCubicInOut(Math.max(0,Math.min(1,(t - .14) / .64)));
        dots.attr('cx',d => d.x0+(d.x1-d.x0)*mix).attr('cy',d => d.y0+(d.y1-d.y0)*mix)
          .attr('opacity',Math.min(1,(1-t)/.19));
        veil.attr('opacity',Math.min(1,(1-t)/.32));
        caption.attr('opacity',Math.max(0,1-t/.5));
      }).on('end',finishUnfold);
    }
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting) || !visibleRows) return;
      observer.disconnect();
      revealProfile();
    }, {threshold:.16});
    reduceMotion.addEventListener('change',event => {if (event.matches) finishUnfold();});

    function drawCursor() {
      if (!visibleRows) return;
      const selected = visibleRows[index];
      const at = x(selected.latitude);
      cursor.attr('x1', at).attr('x2', at);
      markers.attr('cx', at).attr('cy', h => y(selected[h]));
    }

    function drawValues() {
      if (!visibleRows) return;
      paths.attr('d', h => curves[h](visibleRows));
      globalRule.attr('y1', y(visibleGlobal)).attr('y2', y(visibleGlobal));
      drawCursor();
    }

    function size() {
      finishUnfold();
      width = Math.max(1, Math.round(container.node().getBoundingClientRect().width));
      height = width >= 550 ? 348 : 292;
      const left = 31, right = width - 16, top = 28, bottom = height - 48;
      svg.attr('viewBox', [0, 0, width, height]).attr('height', height);
      x.range([left, right]);
      y.range([bottom, top]);
      cap.attr('x',x(60)).attr('y',top).attr('width',right - x(60)).attr('height',bottom - top);
      capLabel.attr('x',right).attr('y',top - 10);
      yTitle.attr('x', left).attr('y', top - 10);
      xTitle.attr('x', (left + right) / 2).attr('y', height - 5);
      yAxis.attr('transform', 'translate(' + left + ',0)')
        .call(d3.axisLeft(y).tickValues(d3.range(0, y.domain()[1] + 1, 4)).tickSize(-(right - left)).tickPadding(8));
      yAxis.select('.domain').remove();
      yAxis.selectAll('line').attr('stroke', guides);
      xAxis.attr('transform', 'translate(0,' + bottom + ')')
        .call(d3.axisBottom(x).tickValues(width < 470 ? [0, 30, 60, 90] : [0, 15, 30, 45, 60, 75, 90])
          .tickFormat(d => d + '°').tickSize(4).tickPadding(7).tickSizeOuter(0));
      xAxis.selectAll('path,line').attr('stroke', guides);
      for (const axis of [xAxis, yAxis]) {
        axis.attr('font-family', 'inherit').attr('font-size', 12);
        axis.selectAll('text').attr('fill', quiet);
      }
      globalRule.attr('x1', left).attr('x2', right);
      cursor.attr('y1', top).attr('y2', bottom);
      hit.attr('x', left).attr('y', top).attr('width', Math.max(1, right - left))
        .attr('height', bottom - top);
      drawValues();
    }

    function selectAt(event) {
      finishUnfold();
      const [at] = d3.pointer(event, svg.node());
      const next = d3.bisectCenter(offsets, x.invert(at));
      if (next !== index) onSelect(next);
    }
    hit.on('pointerdown', event => {
      if (event.button !== 0) return;
      if (event.pointerType !== 'mouse') hit.node().setPointerCapture(event.pointerId);
      selectAt(event);
    }).on('pointermove', event => {
      if (event.buttons === 1) selectAt(event);
    });

    function update(next) {
      finishUnfold();
      const target = rows[next.season];
      if (!target || !Number.isFinite(next.global)) return;
      index = Math.max(0, Math.min(offsets.length - 1, Math.round(next.index)));
      const changed = next.season !== season || next.global !== targetGlobal;
      season = next.season;
      targetGlobal = next.global;
      const selection = target[index];
      description.text('At ' + selection.latitude + ' degrees from the equator, ' +
        'northern warming is ' + selection.north.toFixed(2) + '°C and southern warming is ' +
        selection.south.toFixed(2) + '°C. The global mean is ' + targetGlobal.toFixed(2) + '°C.');
      if (!changed) {
        drawCursor();
        return;
      }
      svg.interrupt('season');
      if (!visibleRows || reduceMotion.matches) {
        visibleRows = target;
        visibleGlobal = targetGlobal;
        drawValues();
        return;
      }
      const from = visibleRows;
      const fromGlobal = visibleGlobal;
      const toGlobal = targetGlobal;
      const frame = target.map(row => ({ ...row }));
      svg.transition('season').duration(340).ease(d3.easeCubicInOut).tween('rows', () => t => {
        for (let i = 0; i < target.length; i++) {
          for (const h of hemispheres) frame[i][h] = from[i][h] + (target[i][h] - from[i][h]) * t;
        }
        visibleRows = frame;
        visibleGlobal = fromGlobal + (toGlobal - fromGlobal) * t;
        drawValues();
      });
    }

    size();
    observer.observe(host);
    new ResizeObserver(() => {
      if (Math.round(container.node().getBoundingClientRect().width) !== width) size();
    }).observe(container.node());
    return { update, rows };
  };
})();
