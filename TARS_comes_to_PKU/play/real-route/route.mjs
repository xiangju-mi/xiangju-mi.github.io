// Phone PTS in seconds, then the corresponding walking lane in MuJoCo ENU
// metres (feet). The camera itself is offset, tilted and often looks across
// the route. Use R5 longitudinal stations, not the phone's lateral position.
// Within each straight flight, retain the measured progress fraction from
// its first riser to the end of its last tread. The level landing between
// them runs from y = -30.10 to -28.90 m. Keep the original phone times.
// Keep this numeric table readable by render_west_314_full_comparison.py.
const stations = [
  [0.223455556,-18.52,-90,0], [8.32,-18.52,-82.24,0], [24.22,-18.52,-60.33,0],
  [40.32,-18.52,-38.42,0], [56.23,-18.52,-17.46,0], [62.7,-18.52,-9.2,0],
  [64.8,-17.05,-6.35,0], [67.32,-13.38,-6.35,0], [70.7,-12.85,-10.25,0],
  [76.33,-12.85,-18.17,0], [80.23,-12.85,-23.62,0], [86.1,-12.85,-31.7,0],
  [89.1,-10.25,-35.45,0], [92.2,-6,-37,0], [97.2,1.78,-37,0],
  [97.57,2.30,-37,0], [98.98,3.80,-37,0.825], [99.51,4.37,-37,0.825],
  [104.52,11.46,-37,0.84], [108.32,16.73,-37,0.84], [110.32,19.15,-37,0.84],
  [116.02,25.49,-37,0.84], [118.8,29.90,-37,0.84], [119.35,29.90,-35.18,0.84],
  [119.7,30.4,-34.6,0.84], [124.12,30.4,-31.46875,2.405625], [125.65,30.4,-30.10,3.09],
  [126.34,30.4,-29.50,3.09], [127.02,30.4,-28.90,3.09], [130.02,30.4,-27.12375,3.978125],
  [134.70,30.4,-24.70,5.19], [136.0,30.4,-22.56,5.19], [138.3,30.4,-19.60,5.19],
  [143.40,28.59,-12.22,5.19], [144.32,28.59,-11.27,5.19], [147.42,28.59,-9.505,6.1693],
  [150.35,28.59,-7.35,7.365], [151.05,28.59,-6.12,7.365], [152.42,31.565,-6.12,7.365],
  [152.96,31.565,-7.63,7.365], [156.52,31.565,-9.70,8.5135], [159.4,31.565,-11.55,9.54],
  [159.92,31.565,-12.11,9.54], [160.42,30.4,-13.02,9.54], [163.52,28.68,-16.92,9.54], [165.4,28.68,-20.35,9.54],
  [166.67,32.86,-20.35,9.54], [169.224,36.11,-20.35,9.54], [174.224,42.84,-20.35,9.54],
  [180.624,51.25,-20.35,9.54], [185.324,57.96,-20.35,9.54], [188.624066667,62.05,-20.35,9.54],
  [190.524066667,64.34,-20.35,9.54], [191.824,66.04,-20.35,9.54], [195.224,71.12,-20.35,9.54],
  [197.22,73.61,-20.35,9.54], [198.024,75.55,-20.35,9.54], [198.424055556,75.55,-21.65,9.54],
];

// The individual SPZ reconstructions use independent coordinates. Split the
// return at the SfM jump after #2508 and exclude the rejected gallery poses
// (#5667, #5676, #5694, #5700), including interpolation to/from bad poses.
const regions = [
  ['west_exterior',0.223455556,60,'西侧沿街'],
  ['corner',60,67.324866667,'立面转角'],
  ['west_approach',68.325044444,83.625222222,'西门步道'],
  ['west_approach',87.425477778,89.60,'西门步道'],
  ['portal',89.60,107.722788889,'西门'],
  ['atrium',108.315688889,143.624066667,'中庭与直梯'],
  ['stair_turn',144.324066667,147.424066667,'折返梯上行'],
  ['gallery_314',152.424066667,188.624066667,'三楼展廊'],
  ['gallery_314',190.524066667,198.424055556,'三楼与 314 门外'],
];

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (a, lo, hi) => Math.min(hi, Math.max(lo, a));

export function nearestCapture({x, y, z, yaw, doorAngle=0}) {
  if (![x,y,z,yaw].every(Number.isFinite)) return {status: '等待机器人姿态'};
  const onThird = Math.abs(z-9.54)<.68;
  if (onThird && x>=62.57 && x<=77.35 && y>=-30.46 &&
      y < (x>=74.80 ? -22.94 : -22.605)) return {status: '原片止于门外。此处可继续操控左侧 TARS。'};
  if (onThird && x>=73.5 && x<77.35 && y < -19 && Math.abs(doorAngle)>.01)
    return {status:'原片中的门已关闭。请看左侧实时推门动作。'};
  let best;
  for (let i = 0; i < stations.length-1; i++) {
    const [t0, ax, ay, az] = stations[i];
    const [t1, bx, by, bz] = stations[i+1];
    const dx = bx-ax, dy = by-ay, dz = bz-az;
    const u = clamp(((x-ax)*dx + (y-ay)*dy + 4*(z-az)*dz) /
                    (dx*dx + dy*dy + 4*dz*dz), 0, 1);
    const rx = x-ax-u*dx, ry = y-ay-u*dy, rz = z-az-u*dz;
    const distance = Math.hypot(rx, ry, 2*rz);
    if (best && best.distance <= distance) continue;
    const theta = Math.atan2(dy, dx);
    best = {distance, theta, u, index:i, s:t0+(t1-t0)*u, rx, ry, rz};
  }
  const {s, theta, rx, ry, rz, u, index} = best;
  if (best.distance > (s < 94 ? 2.0 : 1.25) || Math.abs(rz) > .68)
    return {status:'已离开实拍路线。可用左侧头部相机自由探索。'};
  const region = regions.find(([, lo, hi]) => s >= lo && s <= hi);
  // The first gallery pose looks along the return flight. Require the
  // outgoing leg to clear the lateral sway allowance before switching
  // components at the right-angle half landing.
  if (!region || (region[0]==='gallery_314' && s<152.96 && y>-6.12-.14)) return {status:'此处缺少连续实拍机位，请看左侧仿真视角。'};
  // Around an in-place turn, accept headings between incoming and outgoing paths.
  let heading = theta;
  for (const adjacent of [u < .15 ? index-1 : -1, u > .85 ? index+1 : -1]) {
    if (adjacent < 0 || adjacent+1 >= stations.length) continue;
    const a=stations[adjacent], b=stations[adjacent+1];
    const other = Math.atan2(b[2]-a[2], b[1]-a[1]);
    const arc = wrap(other-theta), turn = wrap(yaw-theta);
    heading = theta + clamp(turn, Math.min(0, arc), Math.max(0, arc));
  }
  const angle = wrap(yaw-heading);
  if (Math.abs(angle) > Math.PI*.34)
    return {status:'这一朝向缺少实拍覆盖。左侧显示实时机器人视角。'};
  // The native viewer estimates scale from each component separately.
  // Avoid flying out of its narrow capture cone on lateral or turning motion.
  return {type:'pku-route-camera', region:region[0], title:region[3], s, yaw:clamp(angle,-.12,.12),
          side:clamp(-Math.sin(theta)*rx + Math.cos(theta)*ry,-.14,.14),
          forward:clamp(Math.cos(theta)*rx + Math.sin(theta)*ry,-.18,.18),
          height:clamp(rz,-.08,.08)};
}
