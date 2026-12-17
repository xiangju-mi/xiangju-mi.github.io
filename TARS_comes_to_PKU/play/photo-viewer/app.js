import * as THREE from 'three';
import {SparkRenderer, SplatMesh} from '@sparkjsdev/spark';

const get = id => document.getElementById(id);
const following = new URLSearchParams(location.search).get('follow') === '1';
const embedded = following && parent !== window;
const picker = get('select');
const canvas = get('view'), slider = get('time'), frame = get('frame');
const status = document.querySelector('.status');
const clamp = THREE.MathUtils.clamp;
const cvToGl = new THREE.Matrix4().makeScale(1,-1,-1);
const stage = new THREE.Scene();
stage.background = new THREE.Color(0x000000);
const camera = new THREE.PerspectiveCamera(60, 9/16, .003, 2000);
const basePosition = new THREE.Vector3(), baseRotation = new THREE.Quaternion();
const orientation = new THREE.Quaternion(), move = new THREE.Vector3();
const unitScale = new THREE.Vector3();
let renderer, spark, active, mesh, controller, selected, loaded = false, generation = 0, clock = 0;
let regions = new Map(), pendingFollow, parentDelta = {};
let suspended=false, cameraFailed=false, resume;
const offset = {yaw:0,pitch:0,side:0,forward:0,height:0};

