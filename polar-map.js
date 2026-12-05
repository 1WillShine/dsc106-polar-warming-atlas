/* Map and matrix share one scale and the native temperature grid. */
window.createFlatMap = function(grid,world,heat,onSelect) {
  const canvas=document.getElementById('flat-map'),ctx=canvas.getContext('2d');
  const {width:w,height:h}=canvas;
  const projection=d3.geoEqualEarth().fitExtent([[12,12],[w-12,h-12]],{type:'Sphere'});
  const path=d3.geoPath(projection,ctx),sphere=new Path2D(d3.geoPath(projection)({type:'Sphere'}));
  const {latitudes,longitudes}=grid.grid;
  const cols=longitudes.length,nrows=latitudes.length;
  const palette=d3.range(256).map(i=>d3.rgb(heat(i*10/255)));
  const buckets=v=>Math.max(0,Math.min(255,Math.round(v*25.5)));
  const indexOf=(lon,lat)=>Math.min(nrows-1,Math.max(0,Math.floor((lat+90)*nrows/180)))*cols+
    Math.min(cols-1,Math.max(0,Math.floor((lon+180)*cols/360)));
  const cache=new Map();
  let period,band,pin;
  const months={annual:'Annual average',DJF:'December–February',MAM:'March–May',JJA:'June–August',SON:'September–November'};
  function raster(key){
    if(cache.has(key))return cache.get(key);
    const layer=document.createElement('canvas');layer.width=w;layer.height=h;
    const c=layer.getContext('2d'),image=c.createImageData(w,h),values=grid.warming[key];
    const top=projection([0,90])[1],bottom=projection([0,-90])[1];
    for(let y=Math.ceil(top);y<bottom;y++){
      const lat=projection.invert([w/2,y+.5])[1];
      const left=projection([-180,lat])[0],right=w-left;
      for(let x=Math.ceil(left);x+.5<right;x++){
        const lon=360*(x+.5-left)/(right-left)-180;
        const rgb=palette[buckets(values[indexOf(lon,lat)])],offset=4*(y*w+x);
        image.data[offset]=rgb.r;image.data[offset+1]=rgb.g;image.data[offset+2]=rgb.b;image.data[offset+3]=255;
      }
    }
    c.putImageData(image,0,0);cache.set(key,layer);return layer;
  }
  function paint(){
    ctx.clearRect(0,0,w,h);ctx.drawImage(raster(period),0,0);
    ctx.beginPath();path(world.land);ctx.strokeStyle='#382b2bb0';ctx.lineWidth=1.4;ctx.stroke();
    ctx.beginPath();path(d3.geoGraticule().step([30,30])());ctx.strokeStyle='#51453745';ctx.lineWidth=.7;ctx.stroke();
    ctx.save();ctx.clip(sphere);
    const yNorth=projection([0,band.latitude_max])[1],ySouth=projection([0,band.latitude_min])[1];
    for(const y of [yNorth,ySouth]){
      ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.strokeStyle='#122935';ctx.lineWidth=2.8;ctx.stroke();
      ctx.strokeStyle='#fff8dd';ctx.lineWidth=1.2;ctx.setLineDash([5,4]);ctx.stroke();ctx.setLineDash([]);
    }
    if(pin){const [x,y]=projection(pin);ctx.beginPath();ctx.arc(x,y,5,0,2*Math.PI);ctx.fillStyle='#10252d';ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=2;ctx.stroke();}
    ctx.restore();
  }
  function show(key,region,point){
    period=key;band=region;pin=point;
    document.getElementById('flat-period').textContent=months[key];
    const value=point && grid.warming[key][indexOf(...point)];
    document.getElementById('flat-reading').textContent=point ?
      'Selected model cell · '+Math.abs(point[1]).toFixed(1)+'°'+(point[1]<0?'S':'N')+', '+Math.abs(point[0]).toFixed(1)+'°'+(point[0]<0?'W':'E')+' · '+d3.format('+.2f')(value)+'°C' :
      'Outlined band · '+band.label+'   /   Select a place for its grid-cell value.';
    canvas.setAttribute('aria-label',months[key]+' warming across the world. Highlighted band '+band.label+'.');
    paint();
  }
  canvas.addEventListener('click',e=>{
    const rect=canvas.getBoundingClientRect();
    const xy=[(e.clientX-rect.left)*w/rect.width,(e.clientY-rect.top)*h/rect.height];
    if(!ctx.isPointInPath(sphere,...xy))return;
    const [lon,lat]=projection.invert(xy),i=indexOf(lon,lat);
    const point=[longitudes[i%cols],latitudes[Math.floor(i/cols)]];
    onSelect(point[1],point);
  });
  let ribbon;
  function connect(button,reverse) {
    ribbon?.interrupt().remove();
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const cell=button.getBoundingClientRect(),map=canvas.getBoundingClientRect();
    if(cell.bottom<0 || cell.top>innerHeight || map.bottom<0 || map.top>innerHeight)return;
    const shape=[],origin=[];
    // Walk the four edges of the same geographic strip and its summary cell.
    for(let side=0;side<4;side++)for(let i=0;i<16;i++){
      const t=i/16, u=[t,1,1-t,0][side],v=[0,t,1,1-t][side];
      const xy=projection([-180+360*u,band.latitude_max-v*(band.latitude_max-band.latitude_min)]);
      shape.push([map.left+xy[0]*map.width/w,map.top+xy[1]*map.height/h]);
      origin.push([cell.left+u*cell.width,cell.top+v*cell.height]);
    }
    const interpolate=d3.interpolateArray(origin,shape);
    const layer=d3.select(document.body).append('svg').attr('class','ridge-flight').attr('aria-hidden','true');
    ribbon=layer;
    const strip=layer.append('path').attr('stroke','#af6238').style('fill','#e8ab74').attr('fill-opacity',.18);
    layer.transition().duration(440).ease(d3.easeLinear).tween('band',()=>t=>{
      const k=d3.easeCubicInOut(reverse?1-t:t);
      strip.attr('d',d3.line()(interpolate(k))+'Z').attr('opacity',Math.sin(Math.PI*t));
    }).on('end',()=>layer.remove());
  }
  function unfold(samples,forward,offset,globeColor){
    const rect=canvas.getBoundingClientRect(),values=grid.warming[period];
    const points=samples.map(s=>{
      const xy=projection([s.lon,s.lat]);
      const a=[s.x,s.y-(forward?0:offset)],b=[rect.left+xy[0]*rect.width/w,rect.top+xy[1]*rect.height/h-(forward?offset:0)];
      return {a,b,color:heat(values[s.index]),start:globeColor(values[s.index])};
    });
    const overlay=document.createElement('canvas');
    overlay.className='map-unfold';overlay.setAttribute('aria-hidden','true');
    overlay.width=innerWidth;overlay.height=innerHeight;document.body.append(overlay);
    const c=overlay.getContext('2d');
    const timer=d3.timer(ms=>{
      const t=Math.min(1,ms/860),k=d3.easeCubicInOut(forward?t:1-t);
      c.clearRect(0,0,overlay.width,overlay.height);
      c.globalAlpha=Math.min(1,t*9,(1-t)*6);
      for(const {a,b,color,start} of points){
        const x=a[0]+(b[0]-a[0])*k,y=a[1]+(b[1]-a[1])*k;
        c.fillStyle=k<.5?start:color;c.fillRect(x-1.2,y-1.2,2.4,2.4);
      }
      if(t===1)stop();
    });
    function stop(){timer.stop();overlay.remove();}
    return stop;
  }
  return {show,connect,unfold,period:()=>period};
};
