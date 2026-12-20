import {html,Component} from './vendor/htm-preact.js';
import {icon} from './morning-ui.js?v=32';
import {clock, comparable, signed, stamp, interval} from './progress.js';
import {exercises, sum} from './training.js';

export const palette=['#84e5ef','#ffbb6e','#acb8ff'];
export const value=(n,k)=>n==null?'–':k===2?clock(n):n;

function points(values,w,h,top=0,lo=Math.min(...values)-1,hi=Math.max(...values)+1) {
  return values.map((n,j)=>[values.length===1?w/2:j*w/(values.length-1),top+h-h*(n-lo)/(hi-lo)]);
}
// Monotónní úseky mezi měřeními neukazují smyšlené rekordy mezi dvěma body.
function curve(pts){
  let result='M'+pts[0].join(' ');
  function slope(k){
    if(k===0||k===pts.length-1)return 0;
    const a=pts[k][1]-pts[k-1][1],b=pts[k+1][1]-pts[k][1];
    return a*b<=0?0:2*a*b/(a+b);
  }
  for(let j=1;j<pts.length;j++){
    const [x,y]=pts[j],[u,v]=pts[j-1],s=(x-u)*.33;
    result+=` C${u+s} ${v+slope(j-1)/3},${x-s} ${y-slope(j)/3},${x} ${y}`;
  }
  return result;
}
const wash=id=>html`<defs><linearGradient id=${id} x2="0" y2="100%"><stop stop-color="currentColor" stop-opacity=".4"/><stop offset="1" stop-color="currentColor" stop-opacity=".01"/></linearGradient></defs>`;

export function spark(runs){
  const vals=comparable(runs,0).rows.map(r=>r.totals[0]);
  if(!vals.length)return null;
  const pts=points(vals,109,45,2),path=curve(pts),[x,y]=pts.at(-1);
  return html`<svg class="pr-spark" viewBox="-4 -4 117 58" aria-hidden="true">${wash('pr-spark')}
    ${vals.length>1&&html`<path d=${path+' L109 52H0Z'} fill="url(#pr-spark)"/>`}
    <path d=${path} fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>
    <circle cx=${x} cy=${y} r="3.3" fill="currentColor"/></svg>`;
}
export function bars(rows){
  if(!rows.length)return null;
  const group=Math.ceil(rows.length/14),bins=[];
  for(let i=0;i<rows.length;i+=group){
    const part=rows.slice(i,i+group);
    bins.push(sum(part.map(d=>d.score/d.habits.length))/part.length);
  }
  return html`<div class="pr-bars" aria-hidden="true">${bins.map(val=>html`<i style=${{height:Math.max(3,100*val)+'%'}}></i>`)}</div>`;
}