function notify(state) {
  document.body.dataset.state = state;
  if (embedded) parent.postMessage({type:'pku-photo-state',state,region:selected},location.origin);
}
function message(text,state) { status.textContent=text; notify(state); }
function retryButton(label,run) {
  const button=document.createElement('button');
  button.textContent=label;button.onclick=run;status.append(button);
}
function fmt(t){return Math.floor(t/60)+':'+(t%60).toFixed(2).padStart(5,'0');}
function clearOffsets(){for(const k of Object.keys(offset)) offset[k]=0;}
function interpolate(t) {
  const rows=active.trajectory;
  let lo=0,hi=rows.length-1;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(rows[mid].t<=t)lo=mid;else hi=mid;}
  const a=rows[lo],b=rows[hi],f=clamp((t-a.t)/(b.t-a.t || 1),0,1);
  basePosition.lerpVectors(a.p,b.p,f);
  baseRotation.slerpQuaternions(a.q,b.q,f);
  return a;
}
function pose() {
  if(!active)return;
  const r=interpolate(clock), k=r.K;
  camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(r.h/(2*k[0])));
  camera.aspect=r.w/r.h;
  camera.updateProjectionMatrix();
  camera.projectionMatrix.elements[8]=1-2*k[1]/r.w;
  camera.projectionMatrix.elements[9]=2*k[2]/r.h-1;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  const delta=following ? parentDelta : {};
  const yaw=offset.yaw+(delta.yaw||0);
  orientation.setFromEuler(new THREE.Euler(offset.pitch,yaw,0,'YXZ'));
  camera.quaternion.copy(baseRotation).multiply(orientation);
  const units=active.unitsPerMeter;
  move.set(-(offset.side+(delta.side||0))*units,(offset.height+(delta.height||0))*units,
           -(offset.forward+(delta.forward||0))*units).applyQuaternion(baseRotation);
  camera.position.copy(basePosition).add(move);
  camera.updateMatrixWorld(true);
  requestDraw();
  get('clock').textContent=fmt(clock);
  canvas.dataset.time=clock.toFixed(4);
  canvas.dataset.region=active.id;
  canvas.dataset.position=camera.position.toArray().map(v=>v.toFixed(5)).join(',');
}
function initializeRegion(r) {
  r.cameras.sort((a,b)=>a.t-b.t);
  // Keep the calibrated anchor spacing for manual offsets. Additional
  // poses share the anchor intrinsics and only refine the path in between.
  r.trajectory = r.intermediates
    ? [...r.cameras, ...r.intermediates.map(p=>({...r.cameras[0], ...p}))].sort((a,b)=>a.t-b.t)
    : r.cameras;
  for(const c of r.trajectory){
    const m=new THREE.Matrix4().set(...c.w2c.flat(),0,0,0,1).invert().multiply(cvToGl);
    c.p=new THREE.Vector3();c.q=new THREE.Quaternion();m.decompose(c.p,c.q,unitScale);
  }
  const speeds=[];
  for(let i=1;i<r.cameras.length;i++){
    const a=r.cameras[i-1],b=r.cameras[i],dt=b.t-a.t;
    if(dt>=.12 && dt<=2.5) speeds.push(a.p.distanceTo(b.p)/dt);
  }
  speeds.sort((a,b)=>a-b);
  const mid=Math.floor(speeds.length/2);
  r.unitsPerMeter=(speeds[mid]||.15)/1.1;
  r.first=r.cameras[0].t;r.last=r.cameras.at(-1).t;
}
function seek(t){
  if(!active)return;
  clock=clamp(t,active.first,active.last);slider.value=String(clock);pose();
}
function releaseMesh(){
  if(mesh){stage.remove(mesh);mesh.dispose();mesh=null;}
}
async function choose(id, time) {
  if(suspended){resume=()=>choose(id,time);return;}
  const region=regions.get(id);
  if(!region){message('这个区段没有可用实拍重建','unavailable');return;}
  if(id===selected && active){seek(time ?? region.defaultTime);return;}
  const gen=++generation;
  controller?.abort();controller=new AbortController();
  releaseMesh();
  selected=id;active=region;loaded=false;clearOffsets();canvas.style.opacity='0';
  // Keep large projected splats on the measured walls near the frame edge.
  const extended = id==='stair_turn';
  spark.clipXY = extended ? 2.3 : 1.4;
  spark.maxPixelRadius = extended ? 1024 : 512;
  const size=(region.bytes/1e6).toFixed(1);
  message('正在读取并校验'+region.label+' · '+size+' MB','loading');
  picker.value=id;
  get('region').textContent=region.label;
  get('index').textContent=String(picker.selectedIndex+1).padStart(2,'0')+' / '+String(regions.size).padStart(2,'0');
  get('anchors').textContent=region.cameras.length;
  get('size').textContent=size;
  get('reset').disabled=true;
  for(const b of document.querySelectorAll('nav button')) b.setAttribute('aria-current',String(b.dataset.region===id));
  slider.min=String(region.first);slider.max=String(region.last);slider.disabled=false;
  get('start').textContent=fmt(region.first);get('end').textContent=fmt(region.last);
  seek(time ?? region.defaultTime);
  try {
    const integrity='sha256-'+btoa(region.sha256.replace(/../g,b=>String.fromCharCode(parseInt(b,16))));
    const response=await fetch(region.file,{signal:controller.signal,integrity});
    if(!response.ok) throw Error('HTTP '+response.status);
    const bytes=await response.arrayBuffer();
    if(gen!==generation)return;
    status.textContent='正在解码'+region.label+' · '+region.splats.toLocaleString('zh-CN')+' 个高斯';
    const candidate=new SplatMesh({fileBytes:new Uint8Array(bytes),fileType:'spz',editable:false,raycastable:false});
    await candidate.initialized;
    if(gen!==generation){candidate.dispose();return;}
    status.textContent='正在生成'+region.label+'的首帧…';
    mesh=candidate;stage.add(mesh);pose();
  }catch(error){
    if(gen!==generation||error.name==='AbortError')return;
    // Keep the failed selection in follow mode. A repeated pose must not
    // retry the same damaged payload on every simulation tick.
    selected=following?id:null;active=null;
    message('无法读取此区域。请检查本地模型和 WebGL2 后重试。','error');
    retryButton('重新加载',()=>choose(id,clock));
    console.error('3D model loading failed',error);
  }
}
function acceptFollow(data) {
  if(!regions.size){pendingFollow=data;return;}
  if(suspended){resume=()=>acceptFollow(data);return;}
  if(!regions.has(data.region) || !Number.isFinite(data.s)){
    ++generation;controller?.abort();selected=null;active=null;loaded=false;canvas.style.opacity='0';
    message('当前路段没有已配准的实景','unavailable');return;
  }
  parentDelta={};
  for(const [key,limit] of [['yaw',Math.PI],['side',2],['forward',3],['height',2]]){
    parentDelta[key]=Number.isFinite(data[key])?clamp(data[key],-limit,limit):0;
  }
  if(selected!==data.region) choose(data.region,data.s);
  else seek(data.s);
}
window.addEventListener('message',e=>{
  if(following && e.origin===location.origin && e.source===parent && e.data?.type==='pku-route-camera')acceptFollow(e.data);
});
picker.addEventListener('change',()=>choose(picker.value));
function step(direction){
  picker.selectedIndex=(picker.selectedIndex+direction+regions.size)%regions.size;
  choose(picker.value);
}
get('prev').onclick=()=>step(-1);
get('next').onclick=()=>step(1);
slider.addEventListener('input',()=>{clearOffsets();seek(Number(slider.value));});
get('reset').addEventListener('click',()=>{clearOffsets();pose();});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
const pointers=new Map();
function pointerState(){
  const p=[...pointers.values()],a=p[0],b=p[1]||p[0];
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y),two:p.length>=2};
}
canvas.addEventListener('pointerdown',e=>{
  canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
});
canvas.addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId)||!loaded)return;
  const before=pointerState();pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  const after=pointerState(),dx=after.x-before.x,dy=after.y-before.y;
  if(e.shiftKey||e.buttons===2||after.two){
    offset.side=clamp(offset.side+dx*.005,-1.1,1.1);
    offset.height=clamp(offset.height+dy*.005,-.8,.8);
    if(after.two)offset.forward=clamp(offset.forward+(after.d-before.d)*.007,-1.2,1.2);
  }else{
    offset.yaw=clamp(offset.yaw-dx*.004,-.60,.60);
    offset.pitch=clamp(offset.pitch-dy*.004,-.40,.40);
  }
  pose();
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>pointers.delete(e.pointerId));
canvas.addEventListener('wheel',e=>{e.preventDefault();offset.forward=clamp(offset.forward-e.deltaY*.002,-1.2,1.2);pose();},{passive:false});
function installSpark(){
  spark=new SparkRenderer({renderer,sortRadial:false,enableLod:false,onDirty:requestDraw});
  stage.add(spark);
}
function releaseSpark(){
  if(!spark)return;
  stage.remove(spark);spark.dispose();spark=null;
}
function interrupted(){
  message(cameraFailed ? '实拍窗口的 WebGL 已中断，相机数据也未能载入。'
                       : '实拍窗口的 WebGL 已中断，恢复后会自动继续。','error');
  retryButton('重载实拍窗口',()=>location.reload());
}
// No regions can mean either an in-flight request or a failed one.
// WebGL restoration must not turn the latter into an endless wait.
function cameraError(){
  if(suspended){interrupted();return;}
  message('无法读取或校验相机数据。请检查本地服务与文件。','error');
  retryButton('重试加载',loadCameras);
}
async function loadCameras(){
  cameraFailed=false;
  message('正在加载相机数据…','loading');
  let cameras;
  try{
    const response=await fetch('regions.json',{integrity:'sha256-VmLBVCxWfT+das9CzEmMJ+kTrsUVX01/vfwBjMOu4l0='});
    if(!response.ok)throw Error('HTTP '+response.status);
    cameras=await response.json();
  }catch(error){
    cameraFailed=true;
    cameraError();console.error('Camera manifest unavailable',error);return;
  }
  picker.replaceChildren();
  for(const r of cameras){
    initializeRegion(r);regions.set(r.id,r);
    picker.add(new Option(String(regions.size).padStart(2,'0')+'　'+r.label,r.id));
    const b=document.createElement('button');b.type='button';b.dataset.region=r.id;b.textContent=r.label;
    b.onclick=()=>{parentDelta={};choose(r.id);};document.querySelector('nav').append(b);
  }
  picker.disabled=get('prev').disabled=get('next').disabled=false;
  // The simulation can start in any region. Avoid a 14.6 MB portal request
  // and its decode while waiting for the first actual robot position.
  if(following && pendingFollow)acceptFollow(pendingFollow);
  else if(embedded){if(!suspended)message('等待机器人位置…','loading');}
  else await choose('portal');
}
// A static survey needs a new frame on a view change and when Spark
// completes a sort. Coalesce both into one draw on the browser clock.
let frameRequest=0;
function requestDraw(){
  if(!frameRequest && !suspended) frameRequest=requestAnimationFrame(draw);
}
// The same-origin comparison page can ask for a fresh drawing buffer
// just before its one-pixel handoff probe. Between probes the view sleeps.
if(embedded)canvas.addEventListener('pku-photo-redraw',requestDraw);
function draw(){
  frameRequest=0;
  if(!mesh || suspended || renderer.getContext().isContextLost())return;
  renderer.render(stage,camera);
  // An older region's sort can finish after a switch. Wait for this mesh.
  if(active && !loaded && spark.activeSplats>0 && spark.display.mapping.some(m=>m.node===mesh)){
    loaded=true;canvas.style.opacity='1';get('reset').disabled=false;
    message('','ready');
  }
}
async function start(){
  try{
    renderer=new THREE.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'});
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setClearColor(0,1);
    installSpark();
    // A failed depth fence can reject before webglcontextlost is dispatched.
    // Retire that sort's owner first, then let Spark handle its own rejection.
    const read=renderer.readRenderTargetPixelsAsync.bind(renderer);
    renderer.readRenderTargetPixelsAsync=(...args)=>{
      const owner=spark;
      return read(...args).catch(error=>{
        if(error===undefined && owner===spark && renderer.getContext().isContextLost())releaseSpark();
        throw error;
      });
    };
    canvas.addEventListener('webglcontextlost',event=>{
      event.preventDefault();
      suspended=true;loaded=false;pointers.clear();canvas.style.opacity='0';
      ++generation;controller?.abort();
      const id=selected, time=clock;
      resume=()=>(id || !embedded) ? choose(id||'portal',time) : message('等待机器人位置…','loading');
      selected=active=null;
      interrupted();
      releaseSpark();
      // Release the old SPZ textures before Three rebuilds its GL registry.
      releaseMesh();
    });
    // Three restores its WebGL state first. Spark's old sort and render
    // targets belong to the lost context. Rebuild once for the latest pose.
    canvas.addEventListener('webglcontextrestored',()=>{
      try{
        installSpark();suspended=false;
        if(regions.size)resume?.();
        else if(cameraFailed) cameraError();
        else message('正在加载相机数据…','loading');
        resume=undefined;
      }catch{interrupted();}
    });
    new ResizeObserver(([entry])=>{
      const area=entry.contentRect;
      const h=Math.max(2,Math.floor(Math.min(area.height,area.width*16/9)));
      const w=Math.max(2,Math.round(h*9/16));
      frame.style.width=w+'px';frame.style.height=h+'px';
      renderer.setSize(w,h,false);requestDraw();
    }).observe(document.querySelector('.stage'));
    await loadCameras();
  }catch(error){
    message('无法启动查看器。请检查本地相机数据和 WebGL2。','error');
    retryButton('重新加载',()=>location.reload());
    console.error(error);
  }
}
start();
