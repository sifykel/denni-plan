// Snímky jsou ve WebP po řádcích. Kotva je střed chodidla (u kliků špička)
// v původním snímku. Viditelný výřez se mění, kontakt se zemí zůstává stejný.
const clips = {
  arms: {
    src: 'assets/poses-arms.webp', cols: 4, rows: [0,391,845,1254],
    x: [147,454,762,1068,148,461,775,1088,159,473,785,1098],
    y: [384,822,1235], scale: 1.09, center: 407,
    // Vyrovnat drobný rozdíl ve výšce postavy, i když jde ruka nad hlavu.
    factors: [0.99,1,1.008,1.016,1,1,1,1,1.006,1,.993,.985]
  },
  hips: {
    src: 'assets/poses-hips.webp', cols: 4, rows: [0,466,932,1402],
    x: [143,415,687,960,148,418,690,963,148,420,691,965],
    y: [444,911,1380], scale: 1.04, center: 410
  },
  catcow: {
    src: 'assets/poses-cat.webp', cols: 3, rows: [0,418,836,1254],
    x: [215,599,987,196,595,992,198,595,993],
    y: [405,819,1238], scale: 1.10, center: 373
  },
  squat: {
    src: 'assets/poses-squat.webp', cols: 4, rows: [0,418,836,1254],
    x: [117,430,743,1056,117,431,744,1057,117,429,741,1052],
    y: [406,821,1243], scale: 1.18, center: 350
  },
  pushup: {
    src: 'assets/poses-pushup.webp', cols: 2, rows: [0,288,567,815,1090,1335],
    x: [49,638,50,638,49,638,50,639,49,638],
    y: [271,532,784,1035,1293], scale: 1.39, center: 64
  },
  hold: {
    src: 'assets/poses-hold.webp', cols: 1, rows: [0,385,1109],
    x: [699,710], y: [363,1091], scale: .63, center: 410
  }
};

const exercises = {
  arms:    { clip: clips.arms, circle: 1500, still: 4 },
  hips:    { clip: clips.hips, circle: 3000, still: 5 },
  catcow:  { clip: clips.catcow, down: 1900, up: 1900, last: 8, still: 8 },
  light:   { clip: clips.squat, down: 900, up: 750, last: 5, still: 5 },
  squat:   { clip: clips.squat, down: 1420, up: 1050, last: 11, still: 8 },
  squatSlow: { clip: clips.squat, down: 3000, up: 1200, last: 11, still: 9 },
  pushup:  { clip: clips.pushup, down: 1230, up: 950, last: 9, still: 6 },
  plank:   { clip: clips.hold, still: 0 },
  deep:    { clip: clips.hold, still: 1 }
};

// Čas od začátku daného cviku v ms, bez pauz. Po 15 s se mění směr kroužení.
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

function paint(canvas, image, clip, i) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const row = Math.floor(i / clip.cols);
  const w = image.naturalWidth / clip.cols, h = clip.rows[row+1] - clip.rows[row];
  const x = (i % clip.cols) * w, y = clip.rows[row];
  const k = clip.scale * (clip.factors?.[i] || 1);
  const floor = 528, cx = clip.center;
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
  ctx.drawImage(image, x,y,w,h, cx+(x-clip.x[i])*k, floor+(y-clip.y[row])*k, w*k,h*k);
}

// Jen aktuální plátno drží dekódovaný snímkový arch. Po načtení vykreslit
// i při zapnutém omezení pohybu, v pauze a při statické výdrži.
const players = new WeakMap();
export function drawAthlete(canvas, ms, reduce) {
  const spec = exercises[canvas.dataset.pose];
  if (!spec) return false;
  const { clip } = spec;
  const frame = frameAt(spec, Math.max(0,ms), reduce);
  let player = players.get(canvas);
  if (!player || player.clip !== clip) {
    const image = new window.Image();
    player = { clip, image, frame, painted: -1 };
    players.set(canvas, player);
    image.onload = () => {
      if (canvas.isConnected && players.get(canvas) === player && player.painted !== player.frame) {
        paint(canvas, image, clip, player.frame);
        player.painted = player.frame;
      }
    };
    image.onerror = () => { if (canvas.isConnected) canvas.parentElement.classList.add('unavailable'); };
    image.src = clip.src;
  }
  player.frame = frame;
  if (player.painted !== frame && player.image.complete && player.image.naturalWidth) {
    paint(canvas, player.image, clip, frame);
    player.painted = frame;
  }
  return !reduce && !!(spec.circle || spec.down);
}
