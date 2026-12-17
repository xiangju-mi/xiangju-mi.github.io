'use strict';
const player=one('#player'),cinema=one('#cinema');
const menu=one('.menu'),links=one('#links');
const compact=matchMedia('(max-width:760px)');
function showMenu(show){
  menu.setAttribute('aria-expanded',String(show&&compact.matches));
  links.hidden=!show&&compact.matches;
}
showMenu(false);
menu.onclick=()=>showMenu(links.hidden);
compact.addEventListener('change',()=>showMenu(false));
document.addEventListener('click',e=>{
  if(!e.target.closest('.menu'))showMenu(false);
});
one('.nav').addEventListener('focusout',e=>{
  if(e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget))showMenu(false);
});
document.addEventListener('keydown',e=>{
  if(compact.matches&&!links.hidden&&e.key==='Escape'){showMenu(false);menu.focus();}
  if(e.target===menu&&e.key==='ArrowDown'){e.preventDefault();showMenu(true);one('a',links).focus();}
});
new IntersectionObserver(([entry])=>one('.nav').classList.toggle('floating',!entry.isIntersecting),{rootMargin:'-62px 0px 0px'}).observe(one('#title'));
const robot=one('#robot'), heroControl=one('#reel-toggle');
const rail=one('.rail'), slides=all('.slide'), dots=all('.dots button'), slideControl=one('#slide-toggle');
const canAuto=()=>!reduce.matches&&!navigator.connection?.saveData;
let running=canAuto(),advancing=canAuto(),atTop=false,atReel=false,index=0;
function paintMedia(){
  label(heroControl,running?tr('暂停动作','Pause motion'):tr('播放动作','Play motion'));
  icon(heroControl,running?'pause-bars':'play-tri');
  label(slideControl,advancing?tr('暂停片段','Pause highlights'):tr('播放片段','Play highlights'));
  icon(slideControl,advancing?'pause-bars':'play-tri');
  dots.forEach((button,i)=>current(button,index===i));
}
function playCover(){
  if(!running||!atTop||!playingAllowed()){robot.pause();return;}
  if(!robot.hasAttribute('src'))robot.src='media/figure.mp4';
  robot.muted=true;
  safePlay(robot,()=>{running=false;paintMedia();});
}

// Every frame is a real 20 ms control sample from the same continuous take.
// Back-to-back seek requests are coalesced while the browser decodes the preceding frame.
const pose=one('#pose'),poseKeys=all('[data-pose]'),positionLabel=one('#position');
let shown=-1,desired=null,clockHandle=0;
function paintPose(frame,force=false){
  frame=Math.max(0,Math.min(+pose.max,frame));
  if(!force&&shown===frame)return;
  shown=frame;
  pose.value=frame;
  pose.style.setProperty('--progress',frame/+pose.max*100+'%');
  positionLabel.textContent=(frame/50).toFixed(2);
  const phase=Math.max(0,poseKeys.findLastIndex(b=>frame>=+b.dataset.pose));
  poseKeys.forEach((b,i)=>current(b,i===phase));
  pose.setAttribute('aria-valuetext',poseKeys[phase].textContent+' '+positionLabel.textContent+tr(' 秒',' s'));
}
function flushPose(){
  if(desired===null||robot.seeking||robot.readyState<1)return;
  const frame=desired;
  desired=null;
  robot.currentTime=(frame+.02)/50;
}
function seekPose(i,play){
  running=play;
  robot.pause();
  paintPose(i);paintMedia();
  desired=i;
  if(!robot.hasAttribute('src')){robot.preload='auto';robot.src='media/figure.mp4';}
  flushPose();
  if(play)playCover();
}
pose.oninput=()=>seekPose(+pose.value,false);
poseKeys.forEach(b=>b.onclick=()=>seekPose(+b.dataset.pose,running));
robot.addEventListener('loadedmetadata',flushPose);
robot.addEventListener('seeked',()=>{
  if(desired!==null)flushPose();
  else if(robot.paused)paintPose(Math.floor(robot.currentTime*50+.0001));
});
function syncPose(){
  if(!robot.paused&&!robot.seeking&&desired===null)paintPose(Math.floor(robot.currentTime*50+.0001));
}
robot.onplay=()=>{
  if(!robot.requestVideoFrameCallback)return;
  robot.cancelVideoFrameCallback(clockHandle);
  function tick(_,frame){
    if(robot.paused)return;
    if(!robot.seeking&&desired===null)paintPose(Math.round(frame.mediaTime*50));
    clockHandle=robot.requestVideoFrameCallback(tick);
  }
  clockHandle=robot.requestVideoFrameCallback(tick);
};
if(!robot.requestVideoFrameCallback)robot.ontimeupdate=syncPose;
robot.onpause=()=>{if(!robot.seeking&&desired===null)paintPose(Math.floor(robot.currentTime*50+.0001));};

