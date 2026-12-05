/* Orthographic atlas of the ACCESS-CM2 grid. Longitude sampling thins toward
   the poles for legibility; picking always uses the underlying full grid. */
(() => {
  'use strict';

  window.createPolarGlobe = function createPolarGlobe({ host, grid, countries, land, color, onPick, onArea }) {
    const { d3 } = window;
    const canvas = d3.select(host).append('canvas')
      .attr('tabindex', 0)
      .attr('role', 'group')
      .attr('aria-label', 'Projected warming globe. Drag to rotate or tap to select. Use the arrow keys to rotate and Enter to select the center.')
      .style('display', 'block').style('width', '100%').style('height', '100%')
      .style('touch-action', 'pan-y pinch-zoom').style('cursor', 'grab').node();
    const context = canvas.getContext('2d');
    const projection = d3.geoOrthographic().precision(0.6).clipAngle(90);
    const path = d3.geoPath(projection, context);
    const graticule = d3.geoGraticule().step([30, 30])();
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const rad = Math.PI / 180;
    const clampLat = lat => Math.max(-90, Math.min(90, lat));
    const wrapLon = lon => ((lon + 180) % 360 + 360) % 360 - 180;
    const { latitudes, longitudes } = grid.grid;
    const samples = [];
    const indices = [];
    for (const [row, latitude] of latitudes.entries()) {
      const cos = Math.cos(latitude * rad);
      const stride = Math.min(longitudes.length, 2 ** Math.round(Math.log2(1 / cos)));
      for (let col = Math.floor(stride / 2); col < longitudes.length; col += stride) {
        const longitude = longitudes[col] * rad;
        samples.push(cos * Math.cos(longitude), cos * Math.sin(longitude), Math.sin(latitude * rad));
        indices.push(row * longitudes.length + col);
      }
    }
    // Border coordinates stay fixed in 3D. Rotate the unit vectors directly
    // during a drag; D3 handles spherical clipping for the filled land.
    const borders = countries.features.flatMap(({ geometry }) => {
      if (!geometry) return [];
      const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
      return polygons.flat().map(ring => Float32Array.from(ring.flatMap(([lon, lat]) => {
        const cos = Math.cos(lat * rad);
        return [cos * Math.cos(lon * rad), cos * Math.sin(lon * rad), Math.sin(lat * rad)];
      })));
    });
    const vectors = Float32Array.from(samples);
    const values = Object.fromEntries(Object.entries(grid.warming).map(([key, array]) =>
      [key, Float32Array.from(indices, index => array[index])]));
    const [min, max] = d3.extent(Object.values(grid.warming).flat());
    const palette = d3.range(192).map(i => d3.rgb(color(min + (max - min) * i / 191)));
    const colorIndex = 191 / (max - min);
    let center = [-32, 29], width, height, radius, cx, cy, dpr;
    let season = 'annual', latitude = null, place = null;
    let camera, blend, frame, pointer, previousSize, pixels, geometryLayer;
    let zoomLevel = 1, spinning = !reducedMotion.matches, visible = false, lastTime = 0;
    let spinListener = () => {};
    function setSpin(active) {
      spinning = active; lastTime = 0; spinListener(active); schedule();
    }
    new IntersectionObserver(([entry]) => {visible = entry.isIntersecting; lastTime = 0; schedule();}).observe(host);
    reducedMotion.addEventListener('change',e=>{if(e.matches)setSpin(false);});
    const pointLayer = document.createElement('canvas');
    const pointContext = pointLayer.getContext('2d');

    const fraction = (now, start, duration) => d3.easeCubicInOut(Math.min(1, Math.max(0, (now - start) / duration)));
    function currentValues(now) {
      if (!blend) return values[season];
      const t = fraction(now, blend.start, 440);
      return Float32Array.from(values[season], (value, i) => blend.from[i] + (value - blend.from[i]) * t);
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(draw);
    }

    function focus([lon, lat]) {
      const target = [wrapLon(lon), clampLat(lat)];
      if (camera && camera.target[0] === target[0] && camera.target[1] === target[1]) return;
      const dLon = wrapLon(target[0] - center[0]), dLat = target[1] - center[1];
      if (Math.abs(dLon) + Math.abs(dLat) < 0.01 || reducedMotion.matches) {
        center = target;
        camera = null;
      } else {
        camera = { target, from: center.slice(), dLon, dLat, start: performance.now(),
          duration: Math.min(950, 360 + 4 * Math.max(Math.abs(dLon), Math.abs(dLat))) };
      }
      schedule();
    }

    function resize() {
      const box = host.getBoundingClientRect();
      width = Math.round(box.width);
      height = Math.round(box.height);
      if (!width || !height) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const size = [width, height, dpr].join('/');
      if (previousSize === size) return;
      previousSize = size;
      geometryLayer = null;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      pointLayer.width = canvas.width;
      pointLayer.height = canvas.height;
      pixels = pointContext.createImageData(pointLayer.width, pointLayer.height);
      cx = width / 2;
      cy = height / 2;
      radius = Math.max(1, (Math.min(width, height) / 2 - 6) * zoomLevel);
      projection.scale(radius).translate([cx, cy]);
      schedule();
    }

    function trace(feature, stroke, lineWidth) {
      context.beginPath();
      path(feature);
      context.strokeStyle = stroke;
      context.lineWidth = lineWidth;
      context.stroke();
    }

    function geographicPaths() {
      if (geometryLayer?.center[0] === center[0] && geometryLayer.center[1] === center[1]) return geometryLayer;
      const coast = new Path2D(), guides = new Path2D(), edges = new Path2D();
      path.context(coast)(land || countries);
      path.context(guides)(graticule);
      path.context(context);
      const sinLon = Math.sin(center[0] * rad), cosLon = Math.cos(center[0] * rad);
      const sinLat = Math.sin(center[1] * rad), cosLat = Math.cos(center[1] * rad);
      for (const ring of borders) {
        let visible = false;
        for (let i = 0; i < ring.length; i += 3) {
          const along = ring[i] * cosLon + ring[i + 1] * sinLon;
          if (along * cosLat + ring[i + 2] * sinLat <= 0) { visible = false; continue; }
          const x = cx + radius * (ring[i + 1] * cosLon - ring[i] * sinLon);
          const y = cy - radius * (ring[i + 2] * cosLat - along * sinLat);
          if (visible) edges.lineTo(x, y); else edges.moveTo(x, y);
          visible = true;
        }
      }
      geometryLayer = { center: center.slice(), coast, guides, edges };
      return geometryLayer;
    }

    function drawPoints(now) {
      const sinLon = Math.sin(center[0] * rad), cosLon = Math.cos(center[0] * rad);
      const sinLat = Math.sin(center[1] * rad), cosLat = Math.cos(center[1] * rad);
      const next = values[season];
      const t = blend && !reducedMotion.matches ? fraction(now, blend.start, 440) : 1;
      if (t === 1) blend = null;
      const buffer = pixels.data;
      const rowLength = pixels.width;
      const dotSize = radius * 0.0067 * dpr;
      buffer.fill(0);
      for (let i = 0, j = 0; i < next.length; i++, j += 3) {
        const a = vectors[j], b = vectors[j + 1], c = vectors[j + 2];
        const along = a * cosLon + b * sinLon;
        const depth = along * cosLat + c * sinLat;
        if (depth <= 0.006) continue;
        const x = (cx + radius * (b * cosLon - a * sinLon)) * dpr;
        const y = (cy - radius * (c * cosLat - along * sinLat)) * dpr;
        const r = dotSize * (0.36 + 0.64 * Math.sqrt(depth));
        const v = blend ? blend.from[i] + (next[i] - blend.from[i]) * t : next[i];
        const rgb = palette[Math.max(0, Math.min(191, Math.round((v - min) * colorIndex)))];
        // Rasterize the tiny dots together to avoid thousands of canvas paths
        // per animation frame. Keep the edge of each circle antialiased.
        const top = Math.max(0, Math.floor(y - r));
        const bottom = Math.min(pixels.height - 1, Math.ceil(y + r));
        const left = Math.max(0, Math.floor(x - r));
        const right = Math.min(rowLength - 1, Math.ceil(x + r));
        for (let py = top; py <= bottom; py++) {
          const dy = py + .5 - y;
          for (let px = left; px <= right; px++) {
            const dx = px + .5 - x;
            const coverage = r + .5 - Math.sqrt(dx * dx + dy * dy);
            if (coverage <= 0) continue;
            const offset = (py * rowLength + px) * 4;
            const alpha = Math.round(Math.min(1, coverage) * 255);
            if (buffer[offset + 3] >= alpha) continue;
            buffer[offset] = rgb.r;
            buffer[offset + 1] = rgb.g;
            buffer[offset + 2] = rgb.b;
            buffer[offset + 3] = alpha;
          }
        }
      }
      pointContext.putImageData(pixels, 0, 0);
      context.drawImage(pointLayer, 0, 0, width, height);
    }

    let sweepStart = -Infinity;
    let drawing=false, stroke=[], outline=null, selected=[];
    const drawButton=document.getElementById('draw-area');
    function areaReport() {
      if(!selected.length){onArea(null);return;}
      let total=0,weight=0;
      for(const [index,w] of selected){total+=grid.warming[season][index]*w;weight+=w;}
      onArea({count:selected.length,mean:total/weight,season});
    }
    function setDrawing(active){
      drawing=active;
      drawButton.setAttribute('aria-pressed',String(active));
      drawButton.textContent=active?'Cancel drawing':'Draw area';
      canvas.style.touchAction=active?'none':'pan-y pinch-zoom';
      canvas.style.cursor=active?'crosshair':'grab';
      if(active){camera=null;setSpin(false);onArea({hint:'Drag a loop on the globe. A tap still selects one cell.'});}
      else areaReport();
      stroke=[];schedule();
    }
    drawButton.addEventListener('click',()=>setDrawing(!drawing));
    function clearArea(){outline=null;selected=[];setDrawing(false);}
    function finishArea() {
      const line=stroke.slice();
      selected=[];
      const cols=longitudes.length;
      latitudes.forEach((lat,r)=>{
        const w=Math.cos(lat*rad);
        longitudes.forEach((lon,c)=>{
          if(d3.geoDistance(center,[lon,lat])<Math.PI/2 && d3.polygonContains(line,projection([lon,lat]))) selected.push([r*cols+c,w]);
        });
      });
      const ring=[...line,line[0]].map(p=>projection.invert(p));
      outline={type:'Polygon',coordinates:[ring]};
      if(d3.geoArea(outline)>2*Math.PI)ring.reverse();
      setDrawing(false);
      if(!selected.length)onArea({hint:'No cell centers inside this loop. Draw a larger area.'});
    }
    function draw(now) {
      frame = 0;
      if (!radius || !width || !height) return;
      if (camera) {
        const t = reducedMotion.matches ? 1 : fraction(now, camera.start, camera.duration);
        center = [wrapLon(camera.from[0] + camera.dLon * t), camera.from[1] + camera.dLat * t];
        if (t === 1) camera = null;
      }
      if (spinning && visible && !camera && !pointer && lastTime) center[0] = wrapLon(center[0] + Math.min(80,now-lastTime)*.005);
      lastTime = now;
      projection.rotate([-center[0], -center[1]]);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, width, height);
      context.lineJoin = 'round';
      context.save();
      context.beginPath();
      context.arc(cx, cy, radius, 0, 2 * Math.PI);
      context.clip();
      const ground = context.createRadialGradient(cx - radius * .31, cy - radius * .4, 0, cx, cy, radius * 1.25);
      ground.addColorStop(0, '#2b3740'); ground.addColorStop(.75, '#202c35'); ground.addColorStop(1, '#111e29');
      context.fillStyle = ground;
      context.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
      const { edges, coast, guides } = geographicPaths();
      context.fillStyle = 'rgba(219,233,228,.17)';
      context.fill(coast);
      context.strokeStyle = 'rgba(210,223,224,.19)';
      context.lineWidth = .6;
      context.stroke(guides);
      drawPoints(now);
      context.strokeStyle = 'rgba(229,235,228,.37)';
      context.lineWidth = .55;
      context.stroke(edges);
      context.strokeStyle = 'rgba(237,242,220,.83)';
      context.lineWidth = Math.max(.9, radius * .004);
      context.stroke(coast);

      if (Number.isFinite(latitude)) {
        const line = { type: 'LineString', coordinates: d3.range(-180, 181, 2).map(lon => [lon, latitude]) };
        trace(line, 'rgba(15,28,37,.8)', 3);
        context.setLineDash([4, 3]);
        trace(line, '#fff6cf', 1.5);
        context.setLineDash([]);
        const progress=(now-sweepStart)/760;
        if(progress>=0 && progress<1 && !reducedMotion.matches){
          const tip=center[0]-95+190*d3.easeSinInOut(progress);
          const trail={type:'LineString',coordinates:d3.range(-36,1,2).map(offset=>[tip+offset,latitude])};
          context.save();
          context.globalAlpha=Math.sin(progress*Math.PI);
          context.shadowColor='#ffae72';context.shadowBlur=8;
          trace(trail,'#fff0cc',3);
          context.restore();
        }
      }
      if (place && d3.geoDistance(center, [place.longitude, place.latitude]) < Math.PI / 2) {
        const [x, y] = projection([place.longitude, place.latitude]);
        context.beginPath(); context.arc(x, y, 6.5, 0, Math.PI * 2);
        context.fillStyle = '#12212c'; context.fill();
        context.lineWidth = 1.75; context.strokeStyle = '#fff6cf'; context.stroke();
        context.beginPath(); context.arc(x, y, 2.5, 0, Math.PI * 2);
        context.fillStyle = '#fff6cf'; context.fill();
      }
      if(outline){context.beginPath();path(outline);context.fillStyle='rgba(255,225,153,.24)';context.fill();trace(outline,'#ffe9aa',1.8);}
      if(stroke.length){
        context.beginPath();stroke.forEach(([x,y],i)=>i?context.lineTo(x,y):context.moveTo(x,y));
        context.fillStyle='rgba(255,225,153,.18)';context.fill('evenodd');context.strokeStyle='#ffe9aa';context.lineWidth=2.5;context.stroke();
      }
      context.restore();
      context.beginPath();
      context.arc(cx, cy, radius, 0, Math.PI * 2);
      context.strokeStyle = 'rgba(200,218,219,.55)';
      context.lineWidth = .75;
      context.stroke();
      if (camera || blend || (spinning && visible) || (!reducedMotion.matches && now-sweepStart<760)) schedule();
    }

    const coordinates = event => d3.pointer(event, canvas);
    const onGlobe = ([x, y]) => (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
    function pick([x, y]) {
      const [lon, lat] = projection.invert([x, y]);
      onPick?.({ latitude: clampLat(lat), longitude: wrapLon(lon) });
    }
    canvas.addEventListener('pointerdown', event => {
      if (pointer || !event.isPrimary || event.button !== 0) return;
      const start = coordinates(event);
      if (!onGlobe(start)) return;
      setSpin(false);
      camera = null;
      pointer = { id: event.pointerId, start, center: center.slice(), moved: false };
      if(drawing)stroke=[start];
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = 'grabbing';
    });
    canvas.addEventListener('pointermove', event => {
      if (!pointer || pointer.id !== event.pointerId) return;
      const [x, y] = coordinates(event);
      const dx = x - pointer.start[0], dy = y - pointer.start[1];
      if (!pointer.moved && Math.hypot(dx, dy) < 4) return;
      if (!drawing && event.pointerType==='touch' && Math.abs(dy)>Math.abs(dx)) {
        pointer.moved=true;
        return;
      }
      pointer.moved = true;
      if(drawing){
        if(onGlobe([x,y]) && Math.hypot(x-stroke.at(-1)[0],y-stroke.at(-1)[1])>=2)stroke.push([x,y]);
        schedule();return;
      }
      const speed = 80 / radius;
      center = [wrapLon(pointer.center[0] - dx * speed), clampLat(pointer.center[1] + dy * speed)];
      schedule();
    });
    function release(event) {
      if (!pointer || event.pointerId !== pointer.id) return;
      const point = coordinates(event);
      const selected = !pointer.moved && event.type === 'pointerup' && onGlobe(point);
      pointer = null;
      canvas.style.cursor = 'grab';
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      if (selected) {clearArea();pick(point);}
      else if(drawing && stroke.length>=3 && event.type==='pointerup')finishArea();
      else if(drawing)setDrawing(false);
    }
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, release);
    canvas.addEventListener('keydown', event => {
      const steps = { ArrowLeft: [-15, 0], ArrowRight: [15, 0], ArrowUp: [0, 15], ArrowDown: [0, -15] };
      if (steps[event.key]) {
        event.preventDefault();
        setSpin(false);
        const [lon, lat] = camera?.target || center;
        const [dx, dy] = steps[event.key];
        focus([lon + dx, lat + dy]);
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onPick?.({ latitude: center[1], longitude: center[0] });
      }
    });
    new ResizeObserver(resize).observe(host);
    resize();
    return {
      screenSamples() {
        const rect=canvas.getBoundingClientRect();
        const coords=[];
        for(let sample=0;sample<indices.length;sample+=9) {
          const index=indices[sample], lon=longitudes[index%longitudes.length], lat=latitudes[Math.floor(index/longitudes.length)];
          if(d3.geoDistance(center,[lon,lat])>=Math.PI/2)continue;
          const [x,y]=projection([lon,lat]);
          if(x>=0 && x<=width && y>=0 && y<=height)coords.push({lon,lat,index,x:rect.left+x,y:rect.top+y});
        }
        return coords;
      },
      update(options = {}) {
        if(options.trace)sweepStart=performance.now();
        if (options.season && values[options.season] && season !== options.season) {
          const now = performance.now();
          blend = reducedMotion.matches ? null : { from: currentValues(now), start: now };
          season = options.season;
          if(selected.length)areaReport();
        }
        if ('latitude' in options) latitude = options.latitude;
        if ('place' in options) place = options.place;
        if (options.view) focus(options.view);
        schedule();
      },
      clearArea,
      onSpin(listener) { spinListener = listener; listener(spinning); },
      stopSpin() { setSpin(false); },
      toggleSpin() { setSpin(!spinning); },
      zoom(factor) {
        zoomLevel = Math.max(.7,Math.min(3,zoomLevel*factor));
        previousSize = null; resize();
      },
      turn(degrees) {
        setSpin(false);
        const [lon, lat] = camera?.target || center;
        focus([lon + degrees, lat]);
      }
    };
  };
})();
