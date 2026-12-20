import { Component, html } from './vendor/htm-preact.js';
import { guideHeader, guideNext } from './morning-ui.js?v=32';
import { recordings } from './recordings.js';

const clock = seconds => Math.floor(seconds/60) + ':' + String(Math.floor(seconds%60)).padStart(2, '0');
const titles = { full: 'Ranní motivace', short: 'Připomenutí' };
const skipIcon = (forward,seconds) => html`<svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
  <path d="M12 2.8 7.5 7 12 11M8.2 7.2A12 12 0 1 1 4.7 13" fill="none" stroke="currentColor"
    stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" transform=${forward ? 'translate(32,0) scale(-1,1)' : null}/>
  <text x="16" y="21" font-size="12" font-weight="680" text-anchor="middle" fill="currentColor">${seconds}</text>
</svg>`;

// Jedna zvuková stopa pro obě verze. Přepnutí ani zavření nic nezapisuje do návyků.
export class Speech extends Component {
  constructor(props) {
    super(props);
    this.state = { mode: props.mode, elapsed: 0, playing: false, error: false, ended: false };
    this.request = 0;
  }
  componentDidMount() {
    const {guided}=this.props;
    if (!guided) return;
    this.onHide=()=>{ if (document.hidden) { this.savePosition(); this.stop(); } };
    document.addEventListener('visibilitychange',this.onHide);
    this.audio.src=recordings.full.src;
    if (guided.audioFrom) {
      // Safari může vyhodit první posun před načtením délky MP3.
      this.resumeAt=guided.audioFrom;
      this.setState({elapsed:this.resumeAt});
      this.audio.addEventListener('loadedmetadata',()=>{
        this.seek(this.resumeAt);
        this.resumeAt=null;
      },{once:true});
      this.audio.preload='metadata';
    }
    if (!document.hidden) this.play();
  }
  componentWillUnmount() {
    if (this.onHide) document.removeEventListener('visibilitychange',this.onHide);
    this.savePosition();
    this.stop();
  }
  savePosition() {
    // Událost pause může dorazit až po zavření obrazovky.
    if (this.audio && !this.audio.ended && this.resumeAt==null)
      this.props.guided?.position(this.audio.currentTime);
  }
  stop() {
    this.request++;
    if (this.audio && !this.audio.paused) this.audio.pause();
  }
  close() {
    this.stop();
    this.dialog.close();
    this.trigger.focus({preventScroll:true});
  }
  play() {
    const id = ++this.request;
    this.setState({ error: false, ended: false });
    // Safari potřebuje play() přímo v obsluze klepnutí, i při prvním načtení.
    this.audio.play().catch(e => {
      if (e.name === "NotAllowedError" || e.name === "AbortError") return;
      if (this.request === id && (this.dialog?.open||this.props.guided)) this.setState({error:true, playing:false});
    });
  }
  select(mode) {
    this.stop();
    this.audio.src = recordings[mode].src;
    this.setState({ mode, elapsed:0, playing:false });
    this.play();
  }
  seek(time) {
    const t = Math.max(0, Math.min(time, recordings[this.state.mode].duration));
    if (this.resumeAt!=null) this.resumeAt=t;
    this.audio.currentTime = t;
    this.setState({ elapsed:t, ended:false });
  }
  render({ mode: suggested, icon, training, start, guided }, { mode, elapsed, playing, ended, error }) {
    const jump=guided?15:10;
    const {duration, captions, wave} = recordings[mode];
    const cue = captions.find(([from,to], i) => from <= elapsed && elapsed < Math.min(to + 0.95, captions[i+1]?.[0] ?? duration));
    const line = cue?.[2] || (ended ? 'One life. Your life.' : '');
    // Dvě krátké věty čti po řádcích, i když by první slovo druhé vyšlo nahoru.
    const caption = line.replace(/^(.{6,18}[.!?]) (.{6,18})$/, '$1\n$2');
    const launch = () => {
      this.dialog.showModal();
      this.select(suggested);
    };
    const again = () => {
      if (error) return this.select(mode);
      if (playing) return this.audio.pause();
      if (ended || this.audio.ended) this.seek(0);
      this.play();
    };
    const seconds = recordings[suggested].duration;
    const percent = Math.max(0, Math.min(100, 100*elapsed/duration));
    const media=html`<audio preload="none" ref=${el=>this.audio=el}
            onPlaying=${()=>this.setState({playing:true,error:false})}
            onPause=${e=>{this.setState({playing:false});if(this.resumeAt==null)guided?.position(e.target.currentTime)}}
            onEnded=${()=>guided?guided.advance():this.setState({playing:false,ended:true,elapsed:duration})}
            onTimeUpdate=${e=>{
              if (this.resumeAt!=null) return;
              const t=Math.min(duration,e.target.currentTime);
              this.setState({elapsed:t});
              if(guided && Math.abs(t-guided.audioFrom)>=5)guided.position(t);
            }}
            onError=${()=>(this.dialog?.open||this.props.guided) && this.setState({playing:false,error:true})}></audio>`;
    const controls=html`<div class="avenue" aria-hidden="true"></div>
          <div class=${'words' + (line.length>63 ? ' long' : line.length>38 ? ' medium' : '')}>
            ${error ? html`<p role="alert">Nahrávka se nenačetla. Zkus to znovu.</p>`
             : html`<p lang="en" key=${cue?.[0] ?? 'music'}>${guided && caption.includes('\n') ?
                html`${caption.split('\n')[0]}<br/><span>${caption.split('\n')[1]}</span>` : caption || icon('audio-lines',29)}</p>`}
          </div>
          <div class="record-time">
            <time>${clock(elapsed)}</time>
            <div class="scrub" style=${{'--percent':percent+'%'}}>
              <svg viewBox="0 0 336 44" preserveAspectRatio="none" aria-hidden="true">
                <defs><linearGradient id="wave-color" x1="0" x2="1" y1="0" y2="0">
                  <stop offset=${percent+'%'} stop-color="var(--warm)"/><stop offset=${percent+'%'} stop-color="#fff5"/>
                </linearGradient></defs>
                <path d=${wave.map((h,i)=>'M'+(4*i+2)+' '+(22-h/2)+'v'+h).join(' ')}
                  stroke="url(#wave-color)" stroke-width="2.65" stroke-linecap="round"/>
              </svg>
              <input type="range" min="0" max=${duration} step="0.1" value=${elapsed}
                aria-label="Pozice v nahrávce" aria-valuetext=${clock(elapsed)+' z '+clock(duration)}
                onInput=${e=>this.seek(+e.currentTarget.value)}/>
            </div>
            <time>${clock(duration)}</time>
          </div>
          <div class="transport">
            <button aria-label="Zpět o ${jump} sekund" disabled=${error} onClick=${()=>this.seek(elapsed-jump)}>${skipIcon(false,jump)}</button>
            <button class="play" aria-label=${error?'Zkusit znovu':ended?'Přehrát znovu':playing?'Pozastavit poslech':'Přehrát'} onClick=${again}>
              ${icon(error||ended?'rotate-ccw':playing?'pause':'play',29)}
            </button>
            <button aria-label="Vpřed o ${jump} sekund" disabled=${error} onClick=${()=>this.seek(elapsed+jump)}>${skipIcon(true,jump)}</button>
          </div>`;
    if (guided) return html`<section class="am-scene am-voice">
      ${media}
      ${guideHeader({...guided,leave:()=>{this.savePosition();guided.leave()}},percent/100)}
      ${controls}
      ${guideNext(guided)}
    </section>`;
    return html`<div class="motivation">
      <button class="listen glass" aria-haspopup="dialog" ref=${el=>this.trigger=el}
        aria-label=${'Přehrát motivaci, '+titles[suggested]+', '+clock(seconds)} onClick=${launch}>
        ${icon('audio-waveform',21)}${training && html`<span>Motivace</span>`}
        <time>${clock(seconds)}</time>
      </button>
      <dialog class="speech" aria-labelledby="speech-title" ref=${el=>this.dialog=el}
        onCancel=${e=>{ e.preventDefault(); this.close(); }}
        onClick=${e=>{ if (e.target===this.dialog) this.close(); }}>
        <div class="speech-body">
          ${media}
          <header class="record-title">
            <button class="round glass" aria-label="Zavřít poslech" onClick=${()=>this.close()}>${icon('chevron-down',23)}</button>
            <span>Motivace</span>
          </header>
          <div class="record-cover">
            <img src="icons/olyl-sunrise-180.png" alt="" width="62" height="62" />
            <div><h2 id="speech-title" lang="en">One Life Your Life</h2>
              <p>${mode==='full' ? 'AI hlas a úryvky z podcastu' : 'Armando Nava Jr. · podcast'}</p>
            </div>
          </div>
          <div class="segments" role="group" aria-label="Nahrávka">
            <i aria-hidden="true" style=${{transform:mode==='short' ? 'translateX(100%)':'none'}}></i>
            ${Object.keys(titles).map(k=>html`<button key=${k} aria-pressed=${String(k===mode)}
              onClick=${()=>{ if (mode!==k) this.select(k); }}>
              ${titles[k]}<small>${clock(recordings[k].duration)}</small>
            </button>`)}
          </div>
          ${controls}
          ${(training||mode==='full') && html`<button class="start-after primary" onClick=${()=>{this.close(); start();}}>
            ${icon('dumbbell',19)} Začít trénink
          </button>`}
        </div>
      </dialog>
    </div>`;
  }
}