function playHighlights(){
  slides.forEach((item,i)=>{
    const v=one('video',item);
    if(i!==index||!atReel||!advancing||!playingAllowed()){v.pause();return;}
    if(!v.hasAttribute('src'))v.src='media/'+item.dataset.clip+(loadingSmall?'-sm':'')+'.mp4';
    if(v.ended)v.currentTime=0;
    v.muted=true;
    safePlay(v,()=>{advancing=false;paintMedia();});
  });
}
function resumePage(){playCover();playHighlights();}
document.addEventListener('mediachange',resumePage);
function trackVisibility(el,threshold,fn){
  new IntersectionObserver(([v])=>fn(v.isIntersecting&&v.intersectionRatio>=threshold),{threshold:[0,threshold]}).observe(el);
}
trackVisibility(robot,.08,visible=>{atTop=visible;playCover();});
trackVisibility(rail,.2,visible=>{atReel=visible;playHighlights();});
heroControl.onclick=()=>{ running=!running;paintMedia();playCover(); };
slideControl.onclick=()=>{advancing=!advancing;paintMedia();playHighlights();};
reduce.addEventListener('change',event=>{
  if(event.matches){running=false;advancing=false;paintMedia();resumePage();}
});
function goToSlide(i,instant=false){
  const item=slides[(i+slides.length)%slides.length];
  if(rail.contains(document.activeElement)&&document.activeElement!==rail){
    one('button',item).focus({preventScroll:true});
  }
  rail.scrollTo({left:item.offsetLeft-slides[0].offsetLeft,behavior:reduce.matches||instant?'instant':'smooth'});
}
function selectClosest(){
  const i=Math.max(0,Math.min(slides.length-1,Math.round(rail.scrollLeft/(slides[1].offsetLeft-slides[0].offsetLeft))));
  if(i===index)return;
  const last=one('video',slides[index]);
  last.pause();
  if (last.readyState>0)last.currentTime=0;
  one('i',dots[index]).style.transform='';
  index=i;paintMedia();playHighlights();
}
rail.addEventListener('scroll',selectClosest,{passive:true});
rail.addEventListener('focusin',e=>{
  if(!e.target.matches('button:focus-visible'))return;
  advancing=false;
  paintMedia();
  playHighlights();
});
rail.addEventListener('scrollend',()=>{
  if(rail.contains(document.activeElement)&&document.activeElement!==rail){
    one('button',slides[index]).focus({preventScroll:true});
  }
});
rail.addEventListener('keydown',e=>{
  const step=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;
  if(step){
    e.preventDefault();
    const focused=slides.indexOf(e.target.closest('.slide'));
    goToSlide((focused<0?index:focused)+step,true);
  }
});
slides.forEach((item,i)=>{
  dots[i].onclick=()=>goToSlide(i);
  const v=one('video',item);
  if(loadingSmall)v.dataset.poster='media/'+item.dataset.clip+'-sm.webp';
  const meter=one('i',dots[i]);
  v.ontimeupdate=()=>{
    if(i===index&&v.duration)meter.style.transform='scaleX('+Math.max(.04,v.currentTime/v.duration)+')';
  };
  v.onended=()=>{
    if(i===index&&advancing&&atReel&&playingAllowed())goToSlide(i+1,i===slides.length-1);
  };
});


