/* Maze Run - touch-friendly PWA maze
   Author: ChatGPT (for Harunono)
*/

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });

const ui = {
  level: document.getElementById('level'),
  time: document.getElementById('time'),
  best: document.getElementById('best'),
  btnRestart: document.getElementById('btnRestart'),
  btnNext: document.getElementById('btnNext'),
  btnShare: document.getElementById('btnShare'),
  btnVibrate: document.getElementById('btnVibrate'),
  vibState: document.getElementById('vibState'),
  btnTheme: document.getElementById('btnTheme'),
  arrows: {
    up: document.getElementById('btnUp'),
    down: document.getElementById('btnDown'),
    left: document.getElementById('btnLeft'),
    right: document.getElementById('btnRight'),
  }
};

let theme = localStorage.getItem('maze_theme') || 'dark';
if (theme === 'light') document.documentElement.classList.add('light');

let allowVibrate = localStorage.getItem('maze_vibrate') !== 'OFF';
ui.vibState.textContent = allowVibrate ? 'ON' : 'OFF';

function vibrate(ms=10){ if(allowVibrate && navigator.vibrate) navigator.vibrate(ms); }

// --------- Maze generator (recursive backtracker) ---------
class Maze {
  constructor(cols, rows){
    this.cols = cols; this.rows = rows;
    this.grid = [];
    for(let r=0;r<rows;r++){
      const row = [];
      for(let c=0;c<cols;c++){
        row.push({ visited:false, walls:[true,true,true,true] }); // top,right,bottom,left
      }
      this.grid.push(row);
    }
    this.start = {c:0, r:0};
    this.goal  = {c:cols-1, r:rows-1};
    this.generate();
  }
  neighbors(c,r){
    const n=[];
    if(r>0) n.push({c,r:r-1, dir:0});                   // up
    if(c<this.cols-1) n.push({c:c+1,r, dir:1});         // right
    if(r<this.rows-1) n.push({c,r:r+1, dir:2});         // down
    if(c>0) n.push({c:c-1,r, dir:3});                   // left
    return n;
  }
  generate(){
    const stack=[];
    let c=0,r=0;
    this.grid[r][c].visited=true;
    stack.push({c,r});
    while(stack.length){
      const cur = stack[stack.length-1];
      const nbs = this.neighbors(cur.c,cur.r).filter(nb=>!this.grid[nb.r][nb.c].visited);
      if(nbs.length===0){ stack.pop(); continue; }
      const nb = nbs[Math.floor(Math.random()*nbs.length)];
      // break wall both sides
      this.grid[cur.r][cur.c].walls[nb.dir]=false;
      const opposite = (nb.dir+2)%4;
      this.grid[nb.r][nb.c].walls[opposite]=false;
      this.grid[nb.r][nb.c].visited=true;
      stack.push({c:nb.c,r:nb.r});
    }
    // mark unvisited -> make sure connected (edge case)
    for(let rr=0; rr<this.rows; rr++){
      for(let cc=0; cc<this.cols; cc++){
        this.grid[rr][cc].visited=false;
      }
    }
  }
}

// --------- Game state ---------
const state = {
  level: parseInt(localStorage.getItem('maze_level') || '1',10),
  cols: 9, rows: 13,
  cell: 0, pad: 10,
  player: { c:0, r:0 },
  startedAt: 0,
  elapsed: 0,
  running: false,
  maze: null,
};

function levelToSize(lv){
  // scale up size every 2 levels
  const baseC = 7, baseR = 11;
  const inc = Math.floor((lv-1)/2);
  return { cols: baseC + inc, rows: baseR + inc };
}

function reset(level=state.level){
  const size = levelToSize(level);
  state.cols = size.cols; state.rows = size.rows;
  state.maze = new Maze(state.cols, state.rows);
  state.player = { c:0, r:0 };
  state.running = true;
  state.elapsed = 0;
  state.startedAt = performance.now();
  ui.level.textContent = String(level);
  ui.best.textContent = getBestText(level);
  resizeCanvas();
  draw();
}

function getBestKey(level){ return `maze_best_${level}`; }
function getBestText(level){
  const v = localStorage.getItem(getBestKey(level));
  return v ? formatTime(parseFloat(v)) : '--:--.-';
}
function updateBest(level, elapsed){
  const k = getBestKey(level);
  const prev = parseFloat(localStorage.getItem(k) || '1e12');
  if(elapsed < prev){
    localStorage.setItem(k, String(elapsed));
  }
}

function formatTime(ms){
  const total = ms/1000;
  const m = Math.floor(total/60);
  const s = Math.floor(total%60);
  const t = Math.floor((total*10)%10);
  return `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}.${t}`;
}

// --------- Rendering ---------
function resizeCanvas(){
  const w = Math.min(window.innerWidth*0.92, 520);
  const h = w*1.2;
  canvas.width = Math.floor(w);
  canvas.height = Math.floor(h);
  const pad = state.pad;
  const cellW = (canvas.width - pad*2) / state.cols;
  const cellH = (canvas.height - pad*2) / state.rows;
  state.cell = Math.floor(Math.min(cellW, cellH));
}

