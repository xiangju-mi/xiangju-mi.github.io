'use strict';
// Use paired image coordinates from the same camera. Commit both sides atomically.
const plates = all('[data-plate]');
const notes = [
  ['树枝与幕墙重叠处可见细节损失。背景中密集排列的自行车在重建后边界变软。','Fine branches lose contrast against the glass facade. Boundaries soften in the dense rows of bicycles.'],
  ['台阶和门洞保持连续轮廓。静态高斯只记录了门帘在采集时的形状。','Step edges and the portal retain their outlines. Static Gaussians capture only one configuration of the curtain.'],
  ['窗框提供几何参照。玻璃与地面的镜面反射依赖相机视角。','Mullions provide geometric references. Specular reflections on glass and floor depend on viewpoint.'],
  ['走廊近处的画框边缘清晰，远处纹理和地面反射出现模糊。','Nearby frames retain sharp edges. Distant textures and floor reflections exhibit blur.']
];
let plate = 0, choice = 0;
function describePlate() {
  one('#view-title').textContent = one('span',plates[plate]).textContent;
  one('#view-caption').textContent = tr(...notes[plate]);
  plates.forEach((button,i) => current(button,i===plate));
}
const split = one('#compare');
function showSplit() {
  one('.compare').style.setProperty('--split',split.value+'%');
  one('.plate-label.left').hidden=+split.value<20;
  one('.plate-label.right').hidden=+split.value>80;
  split.setAttribute('aria-valuetext',tr('实拍帧占比 ','Phone image ')+split.value+'%');
}
split.oninput = showSplit;
plates.forEach((el,i) => el.onclick = async () => {
  const request = ++choice;
  const files = ['phone','model'].map(k => 'media/'+el.dataset.plate+'-'+k+'.webp');
  try {
    await Promise.all(files.map(src => { const img = new Image();img.src=src;return img.decode(); }));
    if (request !== choice) return;
    one('#phone').src=files[0];one('#model').src=files[1];
    plate=i;describePlate();showSplit();
  } catch { if(request===choice) one('#view-caption').textContent=tr('图像未能载入，请再试一次。','Images unavailable. Please try again.'); }
});

const tocLinks=all('.contents a');
const sections=tocLinks.map(a=>one(a.hash));
let pending=false;
function highlight(){
  pending=false;
  const key=sections.findLastIndex(el=>el.getBoundingClientRect().top<innerHeight*.30);
  const last=document.documentElement.scrollHeight-innerHeight-window.scrollY<=8;
  const index=last?sections.length-1:Math.max(0,key);
  tocLinks.forEach((link,i)=>current(link,i===index));
}
function landmarkUpdate(){
  if(!pending){pending=true;requestAnimationFrame(highlight);}
}
addEventListener('scroll',landmarkUpdate,{passive:true});
addEventListener('resize',landmarkUpdate);
const strip=one('.film-track');
const clips=all('video[data-clip]',strip);
const stopped=new Set();
const visibleClips=new Set();
function syncClip(v){
  const on=visibleClips.has(v)&&playingAllowed();
  if(!on){v.pause();return;}
  if(!v.hasAttribute('src')){
    v.src='media/'+v.dataset.clip+'-sm.mp4';
    v.loop=true;
  }
  if(stopped.has(v)||reduce.matches||navigator.connection?.saveData)return;
  safePlay(v);
}
const observer=new IntersectionObserver(entries=>{
  for(const {target:v,intersectionRatio:r} of entries){
    if(r>=.38)visibleClips.add(v);else visibleClips.delete(v);
    syncClip(v);
  }
},{threshold:[0,.38]});
for(const v of clips){
  v.onpause=()=>{if(visibleClips.has(v)&&playingAllowed())stopped.add(v);};
  v.onplay=()=>stopped.delete(v);
  observer.observe(v);
}
document.addEventListener('mediachange',()=>clips.forEach(syncClip));
reduce.addEventListener('change',evt=>{if(evt.matches)clips.forEach(v=>v.pause());});
function moveStrip(direction){
  const atStart=strip.scrollLeft<2,atEnd=strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-2;
  const stride=clips[1].getBoundingClientRect().left-clips[0].getBoundingClientRect().left;
  const next=direction>0&&atEnd?0:direction<0&&atStart?strip.scrollWidth:strip.scrollLeft+direction*stride;
  strip.scrollTo({left:next,behavior:reduce.matches?'instant':'smooth'});
}
one('#previous').onclick=()=>moveStrip(-1);
one('#next').onclick=()=>moveStrip(1);
strip.addEventListener('keydown',e=>{
  if(e.target!==strip)return;
  const step=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0;
  if(step){e.preventDefault();moveStrip(step);}
});
document.addEventListener('languagechange',()=>{
  showSplit();describePlate();highlight();
});
translate();