// One indexed video. Chapter changes seek directly into the same HTTP Range resource.
const film = one('#film');
const chapters = all('[data-time]');
const definition = one('#definition');
film.controls = false;
one('#film-play').hidden=false;
film.addEventListener('click',()=>{ if(!film.controls) playFilm(); });
function setFilmSource() {
  const t=film.currentTime,playing=!film.paused;
  const src='media/'+definition.value+'.mp4';
  if(film.getAttribute('src')===src)return;
  one('#film-download').href=src;
  film.src=src;
  film.currentTime=t;
  if(playing)playFilm();
  else {film.preload='metadata';film.load();film.currentTime=t;}
}
definition.onchange=setFilmSource;
// The short films start at separate locations. A live session starts from the
// matching zone, not from a copied joint state or a scripted video frame.
const touchMode=matchMedia('(any-pointer: coarse), (max-width:699px)');
const chapterStarts=[0,0,0,0,1,2,3];
const hints=[
  ['西侧步道 · W 前进，G 挥手。','West path · W to walk, G to wave.'],
  ['西侧步道 · 在开阔平地停下，按 T 前翻。','West path · Stop on clear, level ground and press T.'],
  ['西侧步道 · 停步后按 B，试试双柱撑行。','West path · Press B at rest to try the crutch gait.'],
  ['西侧步道 · 按 P 短推机身，观察恢复。','West path · Press P for a short push.'],
  ['西门台阶 · 按 M 跟随路线登阶。','West steps · Press M for an assisted climb.'],
  ['中庭楼梯 · 正对梯段，按 Shift + W。','Atrium · Face the flight and hold Shift + W.'],
  ['314 门前 · 按 M，看左肘如何推门。','Room 314 · Press M to watch the left elbow push the door.']
];
const touchHints=[
  ['西侧步道 · 向前滑动方向盘，点「挥手」。','West path · Push up on the pad and tap Wave.'],
  ['西侧步道 · 在开阔平地停下，点「向前翻滚」。','West path · Stand on level ground and tap Roll.'],
  ['西侧步道 · 停步后点「拐杖步」。','West path · At rest, tap Support for the crutch gait.'],
  ['西侧步道 · 在菜单里点「推力测试」。','West path · Try a gentle push from the menu.'],
  ['西门台阶 · 点「自动上课」进入二教。','West steps · Tap Auto to climb.'],
  ['中庭楼梯 · 对准楼梯，按住「快走」并向前推方向盘。','Atrium · Face the stairs, hold Fast and push up.'],
  ['314 门前 · 点「自动上课」，看左肘推门。','Room 314 · Tap Auto to watch the door open.']
];
function updateFilmGuide(i){
  one('#film-guide').textContent=tr(...(touchMode.matches?touchHints:hints)[i]);
}
let marked = -1;
function filmMark(t) {
  const idx = Math.max(0,chapters.findLastIndex(ch => +ch.dataset.time <= t+.001));
  if (idx === marked) return;
  marked=idx;
  updateFilmGuide(idx);
  chapters.forEach((ch,i) => current(ch,i===idx));
  one('#film-counter').textContent = '0'+(idx+1)+' / 07';
}
function playFilm(time) {
  if (time != null) { film.currentTime = time; filmMark(time); }
  film.play().catch(err => {
    if (err.name !== 'AbortError') one('#film-status').textContent = tr('请使用播放器开始播放，或下载 720p 影片。','Use the video controls or download the 720p film.');
  });
}
one('#film-play').onclick = () => playFilm();
function openCinema(t){
  if(!cinema.showModal){location.assign(one('#film-download').href+'#t='+t);return;}
  stopMedia();
  if(!film.poster)film.poster=film.dataset.poster;
  if(!cinema.open)cinema.showModal();
  playFilm(t);
}
all('[data-film]').forEach(el=>el.onclick=e=>{
  if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  e.preventDefault();openCinema(+el.dataset.film);
});
one('#close-film').onclick=()=>cinema.close();
cinema.addEventListener('close',()=>film.pause());
chapters.forEach(ch => ch.onclick = () => {
  playFilm(+ch.dataset.time);
  if (one('.movie').getBoundingClientRect().top < cinema.getBoundingClientRect().top)
    cinema.scrollTo({top:0,behavior:reduce.matches?'instant':'smooth'});
});
film.ontimeupdate = () => filmMark(film.currentTime);
film.onplay = () => {
  film.controls=true;
  one('#film-play').hidden = true;
  one('#film-status').textContent = '';
  ascent.pause();
};
film.onended = () => {one('#film-play').hidden=false;film.controls=false;};
film.onerror = () => {one('#film-play').hidden=false;};
filmMark(0);