function geometry(rows,k){
  const values=rows.map(d=>d.totals[k]), step=k===2?5:1;
  const lo=Math.max(0,Math.floor((Math.min(...values)-step)/step)*step);
  const hi=lo+Math.ceil((Math.max(...values)+step-lo)/3/step)*3*step;
  const pts=points(values,303,116,8,lo,hi),path=curve(pts);
  const labels=[...new Set([0,1,2,3].map(n=>Math.round((rows.length-1)*n/3)))];
  return {pts,base:html`<g>
    ${wash('pr-area')}
    ${[0,1,2,3].map(n=>html`<path d=${'M0 '+(8+n*116/3)+'H303'} stroke="#fdffff27" stroke-dasharray="3 4"/>
      <text x="349" y=${12+n*116/3} text-anchor="end">${value(hi-n*(hi-lo)/3,k)}</text>`)}
    ${rows.length>1&&html`<path d=${path+' L303 124H0Z'} fill="url(#pr-area)"/><path d=${path} class="pr-trace"/>`}
    ${pts.length<=30&&pts.map(([x,y])=>html`<circle cx=${x} cy=${y} r=${pts.length<9?3.7:2.3} fill="currentColor"/>`)}
    ${labels.map((r,j)=>html`<text x=${pts[r][0]} y="147" text-anchor=${labels.length===1?'middle':j===0?'start':j===labels.length-1?'end':'middle'}>${stamp(rows[r])}</text>`)}
  </g>`};
}
export class Chart extends Component {
  state={k:0,rounds:null,index:null};
  scrub(e,n) {
    const rect=e.currentTarget.getBoundingClientRect();
    const x=((e.clientX-rect.left)/rect.width*360-8)/303;
    this.select(Math.round(x*(n-1)),n);
  }
  select(i,n) {
    const index=Math.max(0,Math.min(n-1,i));
    if(index!==this.state.index)this.setState({index});
  }
  plot(rows,k) {
    const n=rows.length;
    if(!n)return html`<p class="pr-empty">Starší záznamy nemají změřený čas planku. Graf se objeví po první zaznamenané výdrži.</p>`;
    const idx=Math.min(this.state.index??n-1,n-1),sel=rows[idx],total=sel.totals[k];
    const delta=idx?total-rows[idx-1].totals[k]:null;
    const description=delta==null?(n===1?'První měření':'První v období'):signed(delta)+(k===2?' s':'')+' oproti minule';
    const [x,y]=this.drawing.pts[idx];
    const detail=()=>this.props.show('run',sel);
    return html`<button class="pr-pick" onClick=${detail} aria-haspopup="dialog">
      <strong>${value(total,k)}</strong><span>${k===2?'výdrž celkem':k?'kliků celkem':'dřepů celkem'}<small>${description}</small></span>
      <span>${stamp(sel)}${icon('chevron-right',17)}</span>
    </button>
    <div class="pr-plot" role="slider" aria-label="Trénink v grafu"
      aria-valuetext=${stamp(sel)+' · '+exercises[k]+' '+value(total,k)+', '+sel.rounds+' kola'}
      aria-valuemin="1" aria-valuemax=${n} aria-valuenow=${idx+1} tabindex="0"
      onPointerDown=${e=>{e.currentTarget.setPointerCapture?.(e.pointerId);this.scrub(e,n)}}
      onPointerMove=${e=>{if(e.currentTarget.hasPointerCapture?.(e.pointerId))this.scrub(e,n)}}
      onKeyDown=${e=>{
        const next={ArrowLeft:idx-1,ArrowRight:idx+1,ArrowDown:idx-1,ArrowUp:idx+1,Home:0,End:n-1}[e.key];
        if(next!=null){e.preventDefault();this.select(next,n)}
        if(e.key==='Enter'||e.key===' '){e.preventDefault();detail()}
      }}>
      <svg viewBox="-8 0 360 152" aria-hidden="true">
        ${this.drawing.base}
        <path d=${'M'+x+' 3V124'} stroke="currentColor" opacity=".8" stroke-dasharray="3 3"/>
        <circle cx=${x} cy=${y} r="11" fill="currentColor" opacity=".18"/>
        <circle cx=${x} cy=${y} r="5.6" stroke="white" stroke-width="2.4" fill="currentColor"/>
      </svg>
    </div>`;
  }
  render({period:p,train},{k,rounds}){
    if(!p.runs.length)return html`<div class="pr-empty">V tomto období zatím nemáš dokončený trénink.
      <button class="pr-link" onClick=${train}>Přejít na trénink ${icon('chevron-right',17)}</button></div>`;
    if(this.last!==p || this.metric!==k || this.count!==rounds){
      this.last=p;this.metric=k;this.count=rounds;
      this.sample=comparable(p.runs,k,rounds);
      this.drawing=this.sample.rows.length?geometry(this.sample.rows,k):null;
    }
    const {groups,count,rows}=this.sample;
    return html`<div class="pr-row pr-heading"><h2>Vývoj výkonu</h2><span>${interval(p.start,p.end)}</span></div>
      <div class="pr-metrics" role="group" aria-label="Cvik">${exercises.map((name,i)=>html`
      <button aria-pressed=${String(k===i)} style=${{'--col':palette[i]}}
        onClick=${()=>this.setState({k:i,index:null})}>${name}</button>`)}</div>
      ${groups.length>1&&html`<div class="pr-rounds" role="group" aria-label="Počet kol">
        ${groups.map(c=>html`<button aria-pressed=${String(c===count)}
          onClick=${()=>this.setState({rounds:c,index:null})}>${c} kola</button>`)}</div>`}
      <div class="pr-graph" style=${{'--col':palette[k]}}>${this.plot(rows,k)}</div>`;
  }
}
