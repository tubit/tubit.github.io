(() => {
  'use strict';
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {position:'fixed', inset:'0', width:'100%', height:'100%', pointerEvents:'none', zIndex:'0'});
  document.body.prepend(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) { canvas.remove(); return; }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let width, height, pixelRatio, resizeFrame = 0, spiders = [], frame = 0, last = 0, color = '#303030';
  const random = (a,b) => a + Math.random()*(b-a);
  function circle(x,y,r) {
    ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
  }
  function create() {
    const radius = Math.min(95, Math.max(43, Math.min(width,height)*0.12))*random(.85,1.15);
    const s = {x:random(0,width), y:random(0,height), radius, angle:random(0,6.28), speed:random(9,22), phase:random(0,6.28), legs:[], pointer:null, settling:0};
    const handle = document.createElement('div');
    Object.assign(handle.style,{position:'fixed',width:'36px',height:'36px',borderRadius:'50%',transform:'translate(-50%,-50%)',touchAction:'none',cursor:'grab',zIndex:'0',background:'transparent'});
    document.body.append(handle);
    s.handle = handle;
    const count = 6 + 2 * (spiders.length % 2);
    for(let i=0;i<count;i++){
      const side = i % 2 === 0 ? -1 : 1;
      const row = Math.floor(i/2);
      const rows = Math.ceil(count/2);
      const a = side * (0.65 + row * (Math.PI-1.3)/(rows-1)) + random(-.12,.12);
      const reach = radius*random(.8,1.18);
      s.legs.push({a,reach,x:s.x+Math.cos(a)*reach,y:s.y+Math.sin(a)*reach,vx:0,vy:0});
    }
    handle.addEventListener('pointerdown', e=>{
      if(reduced.matches || s.pointer!==null || (e.pointerType==='mouse' && e.button!==0)) return;
      e.preventDefault(); s.pointer=e.pointerId; s.dx=s.x-e.clientX; s.dy=s.y-e.clientY;
      handle.setPointerCapture(e.pointerId); handle.style.cursor='grabbing';
      s.step=null;
      for(const f of s.legs) { f.vx=f.vy=0; f.lift=0; }
    });
    handle.addEventListener('pointermove',e=>{
      if(s.pointer!==e.pointerId)return;
      s.x=e.clientX+s.dx; s.y=e.clientY+s.dy;
    });
    function release(e){
      if(s.pointer!==e.pointerId)return;
      s.pointer=null; s.settling=1.1; handle.style.cursor='grab';
      s.x=Math.max(0,Math.min(width,s.x)); s.y=Math.max(0,Math.min(height,s.y));
    }
    for(const event of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(event,release);
    return s;
  }
  function resize(){
    resizeFrame=0;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const dpr=Math.min(devicePixelRatio||1,2);
    if(!w||!h||(w===width&&h===height&&dpr===pixelRatio))return;
    width=w;height=h;pixelRatio=dpr;
    canvas.width=Math.round(width*dpr); canvas.height=Math.round(height*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    if(!spiders.length){
      const count=Math.max(3,Math.min(7,Math.round(width*height/150000)));
      for(let i=0;i<count;i++)spiders.push(create());
      sync();
      return;
    }
    // Preserve the population and gait when mobile browser chrome resizes.
    for(const s of spiders){
      if(s.pointer===null){
        const dx=Math.max(0,Math.min(width,s.x))-s.x;
        const dy=Math.max(0,Math.min(height,s.y))-s.y;
        s.x+=dx;s.y+=dy;
        for(const f of s.legs){f.x+=dx;f.y+=dy;}
        if(s.step){
          const p=s.step;
          for(const k of ['fx','tx','x','bx'])p[k]+=dx;
          for(const k of ['fy','ty','y','by'])p[k]+=dy;
        }
      }
      if(!document.hidden&&!reduced.matches)draw(s);
    }
  }
  function queueResize(){
    if(!resizeFrame)resizeFrame=requestAnimationFrame(resize);
  }
  function draw(s){
    ctx.strokeStyle=ctx.fillStyle=color; ctx.lineWidth=1.2; ctx.lineCap='round'; ctx.lineJoin='round';
    for(const f of s.legs){
      const dx=f.x-s.x,dy=f.y-s.y,len=Math.hypot(dx,dy)||1;
      ctx.beginPath();ctx.moveTo(s.x+dx/len*8,s.y+dy/len*8);ctx.lineTo(f.x,f.y);ctx.stroke();
      circle(f.x,f.y,3.8+(f.lift||0)*1.5);
    }
    circle(s.x,s.y,9);
    ctx.save();ctx.translate(s.x,s.y);ctx.rotate(s.angle);ctx.fillStyle='#888';circle(3,-3,2);ctx.restore();
    s.handle.style.left=s.x+'px';s.handle.style.top=s.y+'px';
  }
  function tick(now){
    const dt=last?Math.min((now-last)/1000,.025):0;last=now;
    ctx.clearRect(0,0,width,height);
    for(const s of spiders){
      if(s.pointer===null){
        if(s.settling>0){
          s.settling=Math.max(0,s.settling-dt);
          for(const f of s.legs){
            const tx=s.x+Math.cos(f.a)*f.reach,ty=s.y+Math.sin(f.a)*f.reach;
            f.vx+=(90*(tx-f.x)-11*f.vx)*dt;f.vy+=(90*(ty-f.y)-11*f.vy)*dt;
            f.x+=f.vx*dt;f.y+=f.vy*dt;
            if(!s.settling){f.x=tx;f.y=ty;f.vx=f.vy=0;}
          }
        }else{
          if(!s.step){
            const stride=s.radius*.28;
            s.angle+=random(-.22,.22);
            const margin=Math.min(s.radius*.7,width/4,height/4);
            if(s.x+Math.cos(s.angle)*stride<margin||s.x+Math.cos(s.angle)*stride>width-margin)s.angle=Math.PI-s.angle;
            if(s.y+Math.sin(s.angle)*stride<margin||s.y+Math.sin(s.angle)*stride>height-margin)s.angle=-s.angle;
            const dx=Math.cos(s.angle)*stride,dy=Math.sin(s.angle)*stride;
            const bx=Math.max(margin,Math.min(width-margin,s.x+dx)),by=Math.max(margin,Math.min(height-margin,s.y+dy));
            // Select the foot furthest behind its next nominal position.
            const candidates=s.legs.map(f=>{
              const tx=bx+Math.cos(f.a)*f.reach,ty=by+Math.sin(f.a)*f.reach;
              return {f,tx,ty,error:Math.hypot(tx-f.x,ty-f.y)};
            }).sort((a,b)=>b.error-a.error);
            const {f,tx,ty}=candidates[0];
            s.step={f,fx:f.x,fy:f.y,tx,ty,x:s.x,y:s.y,bx:s.x+(bx-s.x)/s.legs.length,by:s.y+(by-s.y)/s.legs.length,t:0,duration:random(.16,.27),pull:random(.12,.2)};
          }
          const p=s.step;
          p.t+=dt;
          if(p.t<p.duration){
            const u=p.t/p.duration,e=u*u*(3-2*u);
            p.f.x=p.fx+(p.tx-p.fx)*e;p.f.y=p.fy+(p.ty-p.fy)*e;
            p.f.lift=Math.sin(Math.PI*u);
          }else{
            p.f.x=p.tx;p.f.y=p.ty;p.f.lift=0;
            const u=Math.min(1,(p.t-p.duration)/p.pull),e=u*u*(3-2*u);
            s.x=p.x+(p.bx-p.x)*e;s.y=p.y+(p.by-p.y)*e;
            if(u===1)s.step=null;
          }
        }
      }
      draw(s);
    }
    frame=requestAnimationFrame(tick);
  }
  function sync(){
    cancelAnimationFrame(frame);frame=0;last=0;
    ctx.clearRect(0,0,width,height);
    for(const s of spiders){
      s.handle.style.display=reduced.matches?'none':'block';
      if(document.hidden||reduced.matches){s.pointer=null;s.handle.style.cursor='grab';}
    }
    if(!document.hidden&&!reduced.matches)frame=requestAnimationFrame(tick);
  }
  function updateColor(){
    const rgb=getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g);
    color=rgb&&rgb.slice(0,3).reduce((a,b)=>a+Number(b),0)<330?'#bcbcbc':'#303030';
  }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change',updateColor);
  reduced.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('resize',queueResize);
  updateColor();resize();
})();
