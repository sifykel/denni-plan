import { createRig, phaseAt } from './trainer.js';

// Snímky jsou ve WebP po řádcích. Kotva je střed chodidla (u kliků špička)
// v původním snímku. Viditelný výřez se mění, kontakt se zemí zůstává stejný.
const clips = {
  arms: {
    src: 'assets/poses-arms.webp', cols: 4, rows: [0,391,845,1254],
    x: [147.5,454,760.5,1067.5,147.5,460.5,774,1088,159.5,474,786,1100],
    y: [384,822,1236], scale: 1.09, center: 407,
    // Vyrovnat drobný rozdíl ve výšce postavy, i když jde ruka nad hlavu.
    factors: [0.99,1,1.008,1.016,1,1,1,1,1.006,1,.993,.985]
  },
  hips: {
    src: 'assets/poses-hips.webp', cols: 4, rows: [0,466,932,1402],
    x: [142,413.5,686.5,961,147,417,688.5,962.5,147.5,418.5,689,965],
    y: [446,912,1382], scale: 1.04, center: 410
  },
  catcow: {
    src: 'assets/poses-cat.webp', cols: 3, rows: [0,418,836,1254],
    x: [213,596.5,988.5,195.5,592.5,990,196,594,992],
    y: [405,820,1239.5], scale: 1.10, center: 373
  },
  squat: {
    src: 'assets/poses-squat.webp', cols: 4, rows: [0,418,836,1254],
    x: [116,429,742,1055.5,116.5,429,743,1056,116.5,428.5,741,1054],
    y: [408,825,1231], scale: 1.18, center: 350
  },
  pushup: {
    src: 'assets/poses-pushup.webp', cols: 2, rows: [0,288,567,815,1090,1335],
    x: [48,637,48,638,48,638,48,638,48,639],
    y: [273,532,786,1035,1293], scale: 1.39, center: 64
  },
  hold: {
    src: 'assets/poses-hold.webp', cols: 1, rows: [0,385,1109],
    x: [694,700.5], y: [367,1093], scale: .63, center: 410
  }
};

const exercises = {
  arms:    { clip: clips.arms, circle: 1500, still: 4 },
  hips:    { clip: clips.hips, circle: 3000, still: 5 },
  catcow:  { clip: clips.catcow, down: 1900, up: 1900, last: 8, still: 8 },
  light:   { clip: clips.squat, down: 900, up: 750, depth: .44, last: 5, still: 5 },
  squat:   { clip: clips.squat, down: 1420, up: 1050, last: 11, still: 8 },
  squatSlow: { clip: clips.squat, down: 3000, up: 1200, last: 11, still: 9 },
  pushup:  { clip: clips.pushup, down: 1230, up: 950, last: 9, still: 6 },
  plank:   { clip: clips.hold, still: 0 },
  deep:    { clip: clips.hold, still: 1 }
};

// Náhledy, výdrže a záložní animace bez podpory Path2D.
function frameAt(spec, ms, reduce) {
  const { circle, down, up, last, clip } = spec;
  if (reduce || (!circle && !down)) return spec.still;
  if (circle) {
    const n = clip.x.length, frame = Math.round(ms % circle / circle * n);
    return (Math.floor(ms / 15000) % 2 ? n - frame : frame) % n;
  }
  const time = ms % (down + up);
  return Math.round(last * (time <= down ? time / down : (down + up - time) / up));
}

// Měkký stín pod místy dotyku se skálou.
function shade(ctx, x, y, w, h, opacity) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(w,h);
  const g = ctx.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0, 'rgba(5,7,12,' + opacity + ')');
  g.addColorStop(1, 'rgba(5,7,12,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-1,-1,2,2);
  ctx.restore();
}

const floor = 528;

function paint(canvas, player) {
  const { image, spec, ms, moving } = player;
  const { clip } = spec;
  if (!image.complete || !image.naturalWidth) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  if (moving && player.rig === undefined) {
    player.rig = null;
    if (typeof Path2D === 'function') {
      try {
        const kind = clip === clips.squat ? 'squat' : player.pose;
        player.rig = createRig(kind, image, clip, floor);
      } catch {
        // Při nedostatku paměti na pomocná plátna použij původní snímky.
      }
    }
  }

  const animated = moving && !!player.rig;
  const i = animated ? null : frameAt(spec, ms, !moving);
  const phase = animated ? phaseAt(spec, ms) : null;
  if (player.frame === i && player.phase === phase) return;
  player.frame = i;
  player.phase = phase;

  const cx = clip.center;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.imageSmoothingQuality = 'high';
  if (clip === clips.pushup || (clip === clips.hold && i === 0)) {
    shade(ctx,395,floor,420,23,.64);
    shade(ctx,112,floor,70,10,.88);
    shade(ctx,611,floor,116,11,.86);
  } else {
    const gap = clip === clips.hips ? 55 : clip === clips.hold ? 119 : 0;
    shade(ctx,cx-30,floor,163+gap,22,.58);
    shade(ctx,cx-gap,floor,97,11,.92);
    if (gap) shade(ctx,cx+gap,floor,97,11,.92);
  }
  if (animated) {
    player.rig(ctx, phase);
    return;
  }
  const row = Math.floor(i / clip.cols);
  const w = image.naturalWidth / clip.cols, h = clip.rows[row+1] - clip.rows[row];
  const x = (i % clip.cols) * w, y = clip.rows[row];
  const k = clip.scale * (clip.factors?.[i] || 1);
  ctx.drawImage(image, x,y,w,h, cx+(x-clip.x[i])*k, floor+(y-clip.y[row])*k, w*k,h*k);
}

// Stejné hodiny jako odpočet tréninku. Po načtení obrázku použij poslední
// čas i při pauze a ignoruj výsledek, pokud mezitím začal další cvik.
const players = new WeakMap();
export function drawAthlete(canvas, ms, reduce) {
  const pose = canvas.dataset.pose;
  const spec = exercises[pose];
  if (!spec) return false;
  const moving = !reduce && !!(spec.circle || spec.down);
  let player = players.get(canvas);
  if (!player || player.pose !== pose) {
    const image = new window.Image();
    player = { pose, spec, image, ms: Math.max(0, ms), moving };
    players.set(canvas, player);
    const current = () => canvas.isConnected && players.get(canvas) === player;
    image.onload = () => { if (current()) paint(canvas, player); };
    image.onerror = () => { if (current()) canvas.parentElement.classList.add('unavailable'); };
    image.src = spec.clip.src;
  } else {
    player.ms = Math.max(0, ms);
    player.moving = moving;
  }
  paint(canvas, player);
  return moving;
}