function draw(){
  const {cell, pad, cols, rows, player, maze} = state;
  ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('background-color') || '#0b1220';
  ctx.fillRect(0,0,canvas.width,canvas.height);

  const ox = Math.floor((canvas.width - (cell*cols))/2);
  const oy = Math.floor((canvas.height - (cell*rows))/2);

  // grid walls
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = Math.max(2, Math.floor(cell*0.08));
  ctx.lineCap = 'square';
  for(let r=0;r<rows;r++){
    for(let c=0;c<cols;c++){
      const x = ox + c*cell;
      const y = oy + r*cell;
      const w = maze.grid[r][c].walls;
      ctx.beginPath();
      if(w[0]){ ctx.moveTo(x,y); ctx.lineTo(x+cell,y); }       // top
      if(w[1]){ ctx.moveTo(x+cell,y); ctx.lineTo(x+cell,y+cell);} // right
      if(w[2]){ ctx.moveTo(x,y+cell); ctx.lineTo(x+cell,y+cell);} // bottom
      if(w[3]){ ctx.moveTo(x,y); ctx.lineTo(x,y+cell);}        // left
      ctx.stroke();
    }
  }

  // start & goal
  const startX = ox + 0*cell + cell/2;
  const startY = oy + 0*cell + cell/2;
  const goalX  = ox + (cols-1)*cell + cell/2;
  const goalY  = oy + (rows-1)*cell + cell/2;
  const rad = cell*0.28;

  ctx.fillStyle = '#22c55e';
  ctx.beginPath(); ctx.arc(startX,startY,rad,0,Math.PI*2); ctx.fill();
  ctx.fillStyle = '#ef4444';
  ctx.beginPath(); ctx.arc(goalX,goalY,rad,0,Math.PI*2); ctx.fill();

  // player
  const px = ox + player.c*cell + cell/2;
  const py = oy + player.r*cell + cell/2;
  ctx.fillStyle = '#60a5fa';
  ctx.beginPath(); ctx.arc(px,py,rad*0.85,0,Math.PI*2); ctx.fill();
}

function step(){
  if(state.running){
    const now = performance.now();
    state.elapsed = now - state.startedAt;
    ui.time.textContent = formatTime(state.elapsed);
  }
  draw();
  requestAnimationFrame(step);
}

// --------- Movement ---------
function canMove(dc,dr){
  const {player, maze} = state;
  const c = player.c, r = player.r;
  const dir = dr<0?0 : dc>0?1 : dr>0?2 : 3;
  if(maze.grid[r][c].walls[dir]) return false;
  const nc = c+dc, nr = r+dr;
  if(nc<0||nr<0||nc>=state.cols||nr>=state.rows) return false;
  return true;
}
function move(dc,dr){
  if(!canMove(dc,dr)){ vibrate(6); return; }
  state.player.c += dc;
  state.player.r += dr;
  vibrate(3);
  // goal?
  if(state.player.c===state.cols-1 && state.player.r===state.rows-1){
    state.running = false;
    updateBest(state.level, state.elapsed);
    ui.best.textContent = getBestText(state.level);
    setTimeout(()=>{
      alert(`クリア！タイム: ${formatTime(state.elapsed)}`);
    }, 50);
  }
}

ui.arrows.up.addEventListener('click', ()=>move(0,-1));
ui.arrows.down.addEventListener('click', ()=>move(0,1));
ui.arrows.left.addEventListener('click', ()=>move(-1,0));
ui.arrows.right.addEventListener('click', ()=>move(1,0));

// swipe
let tsX=0, tsY=0, moving=false;
canvas.addEventListener('touchstart', (e)=>{
  const t=e.changedTouches[0]; tsX=t.clientX; tsY=t.clientY; moving=true;
}, {passive:true});
canvas.addEventListener('touchend', (e)=>{
  if(!moving) return;
  const t=e.changedTouches[0];
  const dx=t.clientX-tsX, dy=t.clientY-tsY;
  const ax=Math.abs(dx), ay=Math.abs(dy);
  if(Math.max(ax,ay) < 12) return; // ignore small
  if(ax>ay){ move(dx>0?1:-1,0); } else { move(0, dy>0?1:-1); }
  moving=false;
}, {passive:true});

// keyboard
window.addEventListener('keydown',(e)=>{
  const k=e.key;
  if(k==='ArrowUp' || k==='w') move(0,-1);
  if(k==='ArrowDown'|| k==='s') move(0,1);
  if(k==='ArrowLeft'|| k==='a') move(-1,0);
  if(k==='ArrowRight'|| k==='d') move(1,0);
});

// UI buttons
ui.btnRestart.addEventListener('click', ()=> reset(state.level));
ui.btnNext.addEventListener('click', ()=> { state.level++; localStorage.setItem('maze_level', String(state.level)); reset(state.level); });
ui.btnShare.addEventListener('click', async ()=>{
  const text = `Maze Run Lv.${state.level} クリアタイム ${formatTime(state.elapsed)}`;
  if(navigator.share){
    try{ await navigator.share({ text, title:'Maze Run' }); }catch{}
  }else{
    prompt('共有テキスト', text);
  }
});
ui.btnVibrate.addEventListener('click', ()=>{
  allowVibrate = !allowVibrate;
  ui.vibState.textContent = allowVibrate ? 'ON':'OFF';
  localStorage.setItem('maze_vibrate', allowVibrate?'ON':'OFF');
});
ui.btnTheme.addEventListener('click', ()=>{
  if(theme==='dark'){ theme='light'; document.documentElement.classList.add('light'); }
  else{ theme='dark'; document.documentElement.classList.remove('light'); }
  localStorage.setItem('maze_theme', theme);
  draw();
});

// init
window.addEventListener('resize', resizeCanvas);
reset(state.level);
requestAnimationFrame(step);
