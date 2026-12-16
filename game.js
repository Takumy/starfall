(() => {
  const canvas = document.querySelector('#game');
  const ctx = canvas.getContext('2d');
  const scoreEl = document.querySelector('#score');
  const bestEl = document.querySelector('#bestScore');
  const cabinetBestEl = document.querySelector('#cabinetBest');
  const waveEl = document.querySelector('#wave');
  const livesEl = document.querySelector('#lives');
  const overlay = document.querySelector('#overlay');
  const overlayTitle = document.querySelector('#overlayTitle');
  const overlayEyebrow = document.querySelector('#overlayEyebrow');
  const overlayText = document.querySelector('#overlayText');
  const startButton = document.querySelector('#startButton');
  const overlayFoot = document.querySelector('#overlayFoot');
  const keys = new Set();
  const W = 800, H = 550;
  let state = 'ready', score = 0, best = Number(localStorage.getItem('starfall-best') || 0), lives = 3, wave = 1;
  let player, enemies = [], bullets = [], enemyBullets = [], particles = [], stars = [], lastShot = 0, lastTime = 0, wavePause = 0;
  let soundOn = false, audio;
  const pad = n => String(n).padStart(6, '0');
  bestEl.textContent = cabinetBestEl.textContent = pad(best);
  function resize(){const dpr=Math.min(devicePixelRatio||1,2),r=canvas.getBoundingClientRect();canvas.width=Math.round(r.width*dpr);canvas.height=Math.round(r.height*dpr);ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0)}
  new ResizeObserver(resize).observe(canvas); resize();
  for(let i=0;i<100;i++)stars.push({x:Math.random()*W,y:Math.random()*H,r:Math.random()*1.5+.25,s:Math.random()*.35+.08,a:Math.random()*.65+.15});
  function newGame(){score=0;lives=3;wave=1;player={x:W/2,y:H-48,w:34,h:25,speed:390,invuln:0};bullets=[];enemyBullets=[];particles=[];makeWave();updateHud();state='playing';overlay.classList.add('hidden');canvas.focus()}
  function makeWave(){enemies=[];const rows=Math.min(3+Math.floor((wave-1)/2),5),cols=8;for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)enemies.push({x:120+c*79,y:76+r*43,w:28,h:21,row:r,alive:true});waveEl.textContent=String(wave).padStart(2,'0');document.querySelector('#sectorLabel').textContent=String(wave).padStart(2,'0')}
  function updateHud(){scoreEl.textContent=pad(score);livesEl.textContent=Array.from({length:3},(_,i)=>i<lives?'◆':'◇').join(' ');if(score>best){best=score;localStorage.setItem('starfall-best',best);bestEl.textContent=cabinetBestEl.textContent=pad(best)}}
  function begin(){if(state==='ready'||state==='over')newGame();else if(state==='paused'){state='playing';overlay.classList.add('hidden')}}
  startButton.addEventListener('click',begin);
  window.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight',' ','ArrowUp','ArrowDown'].includes(e.key))e.preventDefault();keys.add(e.key.toLowerCase());if(e.key==='Enter'&&(state==='ready'||state==='over'||state==='paused'))begin();if(e.key.toLowerCase()==='p'){if(state==='playing'){state='paused';showOverlay('PAUSED','Take a breath, pilot.','RESUME GAME','PRESS P OR ENTER TO RESUME')}else if(state==='paused')begin()}});
  window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
  let pointerDown=false;
  canvas.addEventListener('pointerdown',e=>{pointerDown=true;canvas.setPointerCapture(e.pointerId);if(state==='ready'||state==='over')begin();movePointer(e);shoot()});
  canvas.addEventListener('pointermove',e=>{if(pointerDown&&state==='playing')movePointer(e)});
  canvas.addEventListener('pointerup',()=>pointerDown=false);
  function movePointer(e){const r=canvas.getBoundingClientRect();player.x=Math.max(24,Math.min(W-24,(e.clientX-r.left)/r.width*W))}
  document.querySelector('#soundButton').addEventListener('click',e=>{soundOn=!soundOn;e.currentTarget.innerHTML=(soundOn?'♫':'♩')+' <span>'+(soundOn?'SOUND ON':'SOUND OFF')+'</span>';if(soundOn)tone(440,.07)});
  function tone(freq,duration=.08){if(!soundOn)return;try{audio=audio||new AudioContext();const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=freq;o.type='sine';g.gain.setValueAtTime(.035,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+duration);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+duration)}catch(_){}}
  function shoot(){if(state!=='playing'||performance.now()-lastShot<230)return;lastShot=performance.now();bullets.push({x:player.x,y:player.y-15,vy:-520});tone(660,.05)}
  function showOverlay(eyebrow,title,text,button,foot){overlayEyebrow.textContent=eyebrow;overlayTitle.textContent=title;overlayText.textContent=text;startButton.innerHTML=button+' <span>↗</span>';overlayFoot.textContent=foot;overlay.classList.remove('hidden')}
  function endGame(){state='over';showOverlay('SIGNAL LOST','Game over, pilot.','You scored '+pad(score)+'. The galaxy thanks you.','PLAY AGAIN','PRESS ENTER TO LAUNCH AGAIN')}
  function burst(x,y,color,n=8){for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,s=Math.random()*130+35;particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.35+Math.random()*.45,max:.8,color})}}
  function update(dt,now){stars.forEach(s=>{s.y+=s.s*50*dt;if(s.y>H)s.y=0});if(state!=='playing')return;
    if(keys.has('arrowleft')||keys.has('a'))player.x-=player.speed*dt;if(keys.has('arrowright')||keys.has('d'))player.x+=player.speed*dt;player.x=Math.max(25,Math.min(W-25,player.x));if(keys.has(' ')||keys.has('arrowup'))shoot();if(player.invuln>0)player.invuln-=dt;
    bullets.forEach(b=>b.y+=b.vy*dt);bullets=bullets.filter(b=>b.y>-10);
    const alive=enemies.filter(e=>e.alive);if(alive.length){const dir=Math.sin(now/650+wave)*1;for(const e of alive){e.x+=dir*42*dt;e.y+=Math.sin(now/500+e.x*.01)*4*dt;if(Math.random()<dt*(.035+wave*.006))enemyBullets.push({x:e.x,y:e.y+10,vy:170+wave*11})}if(alive.some(e=>e.x<22||e.x>W-22)){alive.forEach(e=>{e.y+=18});alive.forEach(e=>{e.x=Math.max(22,Math.min(W-22,e.x))})}}
    enemyBullets.forEach(b=>b.y+=b.vy*dt);enemyBullets=enemyBullets.filter(b=>b.y<H+10);
    bullets.forEach(b=>{for(const e of enemies)if(e.alive&&Math.abs(b.x-e.x)<17&&Math.abs(b.y-e.y)<14){e.alive=false;b.y=-30;score+=10+(4-e.row)*5;burst(e.x,e.y,e.row===0?'#d8ff68':'#ff5b99',7);tone(180+e.row*60,.06);updateHud();break}});
    enemyBullets.forEach(b=>{if(player.invuln<=0&&Math.abs(b.x-player.x)<20&&Math.abs(b.y-player.y)<17){b.y=H+20;lives--;player.invuln=1.5;burst(player.x,player.y,'#7bdcff',15);tone(110,.2);updateHud();if(lives<=0)endGame()}});
    if(enemies.some(e=>e.alive&&e.y>player.y-24)){lives=0;updateHud();endGame()}
    if(!enemies.some(e=>e.alive)&&state==='playing'){wavePause+=dt;if(wavePause>1.1){wavePause=0;wave++;makeWave()}}else wavePause=0;
    particles.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt});particles=particles.filter(p=>p.life>0);
  }
  function draw(){ctx.clearRect(0,0,W,H);ctx.fillStyle='#080b15';ctx.fillRect(0,0,W,H);stars.forEach(s=>{ctx.globalAlpha=s.a*(.65+.35*Math.sin(performance.now()/700+s.x));ctx.fillStyle='#d5defe';ctx.fillRect(s.x,s.y,s.r,s.r)});ctx.globalAlpha=1;
    ctx.strokeStyle='#ffffff08';ctx.lineWidth=1;for(let y=0;y<H;y+=55){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke()}
    enemies.forEach(e=>{if(!e.alive)return;ctx.save();ctx.translate(e.x,e.y);ctx.fillStyle=e.row===0?'#d8ff68':e.row%2?'#ff5b99':'#8d7cff';ctx.shadowColor=ctx.fillStyle;ctx.shadowBlur=10;ctx.beginPath();ctx.moveTo(-14,-7);ctx.lineTo(-8,-11);ctx.lineTo(-4,-7);ctx.lineTo(4,-7);ctx.lineTo(8,-11);ctx.lineTo(14,-7);ctx.lineTo(12,5);ctx.lineTo(5,9);ctx.lineTo(3,5);ctx.lineTo(-3,5);ctx.lineTo(-5,9);ctx.lineTo(-12,5);ctx.closePath();ctx.fill();ctx.shadowBlur=0;ctx.fillStyle='#101526';ctx.fillRect(-8,-2,4,3);ctx.fillRect(4,-2,4,3);ctx.restore()});
    bullets.forEach(b=>{ctx.fillStyle='#d8ff68';ctx.shadowColor='#d8ff68';ctx.shadowBlur=12;ctx.fillRect(b.x-2,b.y-8,4,13)});ctx.shadowBlur=0;
    enemyBullets.forEach(b=>{ctx.fillStyle='#ff5b99';ctx.shadowColor='#ff5b99';ctx.shadowBlur=10;ctx.beginPath();ctx.arc(b.x,b.y,3,0,Math.PI*2);ctx.fill()});ctx.shadowBlur=0;
    particles.forEach(p=>{ctx.globalAlpha=Math.max(0,p.life/p.max);ctx.fillStyle=p.color;ctx.fillRect(p.x,p.y,3,3)});ctx.globalAlpha=1;
    if(player&&(state==='playing'||state==='paused')){if(player.invuln<=0||Math.floor(performance.now()/100)%2===0){ctx.save();ctx.translate(player.x,player.y);ctx.fillStyle='#7bdcff';ctx.shadowColor='#7bdcff';ctx.shadowBlur=16;ctx.beginPath();ctx.moveTo(0,-16);ctx.lineTo(20,12);ctx.lineTo(5,8);ctx.lineTo(0,13);ctx.lineTo(-5,8);ctx.lineTo(-20,12);ctx.closePath();ctx.fill();ctx.fillStyle='#d8ff68';ctx.shadowBlur=5;ctx.beginPath();ctx.moveTo(-4,12);ctx.lineTo(0,20+Math.random()*5);ctx.lineTo(4,12);ctx.fill();ctx.restore()}}
  }
  function frame(now){const dt=Math.min((now-lastTime)/1000||0,0.04);lastTime=now;update(dt,now);draw();requestAnimationFrame(frame)}requestAnimationFrame(frame);
})();