const locations=all('[data-zone]');
const advice=[
 ['按 W 前进，行走时按 G 挥手。','Hold W to walk. Toggle G to wave as you go.'],
 ['按 M 接管登阶，跟随路线进入二教。','Press M for an assisted climb through the entrance.'],
 ['正对梯段按 Shift + W 上楼，按 V 看脚下。','Face the stairs. Hold Shift + W to climb, V to change view.'],
 ['按 M 看 TARS 用左肘推门进教室。','Press M to push the door with the left elbow.']
];
const touchAdvice=[
  ['向前推方向盘行走，松手停下后点「向前翻滚」。','Push the pad up to walk. Once still, tap Roll.'],
  ['点「自动上课」登阶，滑动方向盘随时接手。','Tap Auto to climb. Move the pad to take over.'],
  ['对准楼梯，按住「快走」并向前推方向盘。','Face the stairs. Hold Fast and push the pad up.'],
  ['点「自动上课」，看 TARS 用左肘推门进教室。','Tap Auto to watch the left elbow push the door.']
];
let locationIndex=0;
let showPreview=false;
const previewObserver=new IntersectionObserver(([entry])=>{
  if(!entry.isIntersecting)return;
  showPreview=true;
  locationInfo();
  previewObserver.disconnect();
},{rootMargin:'420px'});
previewObserver.observe(one('#preview'));
touchMode.addEventListener('change',()=>{locationInfo();updateFilmGuide(marked);});
function locationInfo() {
  locations.forEach((el,i)=>current(el,i===locationIndex));
  const e=locations[locationIndex];
  const title=one('span',e).textContent;
  one('#player-title').textContent='TARS · '+title;
  one('#direct').title=tr('进入独立操控页面','Open full-page playground');
  one('#direct').href='play/?zone='+e.dataset.zone+tr('','&lang=en');
  one('#play-now').href=one('#direct').href;
  one('#advice').textContent=tr(...(touchMode.matches?touchAdvice:advice)[locationIndex]);
  one('#play-tip').textContent=one('#advice').textContent;
  one('#preview').alt=title+tr('仿真画面',' simulation');
  const image='media/place-'+e.dataset.photo+'.webp';
  if (showPreview && one('#preview').getAttribute('src')!==image)one('#preview').src=image;
}
locations.forEach((e,i)=> e.onclick=()=>{locationIndex=i;showPreview=true;locationInfo();});

function exit() {
  if (player.open) player.close();
}
function launchPlayer() {
  if(player.open)return;
  if (!player.showModal) { location.assign(one('#direct').href);return; }
  stopMedia();
  const frame=document.createElement('iframe');
  frame.title=one('#player-title').textContent;
  frame.allowFullscreen=true;
  frame.src=one('#direct').href+'&embed=1';
  one('#mount').replaceChildren(frame);
  player.showModal();
  frame.focus();
  frame.addEventListener('load',()=>{if (player.open)frame.focus();});
};
one('#start').onclick = launchPlayer;
one('#play-now').onclick = event=>{
  if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  launchPlayer();
};
one('#try-chapter').onclick=()=>{
  locationIndex=chapterStarts[marked];locationInfo();
  const tip=one('#film-guide').textContent;
  one('#play-tip').textContent=tip.slice(tip.indexOf('·')+1).trim();
  cinema.close();
  launchPlayer();
};
one('#stop').onclick = exit;
let tookScreen = false;
player.onclose=() => {
  if (tookScreen && document.fullscreenElement) document.exitFullscreen().catch(()=>{});
  tookScreen=false;
  one('#mount').replaceChildren();
  one('#play-tip').textContent=one('#advice').textContent;
};
addEventListener('message',event=>{
  const frame=one('#mount iframe');
  if (!frame || event.source!==frame.contentWindow || event.origin!==location.origin) return;
  if (event.data?.type==='pku-close-player') exit();
});
one('#full').hidden=!document.fullscreenEnabled;
one('#full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else { await document.documentElement.requestFullscreen(); tookScreen = true; }
  } catch { one('#full').hidden=true; }
  one('#mount iframe')?.focus();
};
document.addEventListener('fullscreenchange',()=>{
  label(one('#full'),document.fullscreenElement?tr('退出全屏','Leave fullscreen'):tr('全屏','Fullscreen'));
});


addEventListener('pagehide',()=>{exit();if(cinema.open)cinema.close();});
const touchClips=[
  ['向前推方向盘，左右滑动转向。','Push up to walk and slide sideways to turn.'],
  ['在平地停下，点「向前翻滚」。','Stand still and tap Roll.'],
  ['对准楼梯，按住「快走」向前。','Face the stairs. Hold Fast and push up.']
];
const videoNotes=slides.map(item=>one('h3 span:last-child',item));
const keyboardClips=videoNotes.map(item=>[item.textContent,item.dataset.en]);
function clipHints(){
  videoNotes.forEach((item,i)=>item.textContent=tr(...(touchMode.matches?touchClips:keyboardClips)[i]));
}
touchMode.addEventListener('change',clipHints);
document.addEventListener('languagechange',()=>{
  locationInfo();paintMedia();paintPose(+pose.value,true);updateFilmGuide(marked);clipHints();
});
translate();

// Treat just a horizontal drag inside a plot as scrubbing. A high-velocity
// touchend can otherwise make Chromium swallow the next tap as a fling stop.
// Only these two small surfaces opt out of passive touchmove handling.
for (const plot of all('.wave-chart, .knee-plot svg')) {
  let startX, startY;
  plot.addEventListener('touchstart',e=>{
    const t=e.touches[0];
    startX=t.clientX; startY=t.clientY;
  },{passive:true});
  plot.addEventListener('touchmove',e=>{
    if (!e.cancelable || e.touches.length!==1) return;
    const t=e.touches[0];
    if (Math.abs(t.clientX-startX)>Math.abs(t.clientY-startY)) e.preventDefault();
  },{passive:false});
}

