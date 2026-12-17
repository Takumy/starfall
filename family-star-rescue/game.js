(() => {
  'use strict';
  const canvas = document.querySelector('#game');
  const ctx = canvas.getContext('2d');
  const overlay = document.querySelector('#overlay');
  const playButton = document.querySelector('#playButton');
  const toast = document.querySelector('#toast');
  const T = 40, COLS = 24, ROWS = 16, W = T * COLS, H = T * ROWS;
  const heroNames = ['Criss', 'Mia', 'Superbol', 'Takumy'];
  const heroSkills = ['HEARTSHIELD', 'STAR SIGHT', 'ROCK SMASH', 'COMET DASH'];
  const heroColors = ['#54b88d', '#ef87b8', '#559bea', '#777fce'];
  const abilityLabel = document.querySelector('#abilityLabel');
  const keys = new Set();
  const heroImage = new Image(); heroImage.src = 'art/characters.svg';
  let state = 'ready', hero = 0, player, cookie, stars, rockTiles, shield = 0, reveal = 0, dash = 0, dashDirection = { x: 0, y: 0 };
  let collected = 0, toastTimer = 0, previousTime = 0, pointer = null, particles = [], safePoint = { x: 100, y: 100 };
  const starSpots = [{ x: 4, y: 4 }, { x: 7, y: 12 }, { x: 18, y: 10 }, { x: 20, y: 6 }];
  const thorns = new Set(['4,7', '7,9', '17,4', '19,8', '15,12']);
  const hiddenStar = { x: 13, y: 5 };
  const bridgeRow = 7;
  const water = (x, y) => x >= 10 && x <= 11 && y >= 3 && y <= 12;
  const rockKey = (x, y) => `${x},${y}`;
  rockTiles = new Set([rockKey(10, 4), rockKey(11, 4), rockKey(6, 8)]);
  let bridgeTiles = new Set();
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  new ResizeObserver(resize).observe(canvas); resize();

  function setHero(n) {
    hero = n;
    document.querySelectorAll('.crew-card').forEach((el, i) => el.classList.toggle('active', i === n));
    abilityLabel.innerHTML = `${heroNames[n].toUpperCase()}'S ${heroSkills[n]} <b>SPACE</b>`;
  }
  document.querySelectorAll('.crew-card').forEach(el => el.addEventListener('click', () => setHero(Number(el.dataset.hero))));
  function setOverlay(mode) {
    const title = document.querySelector('#overlayTitle'), eyebrow = document.querySelector('#overlayEyebrow'), copy = document.querySelector('#overlayText'), hint = document.querySelector('#overlayHint');
    if (mode === 'ready') {
      eyebrow.textContent = 'A FAMILY ADVENTURE'; title.innerHTML = 'The stars<br><em>need a hand.</em>';
      copy.textContent = 'Five fallen stars are scattered through the Starwood. Switch heroes to use their special talents, and Cookie will sniff out the way.';
      playButton.innerHTML = "LET'S GO <span>→</span>";
      hint.innerHTML = 'MOVE &nbsp; ARROWS / WASD <span>·</span> SWITCH &nbsp; 1—4 <span>·</span> SPECIAL &nbsp; SPACE';
    } else if (mode === 'won') {
      eyebrow.textContent = 'THE STARWOOD IS SPARKLING AGAIN'; title.innerHTML = 'You did it,<br><em>team!</em>';
      copy.textContent = 'Every star is home, Cookie has a happy wag, and the whole forest is shining. What a lovely team.';
      playButton.innerHTML = 'PLAY AGAIN <span>↻</span>';
      hint.textContent = 'CRISS · MIA · SUPERBOL · TAKUMY · COOKIE';
    } else if (mode === 'paused') {
      eyebrow.textContent = 'A LITTLE BREATHER'; title.innerHTML = 'Adventure<br><em>paused.</em>';
      copy.textContent = 'The Starwood will wait right here for you.';
      playButton.innerHTML = 'KEEP GOING <span>→</span>';
      hint.textContent = 'PRESS P TO RESUME';
    }
    overlay.classList.remove('hidden');
  }
  function begin() {
    if (state === 'paused') { state = 'playing'; overlay.classList.add('hidden'); return; }
    collected = 0; shield = reveal = dash = 0; particles = []; bridgeTiles = new Set(); rockTiles = new Set([rockKey(10, 4), rockKey(11, 4), rockKey(6, 8)]);
    stars = starSpots.map(p => ({ ...p, got: false, phase: Math.random() * Math.PI * 2 }));
    player = { x: 100, y: 100, r: 12, vx: 0, vy: 0 };
    cookie = { x: 69, y: 110, r: 9, angle: 0 };
    safePoint = { x: player.x, y: player.y }; setHero(0); updateStars(); state = 'playing'; overlay.classList.add('hidden'); canvas.focus();
  }
  playButton.addEventListener('click', begin);
  document.querySelector('#restartButton').addEventListener('click', () => { state = 'ready'; setOverlay('ready'); begin(); });
  document.querySelector('#touchAbility').addEventListener('click', useAbility);
  function notify(message) { toast.textContent = message; toast.classList.add('show'); toastTimer = 2.2; }
  function updateStars() {
    document.querySelector('#starCount').textContent = `✦ ${collected} / 5`;
    document.querySelector('#starHud').textContent = `${collected} / 5`;
    document.querySelector('#starProgress').style.width = `${collected * 20}%`;
  }
  function chooseMove() {
    let x = 0, y = 0;
    if (keys.has('arrowleft') || keys.has('a')) x--;
    if (keys.has('arrowright') || keys.has('d')) x++;
    if (keys.has('arrowup') || keys.has('w')) y--;
    if (keys.has('arrowdown') || keys.has('s')) y++;
    if (pointer) {
      const dx = pointer.x - player.x, dy = pointer.y - player.y;
      if (Math.hypot(dx, dy) > 12) { x = Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : 0; y = Math.abs(dy) >= Math.abs(dx) ? Math.sign(dy) : 0; }
      else pointer = null;
    }
    if (x && y) { x *= .707; y *= .707; }
    return { x, y };
  }
  function tileAt(px, py) { return { x: Math.floor(px / T), y: Math.floor(py / T) }; }
  function blocked(px, py, allowWater = false) {
    const points = [[-8,-7],[8,-7],[-8,7],[8,7]];
    for (const [ox, oy] of points) {
      const { x, y } = tileAt(px + ox, py + oy);
      if (x < 1 || y < 1 || x >= COLS - 1 || y >= ROWS - 1) return true;
      if (rockTiles.has(rockKey(x, y))) return true;
      if (water(x, y) && !bridgeTiles.has(rockKey(x, y)) && !(hero === 1 && reveal > 0 && y === bridgeRow) && !allowWater) return true;
    }
    return false;
  }
  function movePlayer(dx, dy, allowWater = false) {
    const nx = player.x + dx, ny = player.y + dy;
    if (!blocked(nx, player.y, allowWater)) player.x = nx;
    if (!blocked(player.x, ny, allowWater)) player.y = ny;
  }
  function useAbility() {
    if (state !== 'playing') return;
    if (hero === 0) { shield = 5; notify('Criss surrounds the team with a heartshield!'); }
    if (hero === 1) { reveal = 8; bridgeTiles.add(rockKey(10, bridgeRow)); bridgeTiles.add(rockKey(11, bridgeRow)); notify('Mia spots a hidden star bridge!'); }
    if (hero === 2) {
      const { x, y } = tileAt(player.x, player.y);
      const candidates = [[x,y],[x-1,y],[x+1,y],[x,y-1],[x,y+1]];
      const found = candidates.find(([rx, ry]) => rockTiles.has(rockKey(rx, ry)));
      if (found) {
        rockTiles.delete(rockKey(found[0], found[1]));
        if (found[1] === 4 && (found[0] === 10 || found[0] === 11)) {
          bridgeTiles.add(rockKey(10, 4)); bridgeTiles.add(rockKey(11, 4));
          rockTiles.delete(rockKey(10, 4)); rockTiles.delete(rockKey(11, 4));
          notify('Superbol cleared a path across the stream!');
        } else notify('Superbol smashed a cracked stone!');
        burst((found[0]+.5)*T, (found[1]+.5)*T, '#fff0a5', 12);
      } else notify('Find a cracked stone and get close to it!');
    }
    if (hero === 3) {
      const dir = chooseMove();
      if (!dir.x && !dir.y) { notify('Pick a direction, then dash across the stream!'); return; }
      dashDirection = dir; dash = .31; notify('Takumy dashes like a comet!');
    }
  }
  function keydown(e) {
    const key = e.key.toLowerCase();
    if (['arrowleft','arrowright','arrowup','arrowdown',' '].includes(key)) e.preventDefault();
    keys.add(key);
    if (key >= '1' && key <= '4') setHero(Number(key)-1);
    if (key === ' ' && state === 'playing') useAbility();
    if (key === 'enter' && (state === 'ready' || state === 'won')) begin();
    if (key === 'p') {
      if (state === 'playing') { state = 'paused'; setOverlay('paused'); }
      else if (state === 'paused') begin();
    }
  }
  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  canvas.addEventListener('pointerdown', e => {
    if (state === 'ready' || state === 'won') { begin(); return; }
    const rect = canvas.getBoundingClientRect(); pointer = { x: (e.clientX-rect.left)/rect.width*W, y: (e.clientY-rect.top)/rect.height*H };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => { if (e.buttons && state === 'playing') { const rect=canvas.getBoundingClientRect(); pointer={x:(e.clientX-rect.left)/rect.width*W,y:(e.clientY-rect.top)/rect.height*H}; } });
  canvas.addEventListener('pointerup', () => { pointer = null; });

  function drawGround() {
    ctx.fillStyle = '#b7d59e'; ctx.fillRect(0,0,W,H);
    for (let y=1;y<ROWS-1;y++) for (let x=1;x<COLS-1;x++) {
      const n=(x*37+y*71+x*y*13)%17;
      ctx.fillStyle = n<4 ? '#b1d197' : n<8 ? '#bad89f' : '#b6d59d'; ctx.fillRect(x*T,y*T,T,T);
      ctx.fillStyle = n%3===0 ? '#99c783' : '#a2cd8a';
      ctx.globalAlpha=.38; ctx.beginPath(); ctx.ellipse(x*T+9+(n*7)%23,y*T+12+(n*11)%18,1.3,2.4,-.4,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
      if (n===0 || n===9) { ctx.fillStyle=n===0?'#f5d477':'#f7f0d7';ctx.beginPath();ctx.arc(x*T+29,y*T+29,2.3,0,Math.PI*2);ctx.fill();ctx.fillStyle='#e49e9c';ctx.beginPath();ctx.arc(x*T+28,y*T+27,1.1,0,Math.PI*2);ctx.fill(); }
    }
    // Stream crossing the heart of the Starwood.
    for(let y=3;y<=12;y++) for(let x=10;x<=11;x++) {
      const wave=Math.sin(performance.now()/700+y*1.7+x)*2;
      ctx.fillStyle='#76bdd0';ctx.fillRect(x*T,y*T,T,T);
      ctx.fillStyle='#9bd8da';ctx.globalAlpha=.65;ctx.beginPath();ctx.ellipse(x*T+20+wave,y*T+15,14,2.1,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
      ctx.fillStyle='#d5f3d9';ctx.globalAlpha=.55;ctx.beginPath();ctx.ellipse(x*T+8-wave,y*T+31,8,1.4,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
    }
    // Flowering shrubs decorate the perimeter while leaving a clear path.
    const bushes=[[2,2],[5,2],[8,2],[14,2],[18,2],[21,2],[2,5],[2,10],[2,13],[5,13],[9,13],[13,13],[17,13],[21,10],[21,4],[4,11],[8,5],[16,8],[19,12]];
    for(const [x,y] of bushes) drawBush(x*T+20,y*T+20,(x+y)%2?1:.86);
    // The star gate waits in the far corner.
    drawGate(21*T+20,13*T+20);
    // A little tree stump beside Cookie's starting trail.
    drawStump(4*T+20,10*T+20);
  }
  function drawBush(x,y,s=1){ctx.save();ctx.translate(x,y);ctx.scale(s,s);ctx.fillStyle='#477e58';ctx.beginPath();ctx.ellipse(0,5,16,10,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#76ae6e';ctx.beginPath();ctx.arc(-7,0,9,0,Math.PI*2);ctx.arc(4,-4,11,0,Math.PI*2);ctx.arc(11,2,8,0,Math.PI*2);ctx.fill();ctx.fillStyle='#e9a1a1';ctx.beginPath();ctx.arc(-6,-4,2.3,0,Math.PI*2);ctx.arc(8,-7,2,0,Math.PI*2);ctx.fill();ctx.fillStyle='#ffe18a';ctx.beginPath();ctx.arc(-6,-4,1,0,Math.PI*2);ctx.arc(8,-7,1,0,Math.PI*2);ctx.fill();ctx.restore()}
  function drawStump(x,y){ctx.fillStyle='#805a3b';ctx.beginPath();ctx.ellipse(x,y+5,12,8,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#bf8c5a';ctx.beginPath();ctx.ellipse(x,y,11,7,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#e2b77f';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(x,y,6,3.2,0,0,Math.PI*2);ctx.stroke()}
  function drawGate(x,y){const ready=collected>=5;ctx.save();ctx.translate(x,y);ctx.fillStyle=ready?'#ffe89a':'#87916d';ctx.globalAlpha=.3;ctx.beginPath();ctx.ellipse(0,14,24,10,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;ctx.strokeStyle=ready?'#edbd50':'#718665';ctx.lineWidth=5;ctx.beginPath();ctx.arc(0,0,16,Math.PI,0);ctx.lineTo(16,12);ctx.moveTo(-16,0);ctx.lineTo(-16,12);ctx.stroke();ctx.fillStyle=ready?'#fff5b4':'#cbd9b0';ctx.shadowColor=ready?'#ffdf67':'transparent';ctx.shadowBlur=ready?16:0;ctx.font='22px sans-serif';ctx.textAlign='center';ctx.fillText('✦',0,8);ctx.restore()}
  function drawRock(x,y,large=false){const cx=x*T+20,cy=y*T+20;ctx.fillStyle='#768276';ctx.beginPath();ctx.moveTo(cx-15,cy+10);ctx.lineTo(cx-17,cy-5);ctx.lineTo(cx-5,cy-15);ctx.lineTo(cx+8,cy-14);ctx.lineTo(cx+17,cy-3);ctx.lineTo(cx+14,cy+11);ctx.closePath();ctx.fill();ctx.fillStyle='#a5afa0';ctx.beginPath();ctx.moveTo(cx-13,cy-4);ctx.lineTo(cx-4,cy-13);ctx.lineTo(cx+5,cy-10);ctx.lineTo(cx-1,cy-3);ctx.closePath();ctx.fill();ctx.strokeStyle='#d5c691';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(cx+2,cy-7);ctx.lineTo(cx-3,cy);ctx.lineTo(cx+3,cy+3);ctx.lineTo(cx-2,cy+9);ctx.stroke();if(large)drawBush(cx+11,cy+8,.52)}
  function drawBridge(x,y,hidden=false){ctx.save();ctx.translate(x*T,y*T);ctx.fillStyle=hidden?'#e1bd62':'#bc8750';ctx.fillRect(2,2,T-4,T-4);ctx.strokeStyle=hidden?'#fff0ae':'#e6bf80';ctx.lineWidth=2;for(let yy=8;yy<36;yy+=9){ctx.beginPath();ctx.moveTo(5,yy);ctx.lineTo(35,yy);ctx.stroke()}ctx.strokeStyle=hidden?'#cfa44c':'#916d47';ctx.beginPath();ctx.moveTo(4,4);ctx.lineTo(4,36);ctx.moveTo(36,4);ctx.lineTo(36,36);ctx.stroke();ctx.restore()}
  function drawThorn(x,y){const cx=x*T+20,cy=y*T+20;ctx.fillStyle='#819a67';ctx.globalAlpha=.6;ctx.beginPath();ctx.ellipse(cx,cy+7,15,8,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;ctx.fillStyle='#738a52';for(let i=-1;i<=1;i++){ctx.beginPath();ctx.moveTo(cx+i*9,cy+8);ctx.lineTo(cx+i*9-4,cy-6-Math.abs(i)*2);ctx.lineTo(cx+i*9+5,cy+2);ctx.fill()}ctx.fillStyle='#f2bd61';ctx.beginPath();ctx.arc(cx,cy-2,3,0,Math.PI*2);ctx.fill()}
  function drawWorld() {
    drawGround();
    // Crossing options: Superbol's stone bridge, Mia's hidden bridge, or Takumy's dash.
    if (bridgeTiles.has(rockKey(10,4))) { drawBridge(10,4); drawBridge(11,4); }
    if (bridgeTiles.has(rockKey(10,bridgeRow))) { drawBridge(10,bridgeRow); drawBridge(11,bridgeRow,true); }
    if (hero===1 && reveal>0) { drawBridge(10,bridgeRow,true); drawBridge(11,bridgeRow,true); }
    for (const key of rockTiles) { const [x,y]=key.split(',').map(Number);drawRock(x,y,key==='6,8'); }
    for (const key of thorns) { const [x,y]=key.split(',').map(Number);drawThorn(x,y); }
    for (const star of stars) if (!star.got && (!star.hidden || (hero === 1 && reveal > 0))) {
      const sx=(star.x+.5)*T, sy=(star.y+.5)*T+Math.sin(performance.now()/350+star.phase)*3;
      if (star.x>11 && hero===1 && reveal>0) ctx.strokeStyle='#fff4a8'; else ctx.strokeStyle='#ffda6d';
      ctx.lineWidth=2;ctx.shadowColor='#ffda6d';ctx.shadowBlur=14;ctx.beginPath();ctx.moveTo(sx,sy-10);ctx.lineTo(sx+3,sy-3);ctx.lineTo(sx+10,sy);ctx.lineTo(sx+3,sy+3);ctx.lineTo(sx,sy+10);ctx.lineTo(sx-3,sy+3);ctx.lineTo(sx-10,sy);ctx.lineTo(sx-3,sy-3);ctx.closePath();ctx.fillStyle='#fff2ae';ctx.fill();ctx.stroke();ctx.shadowBlur=0;
    }
  }
  function drawSprite(index,x,y,scale=1,glow=false,angle=0){
    if(!heroImage.complete||!heroImage.naturalWidth){drawFallbackSprite(index,x,y,scale);return}
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(scale,scale);if(glow){ctx.shadowColor='#fff0a0';ctx.shadowBlur=14}
    ctx.drawImage(heroImage,index*96,0,96,112,-24,-28,48,56);ctx.restore();
  }
  function drawFallbackSprite(i,x,y,s){ctx.save();ctx.translate(x,y);ctx.scale(s,s);ctx.fillStyle=heroColors[i]||'#b7794c';ctx.beginPath();ctx.arc(0,0,i===4?15:16,0,Math.PI*2);ctx.fill();ctx.fillStyle='#ffe0bd';ctx.beginPath();ctx.arc(0,-5,9,0,Math.PI*2);ctx.fill();ctx.fillStyle='#34425a';ctx.beginPath();ctx.arc(-3,-6,1.3,0,Math.PI*2);ctx.arc(3,-6,1.3,0,Math.PI*2);ctx.fill();ctx.restore()}
  function burst(x,y,color,n=8){for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,s=25+Math.random()*65;particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.45+Math.random()*.4,color})}}
  function update(dt) {
    if (state!=='playing') return;
    if (shield>0) shield=Math.max(0,shield-dt);
    if (reveal>0) reveal=Math.max(0,reveal-dt);
    const m=chooseMove();
    if (dash>0) { const step=Math.min(dash,dt);movePlayer(dashDirection.x*850*step,dashDirection.y*850*step,true);dash-=step; }
    else {
      const speed=hero===3?205:150;
      player.vx=m.x*speed;player.vy=m.y*speed;
      movePlayer(player.vx*dt,player.vy*dt,false);
    }
    const safeTile=tileAt(player.x,player.y);
    if (Math.hypot(player.x-safePoint.x,player.y-safePoint.y)>15 && !blocked(player.x,player.y,false) && !thorns.has(rockKey(safeTile.x,safeTile.y))) safePoint={x:player.x,y:player.y};
    // Follow at a friendly trailing distance.
    const dx=player.x-cookie.x,dy=player.y-cookie.y,dist=Math.hypot(dx,dy);
    if(dist>29){const follow=Math.min(1,dt*4.4);cookie.x+=dx*follow;cookie.y+=dy*follow;cookie.angle=Math.atan2(dy,dx)}
    for(const star of stars) if(!star.got&&(!star.hidden||(hero===1&&reveal>0))&&Math.hypot(player.x-(star.x+.5)*T,player.y-(star.y+.5)*T)<24){star.got=true;collected++;updateStars();burst((star.x+.5)*T,(star.y+.5)*T,'#ffde72',15);notify(`A star found! ${collected} of 5 ✦`)}
    if(hero===1&&reveal>0&&!stars.some(s=>s.x===hiddenStar.x&&s.y===hiddenStar.y)) stars.push({...hiddenStar,got:false,phase:0,hidden:true});
    const pt=tileAt(player.x,player.y);
    if(thorns.has(rockKey(pt.x,pt.y))&&shield<=0){player.x=safePoint.x;player.y=safePoint.y;notify('Ouch! Switch to Criss for a heartshield through the thorny patch.');}
    if(pt.x===21&&pt.y===13){if(collected>=5){state='won';setOverlay('won')}else notify('The star gate needs all five little stars!');}
    if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)toast.classList.remove('show')}
    particles.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt});particles=particles.filter(p=>p.life>0);
    const nearest=stars.filter(s=>!s.got&&(!s.hidden||(hero===1&&reveal>0))).sort((a,b)=>Math.hypot(player.x-(a.x+.5)*T,player.y-(a.y+.5)*T)-Math.hypot(player.x-(b.x+.5)*T,player.y-(b.y+.5)*T))[0];
    document.querySelector('#tipText').textContent=nearest&&Math.hypot(player.x-(nearest.x+.5)*T,player.y-(nearest.y+.5)*T)<100?'Cookie found a little sparkle nearby! Follow the wagging tail.':hero===1&&reveal>0?'Mia can see a secret path over the stream!':'Every hero has a different way to help. Try switching when the path gets tricky!';
  }
  function draw() {
    ctx.clearRect(0,0,W,H);drawWorld();
    // Shield ring, Cookie, and active family hero.
    if(shield>0){ctx.strokeStyle=`rgba(255,230,135,${.6+.25*Math.sin(performance.now()/80)})`;ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(player.x,player.y,25,29,0,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#fff4b8';ctx.font='12px sans-serif';ctx.textAlign='center';ctx.fillText('♥',player.x,player.y-28)}
    const nearest=stars.filter(s=>!s.got&&(!s.hidden||(hero===1&&reveal>0))).sort((a,b)=>Math.hypot(cookie.x-(a.x+.5)*T,cookie.y-(a.y+.5)*T)-Math.hypot(cookie.x-(b.x+.5)*T,cookie.y-(b.y+.5)*T))[0];
    if(nearest)cookie.angle=Math.atan2((nearest.y+.5)*T-cookie.y,(nearest.x+.5)*T-cookie.x)+Math.PI/2;
    drawSprite(4,cookie.x,cookie.y,.65,false,cookie.angle);
    if(hero===1&&reveal>0){ctx.beginPath();ctx.arc(player.x,player.y,30+Math.sin(performance.now()/110)*2,0,Math.PI*2);ctx.strokeStyle='#fff0a2';ctx.lineWidth=2;ctx.setLineDash([3,5]);ctx.stroke();ctx.setLineDash([])}
    drawSprite(hero,player.x,player.y,1,hero===1&&reveal>0);
    particles.forEach(p=>{ctx.globalAlpha=Math.max(0,p.life);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,2.5,0,Math.PI*2);ctx.fill()});ctx.globalAlpha=1;
    // Soft vignette keeps the bright playfield calm and readable.
    const shade=ctx.createRadialGradient(W/2,H/2,150,W/2,H/2,570);shade.addColorStop(0,'#00000000');shade.addColorStop(1,'#33523a16');ctx.fillStyle=shade;ctx.fillRect(0,0,W,H);
  }
  function frame(now){const dt=Math.min((now-previousTime)/1000||0,.045);previousTime=now;update(dt);draw();requestAnimationFrame(frame)}
  setOverlay('ready');
  stars=starSpots.map(p=>({...p,got:false,phase:0}));
  player={x:100,y:100,r:12,vx:0,vy:0};cookie={x:69,y:110,r:9,angle:0};setHero(0);requestAnimationFrame(frame);
})();
