'use strict';
const one = (selector,root = document) => root.querySelector(selector);
const all = (selector,root = document) => Array.from(root.querySelectorAll(selector));
const listen = (selector,event,cb) => one(selector).addEventListener(event,cb);
const label = (node,text) => node.setAttribute('aria-label',text);
const current = (node,active) => {
  if (active) node.setAttribute('aria-current','true');
  else node.removeAttribute('aria-current');
};
const icon = (node,id) => one('use',node).setAttribute('href','#'+id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const loadingSmall = matchMedia('(max-width:760px)').matches || navigator.connection?.saveData;
let en = new URLSearchParams(location.search).get('lang') === 'en';
const tr = (cn,eng) => en ? eng : cn;
const isArticle = !!one('.doc');
const playingAllowed = () => !document.hidden && !one('dialog[open]');
const lazy = new IntersectionObserver(entries => {
  entries.forEach(({target:v,isIntersecting})=>{
    if(!isIntersecting) return;
    if (v.dataset.poster && !v.poster) v.poster=v.dataset.poster;
    lazy.unobserve(v);
  });
},{rootMargin:'300px 180px'});
all('[data-poster]:not(dialog video)').forEach(v=>lazy.observe(v));
const safePlay = async (el, fail) => {
  try { await el.play(); }
  catch(err) { if(err.name!=='AbortError')fail?.(err); }
};
// Three renders of one camera, one recorded pose, one simulation step.
const samples=all('[data-sample]'),passes=all('[data-layer]');
const breakdown = [
  ['保留建筑网格、基础贴图和光照。机器人与场景几何仍由引擎实时绘制。','The renderer draws the mesh, materials, lighting and moving robot.'],
  ['对准拍摄方向的墙面和踏步能接住实拍细节，背面仍显示基础材质。','Surfaces facing a source camera can receive its detail. Hidden surfaces retain their materials.'],
  ['门帘、玻璃和地面由局部高斯补充细节，机身的遮挡关系由场景深度决定。','Local splats resolve the curtain, glazing and floor. Depth testing preserves occlusion by the moving robot.'],
  ['中庭的反射随视角变化。窗框与远景存在少量配准偏差。','Atrium reflections change with viewpoint. Small registration errors remain at distant edges.'],
  ['折返梯的踏面纹理来自附近机位。机器人脚下仍用有明确高度的实体踏步。','Local views restore surface detail. Solid step geometry supports the feet.'],
  ['走廊尽头和画框反光区域仍有模糊和重影。','Blur and ghosting persist in distant reflections and framed pictures.']
];
let sampleIndex=0,passIndex=2,passRequest=0;
function updatePass() {
  samples.forEach((button,i)=>current(button,i===sampleIndex));
  passes.forEach((button,i)=>current(button,i===passIndex));
  one('#pass-info').textContent=tr(...breakdown[passIndex===2?2+sampleIndex:passIndex]);
  one('#pass-image').alt=samples[sampleIndex].textContent+' · '+one('span',passes[passIndex]).textContent;
}
async function selectPass() {
  const generation=++passRequest;
  updatePass();
  const image=new Image();
  image.src='media/stage-'+samples[sampleIndex].dataset.sample+'-'+passes[passIndex].dataset.layer+'.webp';
  try {
    await image.decode();
    if(generation===passRequest)one('#pass-image').src=image.src;
  } catch {
    if(generation===passRequest)one('#pass-info').textContent=tr('图像未能载入，请重试。','Image unavailable. Please try again.');
  }
}
samples.forEach((el,i)=>el.onclick=()=>{sampleIndex=i;selectPass();});
passes.forEach((el,i)=>el.onclick=()=>{passIndex=i;selectPass();});
// Render measured, millimetre-quantized policy inputs. The chart never invents
// samples between frames. Coordinates are (forward, left) in the yaw frame.
const ascent = one('#ascent'), scrub = one('#seek'), grid = one('#grid');
const context = grid.getContext('2d');
let telemetry,traceReady,step=0,frameHandle;
const shades = [[233,240,248],[162,198,231],[66,145,209],[20,63,125]];
function shade(height,factor=1) {
  const level = Math.max(0,Math.min(3,(height+1000)/550));
  const a = Math.min(2,Math.floor(level));
  return 'rgb('+shades[a].map((v,k) => Math.round((v+(shades[a+1][k]-v)*(level-a))*factor)).join(',')+')';
}
function drawGrid() {
  if (!telemetry || !grid.clientWidth) return;
  const c=context, w=grid.clientWidth,h=grid.clientHeight, d=Math.min(2,devicePixelRatio||1);
  if (grid.width !== Math.round(w*d) || grid.height !== Math.round(h*d)) {
    grid.width=Math.round(w*d); grid.height=Math.round(h*d);
  }
  c.setTransform(d,0,0,d,0,0);
  c.clearRect(0,0,w,h);
  const {mm} = telemetry.samples[step];
  const size=Math.min((w-38)/25,(h-90)/16.7);
  c.translate(w*.5,h*.5-1.23*size);
  c.scale(size,size);
  const point=(x,y,z)=>[x-y*.92-3.15, 5.55-x*.44-y*.46-z*.0034];
  function polygon(points,color,outline='#f9fbffa8') {
    c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
    c.fillStyle=color;c.fill();
    if(outline){c.lineWidth=.038;c.strokeStyle=outline;c.stroke();}
  }
  // Draw far to near. Adjacent cell walls reveal the steps and clipped returns.
  for(let x=14;x>=0;x--)for(let y=8;y>=0;y--){
    const z=mm[x*9+y],u=.49;
    const a=point(x-u,y-u,z),b=point(x+u,y-u,z),e=point(x+u,y+u,z),f=point(x-u,y+u,z);
    const front=x>0?mm[(x-1)*9+y]:-1040;
    const right=y>0?mm[x*9+y-1]:-1040;
    if(z>front) polygon([f,a,point(x-u,y-u,front),point(x-u,y+u,front)],shade(z,.60));
    if(z>right) polygon([a,b,point(x+u,y-u,right),point(x-u,y-u,right)],shade(z,.80));
    polygon([a,b,e,f],shade(z));
  }
  const [ox,oy]=point(4,4,mm[40]);
  c.lineWidth=.085;c.strokeStyle='#222831';
  c.beginPath();c.moveTo(ox,oy);c.lineTo(ox,oy-2.38);c.stroke();
  c.beginPath();c.ellipse(ox,oy,.58,.31,0,0,2*Math.PI);c.stroke();
  for(let k=0;k<4;k++) {
    const x=ox-.58+k*.31;
    const base=oy-2.2-(k===0||k===3?.33:0);
    c.fillStyle='#222831';c.fillRect(x,oy-3.75,.238,base-oy+3.75);
  }
  c.save();c.translate(...point(14,4,870));c.rotate(-.414);
  c.beginPath(); c.moveTo(-1,0);c.lineTo(1,0);c.moveTo(.48,-.37);c.lineTo(1,0);c.lineTo(.48,.37);
  c.strokeStyle='#222831';c.lineWidth=.10;c.stroke();c.restore();
}
function sampleFrame(i) {
  if (!telemetry) return;
  step = Math.max(0,Math.min(telemetry.samples.length-1,i));
  scrub.value=step;
  one('#clock').textContent=(step/telemetry.hz).toFixed(2);
  scrub.setAttribute('aria-valuetext', (step/telemetry.hz).toFixed(2)+tr(' 秒',' s'));
  drawGrid();
}
function loadScan() {
  if (!traceReady) traceReady=fetch('media/stairs.json').then(r=>{
    if(!r.ok)throw Error('Missing measurements');return r.json();
  }).then(data=>{
    telemetry=data;sampleFrame(+scrub.value);
  }).catch(()=>{
    one('#scan-play').disabled = scrub.disabled=true;
    one('.figure-note,#measured figcaption').textContent=tr('未能载入测量记录，请刷新重试。','Unable to load measurements. Please refresh.');
  });
  return traceReady;
}
function watchClock() {
  const paint = time => {
    if (!telemetry || ascent.paused) return;
    const i=Math.floor(time*telemetry.hz+.001);
    if (i!==step) sampleFrame(i);
  };
  if ('requestVideoFrameCallback' in ascent) {
    ascent.cancelVideoFrameCallback(frameHandle || 0);
    const tick=(_,frame) => {
      if (ascent.paused) return;
      paint(frame.mediaTime);
      frameHandle=ascent.requestVideoFrameCallback(tick);
    };
    frameHandle=ascent.requestVideoFrameCallback(tick);
  } else {
    cancelAnimationFrame(frameHandle);
    const tick=()=>{
      if (ascent.paused) return;
      paint(ascent.currentTime); frameHandle=requestAnimationFrame(tick);
    };
    frameHandle=requestAnimationFrame(tick);
  }
}
function scanIcon() {
  const button=one('#scan-play');
  label(button,ascent.paused?tr('播放地形采样','Play scan'):tr('暂停地形采样','Pause scan'));
  icon(button,ascent.paused?'play-tri':'pause-bars');
}
function loadClimb() {
  if (!ascent.getAttribute('src')) {
    // A cold seek with preload=none can update currentTime without decoding a frame.
    // Request video bytes only on the first play or scrub, even for a paused seek.
    ascent.preload='auto';
    ascent.src='media/climb-sm.mp4';
  }
  loadScan();
}
scrub.oninput = () => {
  ascent.pause(); loadClimb();
  const idx=+scrub.value;
  ascent.currentTime=(idx+.05)/25;
  sampleFrame(idx);
};
listen('#scan-play','click',() => {
  if (!ascent.paused) return ascent.pause();
  loadClimb();
  if (step===+scrub.max) ascent.currentTime=0;
  ascent.play().catch(() => scanIcon());
});
ascent.onplay=()=>{scanIcon();watchClock();};
ascent.onpause=scanIcon;
ascent.onended=()=>sampleFrame(+scrub.max);
new ResizeObserver(drawGrid).observe(grid);
const scanObserver = new IntersectionObserver(([entry])=>{
  if (!entry.isIntersecting) return;
  loadScan(); scanObserver.disconnect();
},{rootMargin:'400px'});
scanObserver.observe(grid);
new IntersectionObserver(([e])=>{
  if(!e.isIntersecting)ascent.pause();
},{rootMargin:'80px'}).observe(ascent);
function stopMedia(){
  all('video').forEach(v=>{if(!v.paused)v.pause();});
}
function syncVisibility(){
  if(!playingAllowed())stopMedia();
  document.dispatchEvent(new Event('mediachange'));
}
document.addEventListener('visibilitychange',syncVisibility);
addEventListener('pagehide', stopMedia);
addEventListener('pageshow', e=>{if(e.persisted)syncVisibility();});
all('dialog').forEach(dlg=>{
  dlg.addEventListener('close',syncVisibility);
  dlg.addEventListener('click',e=>{
    if(e.target!==dlg)return;
    const r=dlg.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close();
  });
});

// The small plate is composed for inline reading. Open its full SVG on demand.
{
  const titles={
    system:['从手机视频到机器人通行','From phone video to robot traversal'],
    pipeline:['外观与几何配准','Appearance and geometry'],
    anatomy:['四柱与关节','The four columns and their joints'],
    retarget:['从关键姿态到挥手轨迹','From key poses to a wave'],
    rollref:['前翻参考与跟踪误差','Forward roll and tracking error'],
    experts:['两位专家的动作','The two experts’ skills'],
    policy:['在线蒸馏','Online distillation'],
    evolution:['全身策略的演进','How the whole-body policy evolves'],
    skills:['策略与专用控制器','Policy and dedicated controllers'],
    overview:['从西侧步道到 314 教室','From the west path to Room 314']
  };
  const box=one('#lightbox'),pan=one('.pan',box),image=one('#zoomed');
  const toggle=one('#toggle-size');
  let opener;
  function setDetail(show) {
    box.classList.toggle('natural',show);
    toggle.setAttribute('aria-pressed',String(show));
  }
  for(const fig of all('[data-diagram]')){
    const button=one('.plate-view',fig),preview=one('img',button);
    button.onclick=()=>{
      opener=button;
      one('#lightbox-title').textContent=tr(...titles[fig.dataset.diagram]);
      image.alt=preview.alt;
      image.src=preview.src;
      label(toggle,tr('查看细节','Show detail'));
      setDetail(false);
      box.showModal();
      pan.scrollTo(0,0);
      syncVisibility();
    };
  }
  toggle.onclick=e=>{
    if(box.classList.contains('natural')){
      setDetail(false);
      pan.scrollTo(0,0);
      return;
    }
    if(!image.naturalWidth)return;
    // Account for the margins around an object-fit:contain image. A keyboard
    // activation has no pointer position, so centre on the middle of the plate.
    const r=image.getBoundingClientRect();
    const scale=Math.min(r.width/image.naturalWidth,r.height/image.naturalHeight);
    const x=e.detail ? (e.clientX-r.left-r.width/2)/(scale*image.naturalWidth) : 0;
    const y=e.detail ? (e.clientY-r.top-r.height/2)/(scale*image.naturalHeight) : 0;
    setDetail(true);
    pan.scrollTo((.5+x)*image.clientWidth-pan.clientWidth/2,(.5+y)*image.clientHeight-pan.clientHeight/2);
  };
  one('#close-lightbox').onclick=()=>box.close();
  box.addEventListener('close',()=>{
    if(box.open)return;
    image.removeAttribute('src');
    opener?.focus({preventScroll:true});
    opener=null;
  });
}

// Keep the Chinese site usable without JavaScript. English is a local display option.
const localLinks = all('[data-local], a[href^="play/"]');
const localized = all('[data-en],[data-en-label],[data-en-alt]').map(node=>({
  node,zh:node.textContent,alt:node.getAttribute('alt'),label:node.getAttribute('aria-label')
}));
function translate() {
  document.documentElement.lang=tr('zh-CN','en');
  document.title=isArticle?tr('TARS comes to PKU · 技术报告','TARS comes to PKU · Technical report'):'TARS comes to PKU';
  for(const {node,zh,alt,label} of localized) {
    if (node.hasAttribute('data-en'))node.textContent=tr(zh,node.dataset.en);
    if (node.dataset.enAlt)node.alt=tr(alt,node.dataset.enAlt);
    if (node.dataset.enLabel)node.setAttribute('aria-label',tr(label,node.dataset.enLabel));
  }
  one('#lang').textContent=tr('EN','中文');
  label(one('#lang'),tr('Switch to English','切换至中文'));
  one('#lang').lang=tr('en','zh-CN');
  localLinks.forEach(link=>{
    const target=new URL(link.href);
    if(en)target.searchParams.set('lang','en');else target.searchParams.delete('lang');
    link.href=target.href;
  });
  all('a.pdf').forEach(link=>link.href='report'+tr('','-en')+'.pdf');
  all('[data-diagram]').forEach(fig=>{
    const stem='media/'+fig.dataset.diagram;
    const variant=small=>stem+(small?'-small':'')+tr('','-en')+'.svg';
    const source=one('source',fig),image=one('img',fig);
    if(source.getAttribute('srcset')!==variant(true))source.srcset=variant(true);
    if(image.getAttribute('src')!==variant(false))image.src=variant(false);
  });
  updatePass();scanIcon();sampleFrame(step);
  document.dispatchEvent(new Event('languagechange'));
}
one('#lang').onclick=()=>{
  en=!en;
  const url=new URL(location.href);
  if (en)url.searchParams.set('lang','en'); else url.searchParams.delete('lang');
  history.replaceState(null,'',url);
  translate();
};


