(() => {
  'use strict';
  const root = document.querySelector('.gesture-study');
  if (!root) return;
  const get = s => root.querySelector(s);
  const buttons = [...root.querySelectorAll('.wave-steps button')];
  const outputs = [...root.querySelectorAll('.wave-values dd')];
  const chart = get('.wave-chart');
  const model = get('.wave-scene');
  const reload = get('.wave-reload');
  const english = () => document.documentElement.lang.startsWith('en');
  const navy = '#245683', rust = '#a45b33';
  const sign = n => (n / 100).toFixed(1).replace('-', '−')+'°';
  // Keep interaction snapped to poses for which we have a full kinematic solve.
  const axisLeft=40, axisRight=21;
  const phase = buttons.findIndex(b => b.getAttribute('aria-checked') === 'true');
  let selected = phase;
  let loading = false, started = false;
  // Extracted from the 50 Hz skill reference by geometry.py.
  // Each row contains [right shoulder roll, right elbow] in centidegrees,
  // then the two projected endpoint coordinates in tenths of an SVG unit.
  const samples = [[-917,-2578,1253,2680],[-917,-2580,1253,2680],[-917,-2594,1252,2680],[-917,-2628,1249,2678],[-917,-2690,1245,2676],[-917,-2785,1239,2672],[-917,-2916,1230,2666],[-917,-3085,1219,2657],[-917,-3292,1206,2646],[-919,-3536,1191,2630],[-924,-3813,1174,2611],[-933,-4122,1156,2587],[-947,-4457,1136,2557],[-968,-4813,1115,2522],[-996,-5185,1093,2482],[-1032,-5566,1072,2437],[-1077,-5950,1052,2387],[-1132,-6332,1033,2335],[-1196,-6703,1015,2279],[-1270,-7059,998,2223],[-1355,-7394,983,2167],[-1450,-7703,969,2112],[-1556,-7981,955,2060],[-1672,-8225,942,2010],[-1799,-8432,928,1965],[-1936,-8601,914,1923],[-2083,-8732,898,1886],[-2240,-8827,881,1852],[-2406,-8889,862,1822],[-2582,-8923,841,1793],[-2765,-8936,818,1766],[-2957,-8938,795,1738],[-3155,-8938,771,1708],[-3361,-8938,747,1676],[-3572,-8938,724,1642],[-3789,-8938,701,1606],[-4010,-8938,679,1567],[-4235,-8938,657,1527],[-4463,-8938,637,1486],[-4693,-8938,617,1442],[-4925,-8938,599,1397],[-5157,-8938,582,1352],[-5390,-8938,567,1305],[-5621,-8938,554,1257],[-5850,-8938,542,1209],[-6076,-8938,532,1161],[-6300,-8938,523,1113],[-6519,-8938,516,1065],[-6733,-8938,511,1018],[-6941,-8938,507,972],[-7144,-8938,504,927],[-7339,-8938,503,883],[-7526,-8938,503,840],[-7706,-8938,504,800],[-7876,-8938,506,761],[-8038,-8938,509,725],[-8190,-8938,512,690],[-8332,-8938,516,658],[-8464,-8938,520,628],[-8586,-8938,524,601],[-8697,-8937,528,575],[-8798,-8928,531,553],[-8888,-8903,532,532],[-8966,-8852,530,514],[-9030,-8766,523,497],[-9080,-8640,512,483],[-9115,-8471,495,471],[-9135,-8259,474,462],[-9141,-8011,450,455],[-9135,-7737,423,451],[-9120,-7450,397,450],[-9099,-7166,372,451],[-9076,-6902,351,454],[-9055,-6675,334,458],[-9039,-6497,321,461],[-9032,-6379,313,463],[-9034,-6326,310,462],[-9047,-6337,311,459],[-9068,-6406,317,454],[-9097,-6522,326,447],[-9131,-6670,337,439],[-9169,-6835,351,432],[-9209,-7011,366,424],[-9250,-7194,383,416],[-9293,-7380,400,409],[-9335,-7565,419,403],[-9375,-7745,437,398],[-9414,-7916,455,393],[-9450,-8075,472,390],[-9483,-8217,488,387],[-9511,-8340,502,385],[-9533,-8441,514,383],[-9551,-8517,523,382],[-9562,-8568,529,381],[-9568,-8592,532,381],[-9567,-8589,531,381],[-9560,-8558,528,382],[-9547,-8501,521,382],[-9528,-8418,511,383],[-9504,-8311,499,385],[-9475,-8183,484,387],[-9442,-8037,468,391],[-9405,-7875,451,394],[-9365,-7701,432,399],[-9324,-7520,414,405],[-9282,-7334,396,411],[-9240,-7148,379,418],[-9198,-6967,362,426],[-9159,-6793,347,434],[-9122,-6631,334,441],[-9089,-6485,323,449],[-9060,-6357,313,456],[-9036,-6250,305,462],[-9017,-6167,300,466],[-9004,-6110,296,470],[-8997,-6079,294,472],[-8996,-6075,293,472],[-9001,-6099,295,470],[-9013,-6150,299,467],[-9030,-6227,304,463],[-9053,-6328,311,457],[-9081,-6451,320,451],[-9114,-6593,331,443],[-9150,-6751,344,436],[-9188,-6922,358,428],[-9229,-7102,374,420],[-9271,-7287,391,413],[-9314,-7473,409,406],[-9355,-7656,428,400],[-9395,-7832,446,395],[-9433,-7997,464,391],[-9467,-8149,480,388],[-9496,-8286,496,386],[-9517,-8406,509,385],[-9530,-8505,520,386],[-9532,-8582,529,388],[-9525,-8635,534,391],[-9507,-8666,537,395],[-9480,-8680,537,401],[-9443,-8682,535,408],[-9399,-8679,532,417],[-9349,-8678,530,427],[-9294,-8685,528,438],[-9236,-8703,526,451],[-9175,-8732,527,465],[-9110,-8772,528,480],[-9042,-8817,530,496],[-8968,-8861,531,513],[-8887,-8899,532,532],[-8797,-8924,531,553],[-8697,-8936,528,575],[-8586,-8938,524,601],[-8464,-8938,520,628],[-8332,-8938,516,658],[-8190,-8938,512,690],[-8038,-8938,509,725],[-7876,-8938,506,761],[-7706,-8938,504,800],[-7526,-8938,503,840],[-7339,-8938,503,883],[-7144,-8938,504,927],[-6941,-8938,507,972],[-6733,-8938,511,1018],[-6519,-8938,516,1065],[-6300,-8938,523,1113],[-6076,-8938,532,1161],[-5850,-8938,542,1209],[-5621,-8938,554,1257],[-5390,-8938,567,1305],[-5157,-8938,582,1352],[-4925,-8938,599,1397],[-4693,-8938,617,1442],[-4463,-8938,637,1486],[-4235,-8938,657,1527],[-4010,-8938,679,1567],[-3789,-8938,701,1606],[-3572,-8938,724,1642],[-3361,-8938,747,1676],[-3155,-8938,771,1708],[-2957,-8938,795,1738],[-2765,-8936,818,1766],[-2582,-8923,841,1793],[-2406,-8889,862,1822],[-2240,-8827,881,1852],[-2083,-8732,898,1886],[-1936,-8601,914,1923],[-1799,-8432,928,1965],[-1672,-8225,942,2010],[-1556,-7981,955,2060],[-1450,-7703,969,2112],[-1355,-7394,983,2167],[-1270,-7059,998,2223],[-1196,-6703,1015,2279],[-1132,-6332,1033,2335],[-1077,-5950,1052,2387],[-1032,-5566,1072,2437],[-996,-5185,1093,2482],[-968,-4813,1115,2522],[-947,-4457,1136,2557],[-933,-4122,1156,2587],[-924,-3813,1174,2611],[-919,-3536,1191,2630],[-917,-3292,1206,2646],[-917,-3085,1219,2657],[-917,-2916,1230,2666],[-917,-2785,1239,2672],[-917,-2690,1245,2676],[-917,-2628,1249,2678],[-917,-2594,1252,2680],[-917,-2580,1253,2680],[-917,-2578,1253,2680]];
  const markers = [[0,193,182.471,84.918,158.205,176.598,125.273,268.027],[31,1097,190.799,85.282,136.897,161.362,79.474,173.783],[94,2197,200.662,86.777,119.576,61.206,53.169,38.122],[116,2058,202.134,87.333,118.501,70.811,29.345,47.183],[170,1368,196.131,86.024,121.101,137.097,59.911,139.746]];
  const grid = "M156.3,269.2 110.7,285.0M176.0,271.6 130.4,287.4M195.7,274.1 150.1,289.9M215.4,276.6 169.8,292.3M235.1,279.0 189.5,294.8M254.9,281.5 209.2,297.3M274.6,284.0 229.0,299.7M294.3,286.4 248.7,302.2M314.0,288.9 268.4,304.7M153.9,270.0 311.6,289.7M142.1,274.1 299.8,293.8M130.2,278.2 287.9,297.9M118.4,282.3 276.1,302.0";

  function element(tag, attrs, text) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k,v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function graph() {
    if (!started) return;
    const w = chart.clientWidth, h = chart.clientHeight;
    if (!w || !h) return;
    const x = i => axisLeft + i * (w - axisLeft - axisRight) / (samples.length - 1);
    const y = angle => 14 - angle * (h - 56) / 9000;
    const group = element('g', {});
    const path = (d,stroke,width,attrs = {}) => group.append(element('path',{d,stroke,'stroke-width':width,...attrs}));
    const text = (label,x,y,anchor) => group.append(element('text',{x,y,'text-anchor':anchor},label));
    chart.setAttribute('viewBox','0 0 '+w+' '+h);
    for (const a of [0,-4500,-9000]) {
      path('M'+x(0)+' '+y(a)+'H'+x(210),'var(--wave-grid)',.95);
      text((a / 100).toString().replace('-', '−')+'°',x(0)-8,y(a)+4.8,'end');
    }
    for (const i of [0,50,100,150,210]) {
      path('M'+x(i)+' '+y(0)+'V'+y(-9000),'var(--wave-grid)',.95,{'stroke-dasharray':'2 4'});
      text(i===210 ? (english() ? '4.2 s' : '4.2 秒') : String(i / 50),x(i),h-7,'middle');
    }
    const f = markers[selected][0];
    path('M'+x(f)+' 6V'+(h-28),'#70818a',1.1);
    const labels = [];
    for (const [j,color] of [navy,rust].entries()) {
      const d = 'M'+samples.map((a,i)=>x(i).toFixed(2)+','+y(a[j]).toFixed(2)).join(' ');
      path(d,'var(--paper)',5);
      path(d,color,w<350?2.25:2.65);
      const tag = j ? 'rect' : 'circle';
      const bounds = j ? {x:-4.5,y:-4.5,width:9,height:9,rx:1.1} : {r:5.25};
      labels.push(element(tag,{...bounds,transform:'translate('+x(f)+' '+y(samples[f][j])+')',
        stroke:'var(--paper)','stroke-width':1.8,fill:color}));
    }
    markers.forEach(([tick],i)=>{
      if(i===selected)return;
      group.append(element('circle',{cx:x(tick),cy:y(samples[tick][0]),r:3,
        stroke:navy,'stroke-width':1.4,fill:'var(--paper)'}));
    });
    group.append(...labels);
    chart.replaceChildren(group);
    const line = english()
      ? 'Right shoulder roll and elbow angle over 4.2 seconds. Selected reference at '
      : '4.2 秒内右肩和右肘参考角的变化。当前时刻 ';
    chart.setAttribute('aria-label',line+buttons[selected].querySelector('small').textContent);
  }

  function render() {
    if (!started) return;
    const [f,height,...positions] = markers[selected];
    const values = [sign(samples[f][0]),sign(samples[f][1]),(height/1000).toFixed(3)+' m'];
    outputs.forEach((item,i)=>{if (item.textContent!==values[i]) item.textContent=values[i];});
    buttons.forEach((b,i)=>{
      b.setAttribute('aria-checked',String(i===selected));
      b.tabIndex=i===selected ? 0 : -1;
    });
    for (const [i,dot] of [...get('.wave-dots').children].entries()) {
      dot.setAttribute('transform','translate('+positions[2*i]+' '+positions[2*i+1]+')');
    }
    if (model.classList.contains('wave-ready')) get('.wave-pose').setAttribute('href','#pose-'+selected);
    graph();
  }

  async function loadModel() {
    if (loading || model.classList.contains('wave-ready')) return;
    reload.hidden = true;
    loading = true;
    try {
      const res = await fetch('media/poses.svg',{mode:'same-origin'});
      if (!res.ok) throw Error('Missing pose sheet');
      const doc = new DOMParser().parseFromString(await res.text(),'image/svg+xml');
      const defs = doc.querySelector('defs');
      if (!defs || doc.querySelector('parsererror,script,foreignObject') ||
          !markers.every((_,i) => doc.querySelector('symbol#pose-'+i))) throw Error('Bad pose sheet');
      const assets = [...defs.children,...doc.querySelectorAll('symbol')];
      get('.wave-steel').replaceChildren(...assets.map(el=>document.importNode(el,true)));
      model.classList.add('wave-ready');
      render();
    } catch {
      reload.hidden = false;
    } finally {
      loading = false;
    }
  }

  function start() {
    if (started) return;
    started = true;
    get('.wave-floor').setAttribute('d',grid);
    get('.wave-path').setAttribute('d','M'+samples.map(a=>a[2]/10+','+a[3]/10).join(' '));
    render();
    loadModel();
    new ResizeObserver(graph).observe(chart);
  }
  function choose(i,focus) {
    selected = i;
    if (started) render();
    else start();
    if (focus) buttons[i].focus();
  }
  function selectTime(ev) {
    const rect=chart.getBoundingClientRect();
    const tick=(ev.clientX-rect.left-axisLeft)*(samples.length-1)/
      Math.max(1,rect.width-axisLeft-axisRight);
    const closest=markers.reduce((best,m,i)=>
      Math.abs(m[0]-tick) < Math.abs(markers[best][0]-tick) ? i : best,0);
    if(closest!==selected) choose(closest,false);
  }
  chart.addEventListener('pointerdown',ev=>{
    if(!ev.isPrimary || ev.button!==0) return;
    chart.setPointerCapture(ev.pointerId);
    selectTime(ev);
  });
  chart.addEventListener('pointermove',ev=>{
    if(chart.hasPointerCapture(ev.pointerId))selectTime(ev);
  });
  reload.addEventListener('click',loadModel);
  buttons.forEach((b,i)=>{
    b.addEventListener('click',()=>choose(i,false));
    b.addEventListener('keydown',e=>{
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const count = buttons.length;
      const target = {ArrowLeft:(i+count-1)%count,ArrowRight:(i+1)%count,Home:0,End:count-1,
        ArrowUp:(i+count-1)%count,ArrowDown:(i+1)%count}[e.key];
      if (typeof target !== 'number') return;
      e.preventDefault();
      choose(target,true);
    });
  });
  root.addEventListener('focusin',start,{once:true});
  document.addEventListener('languagechange',render);
  const approaching = new IntersectionObserver(entries=>{
    if (entries.some(e=>e.isIntersecting)) {
      approaching.disconnect();
      start();
    }
  },{rootMargin:'320px 0px'});
  approaching.observe(root);
})();
