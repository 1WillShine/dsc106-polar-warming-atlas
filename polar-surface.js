/* Adapted from the team's D3 latitude-surface renderer. */
(() => {
  const $ = selector => document.querySelector(selector);
  const formatDelta = value => d3.format('+.2f')(value)+'°C';
  window.createSpatialChart = function(data) {
    const { latitude, years, warming } = data;
    const host = d3.select('#warming-3d');
    host.selectAll('*').remove();
    const frame = host.append('div').attr('class', 'surface-frame');
    const width = 640, height = 400;
    const canvas = frame.append('canvas').attr('width', width * 2).attr('height', height * 2).attr('aria-hidden', 'true');
    const ctx = canvas.node().getContext('2d');
    ctx.scale(2, 2);
    const svg = frame.append('svg').attr('viewBox', `0 0 ${width} ${height}`)
      .attr('role', 'img').attr('aria-labelledby', 'spatial-svg-title spatial-svg-desc');
    svg.append('title').attr('id', 'spatial-svg-title').text('Three-dimensional surface of annual warming');
    svg.append('desc').attr('id', 'spatial-svg-desc')
      .text('Latitude runs south to north on the x axis, year runs along the y axis, and height and color show annual temperature change. The white line marks the selected year. Use the year and latitude sliders for exact values.');
    const gridlines = svg.append('g').attr('class', 'surface-axes');
    const slice = svg.append('path').attr('class', 'surface-slice');
    const marker = svg.append('circle').attr('class', 'surface-marker').attr('r', 5);
    const labels = svg.append('g');


    const yearControl = $('#spatial-year'), latitudeControl = $('#spatial-latitude');
    const first = years[0], last = years.at(-1);
    const x = d3.scaleLinear().domain([-90, 90]).range([-180, 180]);
    const y = d3.scaleLinear().domain([first, last]).range([-115, 115]);
    const [min, max] = d3.extent(warming.flat());
    const z = d3.scaleLinear().domain([Math.floor(min), Math.ceil(max)]).range([0, 195]);
    const base = z.domain()[0];
    const surfaceColor = d3.scaleLinear()
      .domain([base, 0, 4, 8, z.domain()[1]])
      .range(['#28678c', '#dce9ed', '#f5c274', '#d66139', '#81263c']);
    const colorLookup = d3.range(base, z.domain()[1] + .1, .1).map(surfaceColor);
    const stops = [base, 0, 4, 8, z.domain()[1]];
    $('.surface-ramp').style.background = `linear-gradient(90deg, ${stops.map(value =>
      `${surfaceColor(value)} ${(value - base) / (z.domain()[1] - base) * 100}%`).join(', ')})`;
    const rows = years.length, cols = latitude.length;

    const scaledLatitudes = latitude.map(x), scaledYears = years.map(y);
    const heights = warming.map(row => row.map(z));
    const px = new Float32Array(rows * cols), py = new Float32Array(rows * cols);
    const formatLatitude = value => value === 0 ? '0°' : `${+Math.abs(value).toFixed(3)}°${value > 0 ? 'N' : 'S'}`;
    let camera = { yaw:-25, pitch:32, year:2090 };
    let latitudeIndex = d3.bisectCenter(latitude, 75);

    latitudeControl.max = cols - 1;
    latitudeControl.value = latitudeIndex;

    function draw(coarse = false) {
      const yaw = camera.yaw * Math.PI / 180, pitch = camera.pitch * Math.PI / 180;
      const cosYaw = Math.cos(yaw), sinYaw = Math.sin(yaw);
      const cosPitch = Math.cos(pitch), sinPitch = Math.sin(pitch);
      const project = ([lat, year, degrees]) => {
        const dx = x(lat), dy = y(year);
        return [320 + dx * cosYaw - dy * sinYaw, 268 - (dx * sinYaw + dy * cosYaw) * sinPitch - z(degrees) * cosPitch];
      };
      for (let i = 0; i < rows; i += 1) {
        const dxTime = scaledYears[i] * sinYaw, dyTime = scaledYears[i] * cosYaw * sinPitch;
        for (let j = 0; j < cols; j += 1) {
          const index = i * cols + j;
          px[index] = 320 + scaledLatitudes[j] * cosYaw - dxTime;
          py[index] = 268 - scaledLatitudes[j] * sinYaw * sinPitch - dyTime - heights[i][j] * cosPitch;
        }
      }
      ctx.clearRect(0, 0, width, height);
      ctx.lineWidth = .7;
      // At this pitch, later years are farther away. Reverse latitude order when the camera crosses zero.
      const stride = coarse ? 3 : 1;
      for (let next = rows - 1; next > 0;) {
        const i = Math.max(0, next - stride);
        for (let col = 0; col < cols - 1; col += stride) {
          const j = sinYaw >= 0 ? Math.max(0, cols - 1 - col - stride) : col;
          const east = sinYaw >= 0 ? cols - 1 - col : Math.min(cols - 1, col + stride);
          const topLeft = i * cols + j, topRight = i * cols + east;
          const bottomLeft = next * cols + j, bottomRight = next * cols + east;
          ctx.beginPath();
          ctx.moveTo(px[topLeft], py[topLeft]);
          ctx.lineTo(px[topRight], py[topRight]);
          ctx.lineTo(px[bottomRight], py[bottomRight]);
          ctx.lineTo(px[bottomLeft], py[bottomLeft]);
          ctx.closePath();
          const mean = (warming[i][j] + warming[i][east] + warming[next][j] + warming[next][east]) / 4;
          ctx.fillStyle = ctx.strokeStyle = colorLookup[Math.round((mean - base) * 10)];
          ctx.fill();
          ctx.stroke();
        }
        next = i;
      }

      const year = Math.round(camera.year), row = year - first;
      const path = d3.line();
      const yearTicks = [first, 2040, 2070, last];
      const latTicks = [-90, -60, -30, 0, 30, 60, 90];
      const degreeTicks = [0, 4, 8, 12];
      const axis = [
        [[-90, first, base], [90, first, base]], [[90, first, base], [90, last, base]],
        [[-90, first, base], [-90, first, z.domain()[1]]],
        ...yearTicks.map(value => [[90, value, base], [93, value, base]]),
        ...degreeTicks.map(value => [[-90, first, value], [-93, first, value]]),
      ];
      gridlines.selectAll('path').data(axis).join('path').attr('d', points => path(points.map(project)));
      slice.attr('d', path(latitude.map((_, j) => [px[row * cols + j], py[row * cols + j]])));
      const point = row * cols + latitudeIndex;
      marker.attr('cx', px[point]).attr('cy', py[point]);
      const annotations = [
        ...yearTicks.map(value => ({ p: [90, value, base], label: value, dx: 12, dy: 4, anchor: 'start' })),
        ...degreeTicks.map(value => ({ p: [-90, first, value], label: value + '°', dx: -10, dy: 4, anchor: 'end' })),
        ...latTicks.map(value => ({ p: [value, first, base], label: formatLatitude(value), dy: 22 })),
        { p: [-90, first, z.domain()[1]], label: 'Warming (°C)', dy: -15 },
        { p: [0, first, base], label: 'Latitude', dy: 44 },
        { p: [90, last, base], label: 'Year', dx: 12, dy: -15, anchor: 'start' },
      ];
      labels.selectAll('text').data(annotations).join('text')
        .attr('x', item => project(item.p)[0] + (item.dx || 0))
        .attr('y', item => project(item.p)[1] + item.dy)
        .attr('text-anchor', item => item.anchor || 'middle')
        .text(item => item.label);
      yearControl.value = year;

    }

    function report(year) {
      const label = formatLatitude(latitude[latitudeIndex]);
      latitudeControl.setAttribute('aria-valuetext', label);
      const mirror = cols - 1 - latitudeIndex;
      $('#spatial-readout').textContent = year + ' · ' + label;
      $('#surface-local').textContent = formatDelta(warming[year-first][latitudeIndex]);
      $('#surface-mirror').textContent = formatDelta(warming[year-first][mirror]);
      $('#mirror-label').textContent = 'At '+formatLatitude(latitude[mirror]);
      $('#local-label').textContent = 'At '+label;
    }
    function refresh() {
      latitudeIndex=Number(latitudeControl.value);
      camera.year=Number(yearControl.value);

      draw(); report(camera.year);
    }
    for(const control of [yearControl,latitudeControl]) control.addEventListener('input',refresh);
    const surface = frame.node();
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    let scale = 1;
    function zoomBy(factor) {
      scale = clamp(scale * factor, .7, 2.5);
      for (const layer of [svg.node(),canvas.node()]) layer.style.transform = 'scale('+scale+')';
    }
    function rotate(dx,dy,coarse=false) {
      camera.yaw = clamp(camera.yaw+dx,-75,75);
      camera.pitch = clamp(camera.pitch+dy,12,62);
      draw(coarse);
    }
    surface.tabIndex=0;
    surface.setAttribute('role','group');
    surface.setAttribute('aria-label','Surface view. Arrow keys rotate. Plus and minus zoom.');
    let drag=null;
    surface.addEventListener('pointerdown',e=>{
      if(!e.isPrimary || e.button!==0)return;
      drag={id:e.pointerId,x:e.clientX,y:e.clientY};
      surface.setPointerCapture(e.pointerId);
    });
    surface.addEventListener('pointermove',e=>{
      if(drag?.id!==e.pointerId)return;
      if(e.pointerType==='touch') {
        if(!drag.axis) {
          const dx=Math.abs(e.clientX-drag.x),dy=Math.abs(e.clientY-drag.y);
          if(Math.max(dx,dy)<5)return;
          drag.axis=dx>dy?'rotate':'scroll';
        }
        if(drag.axis==='scroll')return;
      }
      rotate((e.clientX-drag.x)*.3,(e.clientY-drag.y)*.22,true);
      drag.x=e.clientX;drag.y=e.clientY;
    });
    surface.addEventListener('lostpointercapture',()=>{if(drag){drag=null;draw();}});
    surface.addEventListener('wheel',e=>{
      if(e.ctrlKey || !e.deltaY)return;
      e.preventDefault();e.stopPropagation();
      const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?surface.clientHeight:1);
      zoomBy(Math.exp(-clamp(pixels,-300,300)*.002));
    },{passive:false});
    surface.addEventListener('keydown',e=>{
      const angles={ArrowUp:[0,4],ArrowDown:[0,-4],ArrowLeft:[-5,0],ArrowRight:[5,0]};
      if(angles[e.key])rotate(...angles[e.key]);
      else if(['+','=','-'].includes(e.key))zoomBy(e.key==='-'?1/1.15:1.15);
      else return;
      e.preventDefault();e.stopPropagation();
    });
    $('#surface-reset').addEventListener('click',()=>{
      camera.yaw=-25;camera.pitch=32;zoomBy(1/scale);draw();
    });
    draw();report(camera.year);
    // Screen coordinates of the same five-year profiles used in the interlude.
    return offsets => {
      const rect=svg.node().getBoundingClientRect();
      return offsets.map(row => latitude.map((_,col) => {
        const i=row*cols+col;
        return [rect.left+px[i]*rect.width/width,rect.top+py[i]*rect.height/height];
      }));
    };
  };
})();