// Local, deterministic slice of stride_gate. All positions on this slice are moving.
;(() => {
  const root = document.querySelector('.gate-lab');
  if (!root) return;
  const get = selector => root.querySelector(selector);
  const speed = get('#gate-speed'), terrain = get('#gate-relief'), plot = get('.gate-plot');
  const sat = x => Math.min(1, Math.max(0, x));
  const xAt = u => 100 * (u - Number(speed.min)) / (Number(speed.max) - Number(speed.min));
  // src/tars/mjw_rl/stride.py. The measured body speed is distinct from the command.
  function gate(u, height, natural) {
    const side = 0, turn = 0, gravityZ = -1, measured = 0.60;
    return Number(natural) * sat((u - .70) / .10) * sat((1 - u) / .115)
      * sat((.16 - Math.abs(side)) / .08) * sat((.35 - Math.abs(turn)) / .15)
      * sat((.065 - height) / .035) * sat((-gravityZ - .94) / .04)
      * sat((2 * measured - .34) / .36);
  }
  function render() {
    const u = speed.valueAsNumber, cm = terrain.valueAsNumber;
    const natural = get('[name="gate-mode"]:checked').value === 'natural';
    const at = v => gate(v, cm / 100, natural);
    const g = at(u), gain = g.toFixed(3);
    // 0.1 action units times the largest leg-axis scale, 0.60 rad per action unit.
    const bound = (.060 * g).toFixed(4) + ' rad';
    const command = u.toFixed(3) + ' m/s', relief = cm.toFixed(1) + ' cm';
    get('[data-gain]').textContent = gain;
    get('[data-speed]').textContent = command;
    get('[data-relief]').textContent = relief;
    get('.gate-limit').textContent = bound;
    speed.setAttribute('aria-valuetext',command);
    terrain.setAttribute('aria-valuetext',relief);
    speed.style.setProperty('--gate-fill', xAt(u) + '%');
    terrain.style.setProperty('--gate-fill', (100 * cm / Number(terrain.max)) + '%');
    plot.style.setProperty('--gate-x', xAt(u) + '%');
    plot.style.setProperty('--gate-y', 100 * g + '%');
    // With the other factors fixed, these six knots trace the exact piecewise linear bound.
    const path = 'M' + [Number(speed.min), .70, .80, .885, 1, Number(speed.max)]
      .map(v => xAt(v) + ' ' + 100 * (1 - at(v))).join('L');
    get('.gate-curve').setAttribute('d', path);
    get('.gate-area').setAttribute('d', path + 'Z');
    get('.gate-guide').setAttribute('d', 'M' + xAt(u) + ' 100V' + 100 * (1 - g));
    get('.gate-live').textContent = tr('门控系数 ', 'Gate ') + gain
      + tr('，单轴目标角修正上界 ', ', maximum target angle correction per joint ') + bound;
  }
  root.addEventListener('input', render);
  document.addEventListener('languagechange', render);
  render();
  root.hidden = false;
})();