// A planar section of one leg. The hip is fixed and angles start at the closed column.
;(() => {
  const study = document.querySelector('.knee-study');
  if (!study) return;
  const find = s => study.querySelector(s);
  const control = find('#knee-angle');
  const joints = study.querySelectorAll('.knee-leg circle');
  const path = (name,d) => find('.knee-'+name).setAttribute('d',d);
  // Centimetres. The physical knee pivot is 11.2 cm behind the hip at zero.
  const hip=[150,18], scale=2.2, knee=[hip[0]-11.2*scale,hip[1]+39*scale];
  function section(degrees){
    const theta=degrees*Math.PI/180, s=Math.sin(theta), c=Math.cos(theta);
    const x=-11.2+11.2*c-38*s, y=39+11.2*s+38*c;
    return {x,y,d:Math.hypot(x,y),ankle:[hip[0]+scale*x,hip[1]+scale*y]};
  }
  const X = degrees => 34+304*degrees/90;
  const Y = cm => 144-11*(cm-70);
  const point = ([x,y]) => x.toFixed(2)+' '+y.toFixed(2);
  const peak = (Math.atan2(11.2,39)+Math.atan2(11.2,38))*180/Math.PI;
  const peakX=X(peak), peakY=Y(section(peak).d);
  path('peak','M156 14L'+point([peakX,peakY])+'V154');
  path('curve','M'+Array.from({length:181},(_,i)=>point([X(i/2),Y(section(i/2).d)])).join('L'));
  function measure(){
    const degrees=control.valueAsNumber;
    const {x,y,d,ankle}=section(degrees);
    const shift = (p,u,v) => [p[0]+u*y/d+v*x/d,p[1]-u*x/d+v*y/d];
    const span=35+Math.max(0,((knee[0]-hip[0])*y-(knee[1]-hip[1])*x)/d);
    const line='M'+[hip,knee,ankle].map(point).join('L');
    path('bar',line);
    path('links',line);
    path('ghost','M'+point(knee)+'L'+point(section(0).ankle));
    const arcEnd = p => point([knee[0]+.31*(p[0]-knee[0]),knee[1]+.31*(p[1]-knee[1])]);
    const r=.31*scale*Math.hypot(11.2,38);
    path('arc',degrees<4?'':'M'+arcEnd(section(0).ankle)+'A'+r+' '+r+' 0 0 1 '+arcEnd(ankle));
    [hip,knee,ankle].forEach(([u,v],i)=>{
      joints[i].setAttribute('cx',u);
      joints[i].setAttribute('cy',v);
    });
    const bend=degrees/90;
    find('.knee-foot').setAttribute('x',ankle[0]-11*Math.min(1,3*bend));
    find('.knee-foot').setAttribute('y',ankle[1]+26+19*bend*bend);
    path('ticks',[hip,ankle].map(p=>'M'+point(shift(p,10,0))+'L'+point(shift(p,span+6,0))).join(''));
    path('span','M'+point(shift(hip,span,0))+'L'+point(shift(ankle,span,0)));
    const px=X(degrees),py=Y(d);
    path('cursor','M'+point([px,py])+'V155');
    find('.knee-point').setAttribute('transform','translate('+point([px,py])+')');
    find('.knee-deg').textContent=degrees.toFixed(1)+'°';
    find('output').textContent=d.toFixed(2)+' cm';
    control.setAttribute('aria-valuetext',document.documentElement.lang.startsWith('en')
      ? degrees+' degrees, hip to ankle '+d.toFixed(2)+' centimetres'
      : degrees+' 度，髋踝距离 '+d.toFixed(2)+' 厘米');
  }
  // A pointer on the curve also sets the native range by its horizontal position.
  const plot = find('.knee-plot svg');
  function choose(e){
    const rect=plot.getBoundingClientRect();
    const x=(e.clientX-rect.left)*360/rect.width;
    control.value=String((x-34)*90/304);
    measure();
  }
  plot.addEventListener('pointerdown',e=>{
    if (!e.isPrimary || e.button!==0) return;
    plot.setPointerCapture(e.pointerId);
    choose(e);
  });
  plot.addEventListener('pointermove',e=>{
    if (e.isPrimary && plot.hasPointerCapture(e.pointerId)) choose(e);
  });
  control.addEventListener('input',measure);
  document.addEventListener('languagechange',measure);
  measure();
  study.hidden=false;
})();
