/* Original Journey to the West air-combat game. All simulation runs locally. */
(() => {
'use strict';
const $=id=>document.getElementById(id), clamp=(n,a,b)=>Math.max(a,Math.min(b,n)), lerp=(a,b,t)=>a+(b-a)*t, rnd=(a,b)=>a+Math.random()*(b-a);
const game=$('game'), world=$('world'), screens=['menu','settings','help','pause','results'], V=THREE.Vector3;
const presets={control:'manual',quality:matchMedia('(pointer:coarse)').matches?'low':'high',difficulty:'normal',duration:60,enemyCount:8,enemySpeed:1,sensitivity:1,aimSensitivity:1,aimAutoFire:true,aimAssist:true,sound:true,reducedFX:false};
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
const write=(key,val)=>{try{localStorage.setItem(key,JSON.stringify(val))}catch{}};
let cfg={...presets,...read('heaven-settings-v1',{})},best=Number(read('heaven-best-v1',0))||0;
let mode='carnival', state='menu', settingsFrom='menu', scene,camera,renderer,hero,heroMat,texture={},cloudTex,glowTex,stars,starData,trail,trailPositions,trailLife,trailColors,clouds=[],enemies=[],bolts=[],effects=[],islands=[],cloneSprites=[];
let player={x:0,y:0},keys=new Set(),joy={x:0,y:0},tilt={x:0,y:0},gyro={active:false,last:null,zero:null,wait:null},holdingAttack=false,holdingBoost=false,attackPointer=null,joyPointer=null,aimPointer=null,aimJoy={x:0,y:0},aimTouchMoved=false,aimTouchStarted=0,attackDrag=null,aimVelocity={x:0,y:0},aimFiring=false,worldTouch=null;
let score=0,kills=0,health=100,mana=100,elapsed=0,duration=60,wave=1,phase=0,combo=0,comboTime=0,spawnTimer=0,shootTimer=0,invuln=0,dodgeTime=0,boostTime=0,cloneTime=0,ultimateTime=0,hitTime=0,shake=0,last=performance.now(),time=0,noticeTimer=null,announcementTimer=null;
let cd={clone:0,boost:0,dodge:0,ultimate:0}, stats={speed:1,count:7,hp:1,damage:1};
let target=null, pointerAim=null, menuDemo=false, audio=null;
const effectMaterials=[];
const art=(name)=>window.__HEAVEN_ASSETS?.[name]||'./assets/'+name+'.webp';
const show=(name)=>{game.classList.toggle('aim-live',state==='playing');screens.forEach(x=>$(x).classList.toggle('hidden',x!==name));$('hud').classList.toggle('hidden',state!=='playing'&&state!=='paused');};
const notify=(s)=>{clearTimeout(noticeTimer);$('controlNotice').textContent=s;$('controlNotice').classList.add('visible');noticeTimer=setTimeout(()=>$('controlNotice').classList.remove('visible'),3500)};
function announce(s){clearTimeout(announcementTimer);$('announcement').textContent=s;$('announcement').classList.add('show');announcementTimer=setTimeout(()=>$('announcement').classList.remove('show'),2200)}
function tone(freq=440,len=.09,type='sine',vol=.08,finish=freq*.6){
 if(!cfg.sound)return; try{audio??=new (window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume();const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,finish),t+len);g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+len);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+len+.01)}catch{}
}
function sound(name){if(name==='hit')tone(620,.10,'triangle',.055,350);else if(name==='kill'){tone(660,.16,'sine',.09,990);setTimeout(()=>tone(990,.15,'sine',.05,1320),60)}else if(name==='swing')tone(270,.1,'triangle',.045,100);else if(name==='hurt')tone(120,.15,'sawtooth',.035,55);else if(name==='skill'){tone(250,.36,'triangle',.08,920);tone(510,.22,'sine',.045,1300)}}
function makeTexture(kind){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');if(kind==='glow'){let g=x.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.12,'rgba(255,255,255,.85)');g.addColorStop(.40,'rgba(255,235,170,.25)');g.addColorStop(1,'rgba(255,230,140,0)');x.fillStyle=g;x.fillRect(0,0,128,128)}else{let seed=7;const r=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};for(let i=0;i<27;i++){let cx=28+r()*72,cy=44+r()*43,z=12+r()*25;let g=x.createRadialGradient(cx,cy,0,cx,cy,z);g.addColorStop(0,'rgba(247,250,255,.55)');g.addColorStop(.42,'rgba(207,225,250,.28)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(cx-z,cy-z,z*2,z*2)}}let t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t}
async function loadTexture(name){return new Promise((resolve,reject)=>{new THREE.TextureLoader().load(art(name),t=>{t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;resolve(t)},undefined,reject)})}
function sprite(tex,w,h,opacity=1){let mat=new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false,opacity,sizeAttenuation:true});let obj=new THREE.Sprite(mat);obj.scale.set(w,h,1);scene.add(obj);return obj}
function remove(obj){if(!obj)return;scene.remove(obj);obj.traverse(o=>{o.material?.dispose?.();if(o.userData?.ownedGeometry||(o!==obj&&o.isMesh))o.geometry?.dispose?.()})}
function applyQuality(){if(!renderer)return;renderer.setPixelRatio(Math.min(devicePixelRatio||1, cfg.quality==='low'?1:cfg.quality==='ultra'?2:1.5));renderer.setSize(game.clientWidth,game.clientHeight,false);stars.visible=cfg.quality!=='low';clouds.forEach((c,i)=>c.visible=cfg.quality==='low'?i<10:cfg.quality==='high'?i<20:true)}
function resize(){if(!camera)return;camera.aspect=game.clientWidth/game.clientHeight;camera.fov=camera.aspect<.85?66:54;camera.updateProjectionMatrix();applyQuality();updateAimHUD()}
function createStage(){
 scene=new THREE.Scene();scene.fog=new THREE.FogExp2(0xb8cbe7,.007);
 camera=new THREE.PerspectiveCamera(54,innerWidth/innerHeight,.1,350);camera.position.set(0,5.8,18);camera.lookAt(0,6.2,-18);
 renderer=new THREE.WebGLRenderer({alpha:true,antialias:cfg.quality!=='low',powerPreference:'high-performance'});renderer.setClearColor(0x000000,0);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.NoToneMapping;world.appendChild(renderer.domElement);
 scene.add(new THREE.HemisphereLight(0xffe9c1,0x496886,2));const sun=new THREE.DirectionalLight(0xffddb0,2.7);sun.position.set(30,40,-30);scene.add(sun);
 cloudTex=makeTexture('cloud');glowTex=makeTexture('glow');
 hero=sprite(texture.hero,8.3,8.3);hero.material.fog=false;hero.center.set(.5,.5);hero.position.set(0,2.7,3);
 heroMat=hero.material;
 // Several volumetric-feeling cloud layers, placed in true world coordinates.
 for(let i=0;i<28;i++){let c=sprite(cloudTex,rnd(10,25),rnd(4,9),rnd(.10,.25));c.position.set(rnd(-37,37),rnd(-8,-2),rnd(-95,7));c.userData.speed=rnd(.55,1.15);clouds.push(c)}
 // Actual 3-D flying magic particles (procedural VFX, not character art).
 let geo=new THREE.BufferGeometry();starData=new Float32Array(180*3);for(let i=0;i<180;i++){starData[i*3]=rnd(-40,40);starData[i*3+1]=rnd(-8,26);starData[i*3+2]=rnd(-100,12)}geo.setAttribute('position',new THREE.BufferAttribute(starData,3));stars=new THREE.Points(geo,new THREE.PointsMaterial({map:glowTex,color:0xffe4ad,size:.26,transparent:true,opacity:.55,depthWrite:false,blending:THREE.AdditiveBlending}));scene.add(stars);
 // Golden, depth-tested flight streams behind the somersault cloud.
 let tg=new THREE.BufferGeometry();trailPositions=new Float32Array(60*6);trailColors=new Float32Array(60*6);trailLife=new Float32Array(60);
 tg.setAttribute('position',new THREE.BufferAttribute(trailPositions,3).setUsage(THREE.DynamicDrawUsage));tg.setAttribute('color',new THREE.BufferAttribute(trailColors,3).setUsage(THREE.DynamicDrawUsage));
 trail=new THREE.LineSegments(tg,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.64,blending:THREE.AdditiveBlending,depthWrite:false}));trail.frustumCulled=false;scene.add(trail);
 // Actual 3-D geometry: decorative jade-and-gold aerial talismans along lanes.
 const shardGeo=new THREE.IcosahedronGeometry(.35,1),shardMat=new THREE.MeshStandardMaterial({color:0xffd988,metalness:.75,roughness:.25,emissive:0xeab54c,emissiveIntensity:.85});
 for(let i=0;i<5;i++){let g=new THREE.Group(),s=new THREE.Mesh(shardGeo,shardMat);s.scale.set(.7,1.65,.7);g.add(s);let ring=new THREE.Mesh(new THREE.TorusGeometry(.58,.04,8,24),new THREE.MeshStandardMaterial({color:0xd8ae56,metalness:.8,roughness:.3}));ring.rotation.x=Math.PI/2;g.add(ring);g.position.set(i%2?rnd(7,13):rnd(-13,-7),rnd(0,5),rnd(-95,-35));g.scale.setScalar(.66);let glow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xffcf75,transparent:true,opacity:.7,blending:THREE.AdditiveBlending,depthWrite:false}));glow.scale.set(2.8,2.8,1);g.add(glow);scene.add(g);islands.push(g)}
 resize();window.addEventListener('resize',resize);window.visualViewport?.addEventListener('resize',resize);
}
function modeSettings(){let difficulty=cfg.difficulty==='easy'?{speed:.77,hp:.85,damage:.65,count:5}:cfg.difficulty==='hard'?{speed:1.25,hp:1.25,damage:1.3,count:11}:{speed:1,hp:1,damage:1,count:8};return {...difficulty,speed:difficulty.speed*(mode==='custom'?cfg.enemySpeed:1),count:mode==='custom'?cfg.enemyCount:difficulty.count}}
function clearBattle(){worldTouch=null;enemies.forEach(e=>remove(e.obj));bolts.forEach(b=>remove(b.obj));effects.forEach(e=>remove(e.obj));cloneSprites.forEach(remove);enemies=[];bolts=[];effects=[];cloneSprites=[];target=null;resetAim();releaseAim()}
function spawn(type='soldier',start=false,index=0){
 let boss=type==='nezha'||type==='erlang',general=type==='general';let tex=texture[type]||texture.soldier;
 let size=boss?10.3:general?7.0:5.6;
 let obj=sprite(tex,size,size);if(general)obj.material.color.set(0xfadd9c);if(boss)obj.material.fog=false;
 let x=start?([-11,-5,0,7,12,-17,17,3][index%8]):rnd(-19,19),y=start?(5.7+(index%3)*3):rnd(4,15),z=start?([-15,-33,-37,-30,-13,-49,-50,-40][index%8]):rnd(-72,-52);
 if(boss){x=0;y=10;z=-37}
 obj.position.set(x,y,z);let hp=Math.ceil((boss?type==='erlang'?260:180:general?70:34)*stats.hp);
 let e={obj,type,boss,general,hp,maxHp:hp,baseX:x,baseY:y,life:0,phase:rnd(0,Math.PI*2),fire:rnd(1.9,5.7),speed:rnd(5.6,8.0)*stats.speed,flash:0};enemies.push(e);return e;
}
function startGame(){
 clearBattle();stats=modeSettings();state='playing';score=kills=elapsed=phase=combo=comboTime=0;wave=1;health=mana=100;spawnTimer=1.1;shootTimer=invuln=dodgeTime=boostTime=cloneTime=ultimateTime=hitTime=shake=0;cd={clone:0,boost:0,dodge:0,ultimate:0};duration=mode==='carnival'?60:mode==='story'?100:mode==='custom'?cfg.duration:Infinity;player.x=0;player.y=0;hero.position.set(0,2.7,3);heroMat.opacity=1;heroMat.rotation=0;keys.clear();holdingAttack=holdingBoost=false;joy.x=joy.y=0;releaseJoy();releaseAim();resetAim();show('');for(let i=0;i<Math.min(stats.count,7);i++)spawn(i===4?'general':'soldier',true,i);updateHUD();announce('迎戰天兵！');if(cfg.control==='gyro'){enableGyro().then(ok=>{if(!ok)notify('體感未啟用，仍可使用搖桿')})}else disableGyro();tone(340,.2,'triangle',.06,650)
}
function finish(reason){if(state!=='playing')return;state='results';holdingAttack=holdingBoost=false;keys.clear();releaseJoy();releaseAim();attackPointer=null;attackDrag=null;worldTouch=null;let newBest=score>best;if(newBest){best=score;write('heaven-best-v1',best)}$('resultTitle').textContent=reason==='death'?'再接再厲':reason==='win'?'大鬧天宮成功！':'挑戰完成';$('resultScore').textContent=score.toLocaleString();$('resultDetail').textContent='擊破 '+kills+' 名敵人 · 遊玩 '+Math.floor(elapsed)+' 秒';$('resultBest').textContent=newBest?'全新最高紀錄！':'最高紀錄 '+best.toLocaleString();$('best').textContent=best.toLocaleString();show('results');sound('kill')}
function home(){state='menu';clearBattle();show('menu');$('best').textContent=best.toLocaleString();hero.position.set(4.2,2.7,3);heroMat.opacity=1;heroMat.rotation=0;hero.scale.set(9,9,1);keys.clear();holdingAttack=holdingBoost=false}
function pauseGame(){if(state!=='playing')return;state='paused';holdingAttack=holdingBoost=false;keys.clear();releaseJoy();releaseAim();attackPointer=null;attackDrag=null;worldTouch=null;show('pause')}
function resume(){state='playing';show('');last=performance.now();keys.clear()}
function defaultAim(){return {x:0,y:camera.aspect<.85?.20:.14}}
function aimPoint(){return pointerAim||defaultAim()}
function limitAim(x,y){const w=Math.max(1,game.clientWidth),h=Math.max(1,game.clientHeight);return {x:clamp(x,-1+52/w,1-52/w),y:clamp(y,-1+52/h,1-52/h)}}
function updateAimHUD(){
 const a=aimPoint(),px=(a.x+1)*game.clientWidth*.5,py=(1-a.y)*game.clientHeight*.5;
 const ret=$('reticle'),info=$('targetInfo');ret.style.left=px+'px';ret.style.top=py+'px';
 info.style.left=clamp(px,58,Math.max(58,game.clientWidth-58))+'px';
 info.style.top=(py>game.clientHeight-92?py-43:py+(camera.aspect<.85?30:38))+'px';
}
function resetAim(){pointerAim=null;if(camera)updateAimHUD()}
function mouseAim(ev){
 let r=game.getBoundingClientRect();pointerAim=limitAim(2*(ev.clientX-r.left)/r.width-1,1-2*(ev.clientY-r.top)/r.height);updateAimHUD()
}
function moveAim(dx,dy){let a=aimPoint();pointerAim=limitAim(a.x+dx,a.y+dy);updateAimHUD()}
function stepAim(dt){
 if(aimPointer===null)return;
 let held=performance.now()-aimTouchStarted;
 aimFiring=!!cfg.aimAutoFire&&(aimTouchMoved?held>=115:held>=300);
 $('aimPad').classList.toggle('firing',aimFiring);syncAimLabel();
 const mag=Math.hypot(aimJoy.x,aimJoy.y),dead=.10;
 if(mag<=dead){aimVelocity.x=aimVelocity.y=0;return}
 const power=clamp((mag-dead)/(1-dead),0,1);
 const curve=.22*power+.78*Math.pow(power,1.62);
 const damp=1-Math.exp(-dt*20),dx=aimJoy.x/mag*curve,dy=aimJoy.y/mag*curve;
 aimVelocity.x=lerp(aimVelocity.x,dx,damp);aimVelocity.y=lerp(aimVelocity.y,dy,damp);
 // A common shooter control pattern: fine displacement near the local target,
 // full speed everywhere else. Mouse remains absolute and unsmoothed.
 const assistSlow=cfg.aimAssist&&calcTarget()?(.65+.35*power):1;
 const speed=Math.min(game.clientWidth,game.clientHeight)*1.55*touchGain()*assistSlow;
 moveAim(2*aimVelocity.x*speed*dt/game.clientWidth,-2*aimVelocity.y*speed*dt/game.clientHeight)
}
function setAimJoy(ev,initial=false){
 let r=$('aimPad').getBoundingClientRect(),dx=(ev.clientX-r.left-r.width/2)/(r.width*.38),dy=(ev.clientY-r.top-r.height/2)/(r.height*.38),m=Math.max(1,Math.hypot(dx,dy));
 aimJoy.x=dx/m;aimJoy.y=dy/m;
 if(Math.hypot(aimJoy.x,aimJoy.y)>.12){aimTouchMoved=true;if(initial){const n=Math.min(game.clientWidth,game.clientHeight)*.016*touchGain();moveAim(2*aimJoy.x*n/game.clientWidth,-2*aimJoy.y*n/game.clientHeight)}}
 $('aimStick').style.transform='translate(calc(-50% + '+aimJoy.x*r.width*.28+'px),calc(-50% + '+aimJoy.y*r.height*.28+'px))';
 $('aimPad').classList.toggle('active',Math.hypot(aimJoy.x,aimJoy.y)>.13)
}
function releaseAim(){aimPointer=null;aimJoy.x=aimJoy.y=0;aimVelocity.x=aimVelocity.y=0;aimTouchMoved=false;aimFiring=false;$('aimStick').style.transform='translate(-50%,-50%)';$('aimPad').classList.remove('active','firing');syncAimLabel()}
function syncAimLabel(){const label=$('aimPadLabel'),txt=aimFiring?'連射中':cfg.aimAutoFire?'瞄準連射':'瞄準';if(label&&label.textContent!==txt)label.textContent=txt}
function touchGain(){return clamp(Number(cfg.aimSensitivity)||1,.5,2)}
function aimRay(){const a=aimPoint(),far=new V(a.x,a.y,.85).unproject(camera);return far.sub(camera.position).normalize()}
function pointAtDepth(ray,z){return camera.position.clone().addScaledVector(ray,(z-camera.position.z)/ray.z)}
function collisionRadius(e){return e.boss?3.3:e.general?2.15:1.8}
function calcTarget(){
 const pos=new V(),a=aimPoint(),w=game.clientWidth,h=game.clientHeight;
 let best=null,bestVal=Infinity;
 for(const e of enemies){
  if(e.obj.position.z>=hero.position.z-1)continue;
  pos.copy(e.obj.position).project(camera);
  if(pos.z<-1||pos.z>1||Math.abs(pos.x)>1.12||Math.abs(pos.y)>1.12)continue;
  const d=Math.hypot((pos.x-a.x)*w*.5,(pos.y-a.y)*h*.5);
  const depth=Math.max(1,camera.position.z-e.obj.position.z),radius=collisionRadius(e)*h/(2*Math.tan(camera.fov*Math.PI/360)*depth);
  // Assist only inside a small local cone, never locks an unrelated enemy.
  const margin=cfg.aimAssist?clamp(Math.min(w,h)*.042,12,28):0;
  if(d>radius+margin)continue;
  const cost=d/(radius+margin+1)+depth*.0015-(cfg.aimAssist&&e===target ? .08 : 0);
  if(cost<bestVal){bestVal=cost;best=e}
 }
 return best
}
function ball(color,size){let mat=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.95});let m=new THREE.Mesh(new THREE.SphereGeometry(size,8,8),mat);m.userData.ownedGeometry=true;scene.add(m);return m}
function makeBolt(from,to,color=0xffd279,enemy=false,owner=null){const obj=ball(color,enemy?.17:.23);obj.position.copy(from);let dir=to.clone().sub(from).normalize();let glow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,opacity:.84}));glow.scale.setScalar(enemy?1.35:2.1);obj.add(glow);let tail=new THREE.Mesh(new THREE.CylinderGeometry(0,.12,1.7,6),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.55,depthWrite:false}));tail.position.copy(dir.clone().multiplyScalar(-.85));tail.quaternion.setFromUnitVectors(new V(0,1,0),dir);obj.add(tail);bolts.push({obj,dir,enemy,owner,life:enemy?4.0:1.5,speed:enemy?22*stats.speed:75});return obj}
function spark(pos,color=0xffcf72,size=2.6){let o=sprite(glowTex,size,size,.95);o.position.copy(pos);o.material.color.set(color);o.material.blending=THREE.AdditiveBlending;effects.push({obj:o,life:.33,max:.33,kind:'spark',size})}
function ringAt(pos,color=0xffd987,radius=1.1,life=.42){let o=new THREE.Mesh(new THREE.TorusGeometry(radius,.065,8,42),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.92,depthWrite:false,blending:THREE.AdditiveBlending}));o.userData.ownedGeometry=true;o.position.copy(pos);scene.add(o);effects.push({obj:o,life,max:life,size:radius,kind:'ring'})}
function slash(){let o=new THREE.Mesh(new THREE.TorusGeometry(2.5,.075,6,40,Math.PI*1.45),new THREE.MeshBasicMaterial({color:0xffd36e,transparent:true,opacity:.95,blending:THREE.AdditiveBlending,depthWrite:false}));o.userData.ownedGeometry=true;o.position.set(player.x+1.4,hero.position.y+.4,-.8);o.rotation.set(-.2,.35,-.9);scene.add(o);effects.push({obj:o,life:.24,max:.24,kind:'slash'});heroMat.rotation=-.07}
function hit(e,amount){if(!e||!enemies.includes(e))return;e.hp-=amount;e.flash=.13;score+=8;combo++;comboTime=2.2;hitTime=.12;spark(e.obj.position,0xffd47b,e.boss?5:3);sound('hit');if(e.hp<=0){kills++;score+=e.boss?500:e.general?180:100;ringAt(e.obj.position,0xffd078,1.3,.55);spark(e.obj.position,0xffefba,e.boss?9:5);remove(e.obj);enemies.splice(enemies.indexOf(e),1);target=null;sound('kill');if(e.boss){announce(e.type==='nezha'?'擊破哪吒！':'擊破二郎神！');if(mode==='story'&&e.type==='erlang'){finish('win');return}}}}
function attack(){
 if(state!=='playing'||performance.now()<shootTimer)return;shootTimer=performance.now()+300;
 camera.updateMatrixWorld();let e=calcTarget(),from=new V(player.x+.65,hero.position.y+.75,1.8),ray=aimRay();
 // Manual shot converges on the selected camera ray. When an enemy is under
 // the reticle, use its actual depth to compensate for camera/staff parallax.
 let to=e&&cfg.aimAssist?e.obj.position.clone():pointAtDepth(ray,e?e.obj.position.z:-35);
 makeBolt(from,to,0xffcb65,false,cfg.aimAssist?e:null);slash();sound('swing')
}
function skill(action){if(state!=='playing')return;if(action==='attack'){attack();return}if(cd[action]>0)return;
 if(action==='clone'){if(mana<23){notify('法力不足');return}mana-=23;cd.clone=9;cloneTime=4;announce('分身術！');sound('skill');for(let i=0;i<2;i++){let o=sprite(texture.hero,6.1,6.1,.72);o.material.color.set(0xffe3a8);cloneSprites.push(o)}enemies.slice(0,4).forEach(e=>hit(e,22))}
 if(action==='boost'){cd.boost=5;boostTime=2;announce('筋斗雲加速');sound('skill')}
 if(action==='dodge'){cd.dodge=4;dodgeTime=.75;invuln=1;ringAt(hero.position,0xfff6be,1.6,.6);sound('skill')}
 if(action==='ultimate'){if(mana<55){notify('法力不足');return}mana-=55;cd.ultimate=15;ultimateTime=.8;announce('如意金箍棒！');sound('skill');ringAt(new V(player.x,hero.position.y+2,-12),0xffd579,5,1);[...enemies].forEach(e=>hit(e,e.boss?85:95))}
}
function damage(n){if(invuln>0||dodgeTime>0||state!=='playing')return;health=Math.max(0,health-n);invuln=.68;combo=0;shake=cfg.reducedFX?0:.25;if(!cfg.reducedFX){$('damageFlash').style.opacity='.7';setTimeout(()=>$('damageFlash').style.opacity='0',190)}sound('hurt');if(health<=0)finish('death')}
function updateHUD(){ updateAimHUD();$('hp').style.width=health+'%';$('mp').style.width=mana+'%';$('healthText').textContent='生命值 '+Math.ceil(health);$('score').textContent=score.toLocaleString();$('kills').textContent=kills;let remain=duration===Infinity?Math.floor(elapsed):Math.max(0,Math.ceil(duration-elapsed));$('timer').textContent=String(Math.floor(remain/60)).padStart(2,'0')+':'+String(remain%60).padStart(2,'0');$('waveLabel').textContent=phase===2?'凌霄寶殿':phase===1?'天兵大陣':mode==='endless'?'無盡 · '+wave:'南天門';$('combo').textContent=combo>=3?combo+' COMBO':'';$('reticle').classList.toggle('locked',!!target);$('reticle').classList.toggle('hit',hitTime>0);$('targetInfo').classList.toggle('hidden',!target);if(target){$('targetName').textContent=target.type==='nezha'?'哪吒':target.type==='erlang'?'二郎神':target.general?'天將':'天兵';$('targetHp').style.width=Math.max(0,target.hp/target.maxHp*100)+'%'}
 document.querySelectorAll('.skill').forEach(b=>{let a=b.dataset.action,remaining=cd[a]||0;b.classList.toggle('cooling',remaining>0);b.querySelector('.cooldown').textContent=remaining>0?Math.ceil(remaining):'';b.classList.toggle('active',a==='attack'&&(holdingAttack||aimFiring))});
}
function inputs(){let x=0,y=0;if(keys.has('a')||keys.has('arrowleft'))x--;if(keys.has('d')||keys.has('arrowright'))x++;if(keys.has('w')||keys.has('arrowup'))y++;if(keys.has('s')||keys.has('arrowdown'))y--;x+=joy.x;y-=joy.y;if(cfg.control==='gyro'&&gyro.active){x+=tilt.x;y+=tilt.y}let mag=Math.hypot(x,y);if(mag>1){x/=mag;y/=mag}return {x,y}}
function updateTrail(dt,speed){
 for(let i=0;i<60;i++){let n=i*6;trailLife[i]-=dt; if(trailLife[i]<=0){trailLife[i]=rnd(.25,.75);let spread=rnd(-1.12,1.12),px=hero.position.x+spread,py=hero.position.y-2.5+rnd(-.16,.2),pz=hero.position.z+rnd(0,1.5);trailPositions.set([px,py,pz,px+spread*.12,py-.12,pz+rnd(1.0,3.5)],n)}else{trailPositions[n+2]+=dt*speed*1.3;trailPositions[n+5]+=dt*speed*1.3}
 let f=clamp(trailLife[i]*1.5,0,1);trailColors.set([f,.58*f,.13*f,.12*f,.05*f,.01*f],n)}
 trail.geometry.attributes.position.needsUpdate=true;trail.geometry.attributes.color.needsUpdate=true;trail.visible=state!=='menu'&&(!cfg.reducedFX);trail.material.opacity=boostTime>0?.9:.45;
}
function moveWorld(dt,speed){updateTrail(dt,speed);for(let c of clouds){c.position.z+=dt*speed*c.userData.speed;if(c.position.z>18){c.position.z=-95;c.position.x=rnd(-37,37);c.position.y=rnd(-8,-2)}}for(let i=0;i<starData.length;i+=3){starData[i+2]+=dt*speed*2;if(starData[i+2]>20){starData[i+2]=-100;starData[i]=rnd(-40,40);starData[i+1]=rnd(-8,26)}}stars.geometry.attributes.position.needsUpdate=true;for(let g of islands){g.position.z+=dt*speed*.7;g.rotation.y+=dt*.5;if(state==='playing'&&Math.abs(g.position.z-hero.position.z)<2&&Math.hypot(g.position.x-player.x,g.position.y-hero.position.y)<2.3){mana=Math.min(100,mana+22);score+=30;spark(g.position,0xffe4a0,3.5);notify('法力 +22');g.position.z=-85}else if(g.position.z>10)g.position.z=-85}}
function step(dt,realDt=dt){
 elapsed+=realDt;if(duration!==Infinity&&elapsed>=duration){finish(mode==='story'?'time':'time');return}
 if(mode==='story'&&phase===0&&elapsed>=30){phase=1;spawn('nezha');announce('哪吒來襲！')}if(mode==='story'&&phase===1&&elapsed>=63){phase=2;spawn('erlang');announce('二郎神降臨！')}if(mode==='endless'&&Math.floor(elapsed/25)+1>wave){wave=Math.floor(elapsed/25)+1;stats.speed=Math.min(1.8,stats.speed+.12);spawn(wave%2?'erlang':'nezha');announce('第 '+wave+' 波天兵')};if(mode!=='story'&&mode!=='endless'&&phase===0&&elapsed>duration*.55){phase=1;spawn('nezha');announce('天將來襲！')}
 for(let a in cd)cd[a]=Math.max(0,cd[a]-dt);invuln=Math.max(0,invuln-dt);boostTime=Math.max(0,boostTime-dt);dodgeTime=Math.max(0,dodgeTime-dt);cloneTime=Math.max(0,cloneTime-dt);ultimateTime=Math.max(0,ultimateTime-dt);hitTime=Math.max(0,hitTime-dt);shake=Math.max(0,shake-dt);comboTime-=dt;if(comboTime<=0)combo=0;mana=Math.min(100,mana+dt*6.7);
 const p=inputs(),boost=boostTime>0?1.65:(holdingBoost?1.2:1),boundX=camera.aspect<.85?6.2:13.5;player.x=clamp(player.x+p.x*dt*11*boost,-boundX,boundX);player.y=clamp(player.y+p.y*dt*8*boost,-3.4,6);
 if(dodgeTime>0){player.x=clamp(player.x+(p.x||1)*dt*9,-boundX,boundX)}
 let heroSize=camera.aspect<.85?6.6:7.4;hero.scale.set(heroSize,heroSize,1);hero.position.set(player.x,2.7+player.y+Math.sin(time*3)*.12,3);heroMat.rotation=lerp(heroMat.rotation,-p.x*.15+(dodgeTime>0?.18:0),dt*6);heroMat.opacity=dodgeTime>0?.6:invuln>0?.82:1;
 let follow=camera.aspect<.85?.85:.52;camera.position.x=lerp(camera.position.x,player.x*follow,dt*4);camera.position.y=lerp(camera.position.y,5.8+player.y*.62,dt*4);camera.position.z=lerp(camera.position.z,boostTime>0?20:18,dt*3);
 let sh=shake>0?rnd(-.12,.12):0;camera.lookAt(player.x*follow+sh,6.2+player.y*.58,-18);camera.updateMatrixWorld();world.style.backgroundPosition=50-player.x*.62+'% '+(50+player.y*.7)+'%';
 moveWorld(dt,boostTime>0?19:10);
 stepAim(dt);target=calcTarget();if(holdingAttack||aimFiring||keys.has('j')||keys.has('k'))attack();
 if(cloneTime>0){cloneSprites.forEach((o,i)=>{o.position.set(player.x+(i?4:-4),hero.position.y+.15,hero.position.z-1.5);o.material.rotation=(i?-.09:.09)});if(Math.floor(cloneTime*5)!==Math.floor((cloneTime+dt)*5)){let cloneTarget=target||enemies.filter(e=>e.obj.position.z<-5).sort((a,b)=>Math.abs(a.obj.position.x-player.x)-Math.abs(b.obj.position.x-player.x))[0];if(cloneTarget)hit(cloneTarget,8)}}else if(cloneSprites.length){cloneSprites.forEach(remove);cloneSprites=[]}
 spawnTimer-=dt;if(spawnTimer<=0&&enemies.filter(e=>!e.boss).length<stats.count){spawn(Math.random()<.23?'general':'soldier');spawnTimer=rnd(.7,1.3)/stats.speed}
 for(let e of [...enemies]){e.life+=dt;e.flash=Math.max(0,e.flash-dt);let o=e.obj;o.material.color.set(e.flash>0?0xffb584:e.general?0xfadd9c:0xffffff);o.position.x=e.baseX+Math.sin(e.life*.95+e.phase)*(e.boss?4.5:2.0);o.position.y=e.baseY+Math.sin(e.life*1.6+e.phase)*1.0;o.material.rotation=Math.sin(e.life*1.7+e.phase)*.035;
 if(e.boss){o.position.z=Math.min(-15,o.position.z+dt*3);e.baseX=lerp(e.baseX,player.x*.32,dt*.6)}else{o.position.z+=dt*e.speed*boost*.8}
 e.fire-=dt;if(e.fire<=0&&o.position.z>-56&&o.position.z<-7){let aimed=new V(player.x+rnd(-1.1,1.1),hero.position.y+rnd(-.8,1),2.8);makeBolt(o.position.clone(),aimed,e.type==='nezha'?0xff642a:0x84dfff,true);e.fire=rnd(2.5,4.4)/(stats.speed*(e.boss?1.6:1))}
 if(!e.boss&&o.position.z>6){if(Math.abs(o.position.x-player.x)<2.7&&Math.abs(o.position.y-hero.position.y)<3.5)damage(12*stats.damage);remove(o);enemies.splice(enemies.indexOf(e),1)}
 }
 for(let b of [...bolts]){let old=b.obj.position.clone();b.life-=dt;
 if(!b.enemy&&b.owner&&enemies.includes(b.owner))b.dir.lerp(b.owner.obj.position.clone().sub(b.obj.position).normalize(),Math.min(1,dt*20)).normalize();
 b.obj.position.addScaledVector(b.dir,b.speed*dt);
 if(b.enemy){let dst=new V(player.x,hero.position.y+.2,2.5);if(b.obj.position.distanceTo(dst)<1.45||b.obj.position.z>dst.z&&old.z<dst.z&&Math.hypot(b.obj.position.x-dst.x,b.obj.position.y-dst.y)<1.9){damage(7.2*stats.damage);spark(dst,0x99d9ff,2.4);b.life=0}}
 else{for(let e of [...enemies]){let v=e.obj.position.clone().sub(old),segment=b.obj.position.clone().sub(old);let t=clamp(v.dot(segment)/Math.max(.001,segment.lengthSq()),0,1);let dist=old.clone().addScaledVector(segment,t).distanceTo(e.obj.position);if(dist<collisionRadius(e)){hit(e,mode==='carnival'?36:35);b.life=0;break}}}
 if(b.life<=0){remove(b.obj);bolts.splice(bolts.indexOf(b),1)}}
 if(target&&!enemies.includes(target))target=null;
 for(let e of [...effects]){e.life-=dt;let f=1-e.life/e.max;if(e.kind==='spark'){e.obj.scale.setScalar(e.size*(.7+f*1.2));e.obj.material.opacity=(1-f)*.95}else if(e.kind==='ring'){e.obj.scale.setScalar(1+f*3.4);e.obj.material.opacity=(1-f)*.85}else{e.obj.rotation.z+=dt*4;e.obj.scale.setScalar(1+f*.7);e.obj.material.opacity=(1-f)*.95}if(e.life<=0){remove(e.obj);effects.splice(effects.indexOf(e),1)}}
 updateHUD()
}
function frame(now){let realDt=Math.min(.25,Math.max(0,(now-last)/1000)),dt=Math.min(.075,realDt);last=now;time+=dt;if(state==='playing')step(dt,realDt);else if(state==='menu'){hero.position.set(camera.aspect<.85?0:4.2,2.7+Math.sin(time*1.8)*.25,3);hero.scale.setScalar(camera.aspect<.85?6.6:8.4);hero.scale.z=1;camera.position.x=0;camera.position.y=5.8;camera.position.z=18;camera.lookAt(0,6.2,-18);moveWorld(dt,3)}renderer.render(scene,camera);requestAnimationFrame(frame)}
function syncSelect(el){if(el?.tagName==='SELECT'&&el.parentElement.classList.contains('select-shell'))el.parentElement.querySelector('.select-value').textContent=el.selectedOptions[0]?.textContent||''}
function wrapSelects(){document.querySelectorAll('#settings select').forEach(el=>{let wrap=document.createElement('div');wrap.className='select-shell';let text=document.createElement('span');text.className='select-value';text.setAttribute('aria-hidden','true');el.parentNode.insertBefore(wrap,el);wrap.append(el,text);el.addEventListener('change',()=>syncSelect(el));syncSelect(el)})}
function fillSettings(values=cfg){for(let k in presets){let e=$(k);if(e){if(e.type==='checkbox')e.checked=!!values[k];else e.value=String(values[k]);syncSelect(e)}}$('gyroStatus').textContent=gyro.active?'體感已啟用，可校準':'體感需手機瀏覽器授權'}
function readSettings(){for(let k in presets){let e=$(k);if(!e)continue;cfg[k]=e.type==='checkbox'?e.checked:e.type==='number'||['enemySpeed','sensitivity','aimSensitivity'].includes(k)?Number(e.value):e.value}cfg.duration=clamp(Number.isFinite(cfg.duration)?cfg.duration:60,20,300);cfg.enemyCount=clamp(Math.round(cfg.enemyCount||8),3,18);cfg.enemySpeed=Number(cfg.enemySpeed)||1;cfg.sensitivity=Number(cfg.sensitivity)||1;cfg.aimSensitivity=touchGain();syncAimLabel();write('heaven-settings-v1',cfg);applyQuality();$('soundBtn').textContent=cfg.sound?'♪':'×';if(cfg.control!=='gyro')disableGyro()}
function openSettings(from){settingsFrom=from;fillSettings();show('settings')}
function closeSettings(){if(settingsFrom==='paused'){state='paused';show('pause')}else{state='menu';show('menu')}}
function gyroEvent(ev){if(ev.beta===null||ev.gamma===null)return;let angle=screen.orientation?.angle??window.orientation??0;let x=ev.gamma,y=ev.beta;if(angle===90){x=ev.beta;y=-ev.gamma}else if(angle===270||angle===-90){x=-ev.beta;y=ev.gamma}else if(angle===180){x=-ev.gamma;y=-ev.beta}gyro.last={x,y};if(!gyro.zero)gyro.zero={x,y};gyro.active=true;let xx=(x-gyro.zero.x)/24,yy=(y-gyro.zero.y)/24;let dead=n=>Math.abs(n)<.075?0:n;tilt.x=clamp(dead(xx)*cfg.sensitivity,-1,1);tilt.y=clamp(dead(-yy)*cfg.sensitivity,-1,1);game.classList.add('gyro-active');$('calibrateGame').classList.remove('hidden');$('gyroStatus').textContent='體感已啟用 · 保持舒適角度';}
function calibrate(){gyro.zero=gyro.last?{...gyro.last}:null;tilt.x=tilt.y=0;if(gyro.active){notify('體感已校準');$('gyroStatus').textContent='校準完成'}}
async function enableGyro(){
 if(!('DeviceOrientationEvent' in window)){ $('gyroStatus').textContent='此裝置不支援體感';return false}
 try{if(typeof DeviceOrientationEvent.requestPermission==='function'){let p=await DeviceOrientationEvent.requestPermission();if(p!=='granted')throw new Error('permission')}
 window.removeEventListener('deviceorientation',gyroEvent);gyro.zero=null;gyro.last=null;gyro.active=false;window.addEventListener('deviceorientation',gyroEvent,{passive:true});$('gyroStatus').textContent='等待手機感應器回應…';setTimeout(()=>{if(!gyro.active&&cfg.control==='gyro'){$('gyroStatus').textContent='未收到感應器數據，請使用搖桿';notify('未收到體感數據，請使用搖桿')}},2200);return true
 }catch{$('gyroStatus').textContent='體感授權未成功，請使用搖桿';return false}
}
function disableGyro(){window.removeEventListener('deviceorientation',gyroEvent);gyro.active=false;gyro.zero=gyro.last=null;tilt.x=tilt.y=0;game.classList.remove('gyro-active');$('calibrateGame').classList.add('hidden')}
function setJoy(e){let r=$('joystick').getBoundingClientRect(),dx=(e.clientX-r.left-r.width/2)/(r.width*.39),dy=(e.clientY-r.top-r.height/2)/(r.height*.39),m=Math.max(1,Math.hypot(dx,dy));joy.x=dx/m;joy.y=dy/m;$('stick').style.transform='translate(calc(-50% + '+joy.x*r.width*.30+'px),calc(-50% + '+joy.y*r.height*.30+'px))'}
function releaseJoy(){joyPointer=null;joy.x=joy.y=0;$('stick').style.transform='translate(-50%,-50%)'}
function bindUI(){
 wrapSelects();document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{mode=b.dataset.mode;document.querySelectorAll('[data-mode]').forEach(x=>x.classList.toggle('selected',x===b));if(mode==='custom')openSettings('menu')}));
 $('start').onclick=startGame;$('settingBtn').onclick=()=>openSettings('menu');$('helpBtn').onclick=()=>show('help');$('saveSettings').onclick=()=>{readSettings();closeSettings()};$('resetSettings').onclick=()=>{fillSettings(presets)};document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{if(b.dataset.close==='settings')closeSettings();else show('menu')});$('gyroActivate').onclick=async()=>{cfg.control='gyro';$('control').value='gyro';syncSelect($('control'));if(gyro.active)calibrate();else await enableGyro()};$('calibrateGame').onclick=calibrate;
 $('pauseBtn').onclick=pauseGame;$('resume').onclick=resume;$('pauseSettings').onclick=()=>openSettings('paused');$('restart').onclick=startGame;$('home').onclick=home;$('returnMenu').onclick=home;$('retry').onclick=startGame;$('soundBtn').onclick=()=>{cfg.sound=!cfg.sound;write('heaven-settings-v1',cfg);$('soundBtn').textContent=cfg.sound?'♪':'×';if(cfg.sound)tone(600,.08)};
 document.querySelectorAll('.skill').forEach(b=>{let a=b.dataset.action;b.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();b.setPointerCapture(e.pointerId);if(a==='attack'){if(attackPointer!==null)return;holdingAttack=true;attackPointer=e.pointerId;attackDrag=e.pointerType==='mouse'?null:{x:e.clientX,y:e.clientY};attack()}else skill(a)});b.addEventListener('pointermove',e=>{if(state==='playing'&&a==='attack'&&attackPointer===e.pointerId&&attackDrag){let dx=e.clientX-attackDrag.x,dy=e.clientY-attackDrag.y;moveAim(3.2*dx*touchGain()/game.clientWidth,-3.2*dy*touchGain()/game.clientHeight);attackDrag={x:e.clientX,y:e.clientY}}});let up=e=>{if(a==='attack'&&attackPointer===e.pointerId){holdingAttack=false;attackPointer=null;attackDrag=null}};b.addEventListener('pointerup',up);b.addEventListener('pointercancel',up);b.addEventListener('lostpointercapture',up);b.addEventListener('click',e=>{if(e.detail===0)skill(a)})});
 $('joystick').addEventListener('pointerdown',e=>{if(state!=='playing'||joyPointer!==null)return;e.preventDefault();joyPointer=e.pointerId;$('joystick').setPointerCapture(e.pointerId);setJoy(e)});$('joystick').addEventListener('pointermove',e=>{if(e.pointerId===joyPointer)setJoy(e)});['pointerup','pointercancel','lostpointercapture'].forEach(ev=>$('joystick').addEventListener(ev,e=>{if(e.pointerId===joyPointer)releaseJoy()}));
 window.addEventListener('keydown',e=>{let k=e.key.toLowerCase();if(k==='escape'){if(state==='playing')pauseGame();else if(state==='paused'&&!$('pause').classList.contains('hidden'))resume();return}if(state!=='playing')return;if([' ','arrowup','arrowdown','arrowleft','arrowright','shift'].includes(k))e.preventDefault();keys.add(k);if(e.repeat)return;if(k==='q')skill('clone');if(k==='e')skill('ultimate');if(k==='shift')skill('boost');if(k===' ')skill('dodge');if(k==='r')calibrate();if(k==='j'||k==='k')attack()});
 window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
 const pad=$('aimPad');
 pad.addEventListener('pointerdown',e=>{if(state!=='playing'||aimPointer!==null)return;e.preventDefault();e.stopPropagation();aimPointer=e.pointerId;aimTouchMoved=false;aimFiring=false;aimVelocity.x=aimVelocity.y=0;aimTouchStarted=performance.now();pad.setPointerCapture(e.pointerId);setAimJoy(e,true)});
 pad.addEventListener('pointermove',e=>{if(e.pointerId===aimPointer)setAimJoy(e)});
 ['pointerup','pointercancel','lostpointercapture'].forEach(type=>pad.addEventListener(type,e=>{if(e.pointerId!==aimPointer)return;if(type==='pointerup'&&!aimTouchMoved&&!aimFiring&&performance.now()-aimTouchStarted<300)resetAim();releaseAim()}));
 pad.addEventListener('keydown',e=>{if(state!=='playing')return;const moves={ArrowLeft:[-.07,0],ArrowRight:[.07,0],ArrowUp:[0,.07],ArrowDown:[0,-.07]};if(moves[e.key]){e.preventDefault();e.stopPropagation();moveAim(...moves[e.key])}else if(e.key==='Enter'){e.preventDefault();resetAim()}});
 world.addEventListener('pointerdown',e=>{
  if(state!=='playing'||e.button!==0)return;
  if(e.pointerType==='mouse'){
   if(attackPointer!==null)return;
   world.setPointerCapture(e.pointerId);holdingAttack=true;attackPointer=e.pointerId;mouseAim(e);attack();return
  }
  if(worldTouch||aimPointer!==null||attackPointer!==null)return;
  e.preventDefault();world.setPointerCapture(e.pointerId);
  worldTouch={id:e.pointerId,startX:e.clientX,startY:e.clientY,x:e.clientX,y:e.clientY,moved:false}
 });
 world.addEventListener('pointermove',e=>{
  if(state!=='playing')return;
  if(e.pointerType==='mouse'){mouseAim(e);return}
  if(!worldTouch||worldTouch.id!==e.pointerId)return;
  if(!worldTouch.moved&&Math.hypot(e.clientX-worldTouch.startX,e.clientY-worldTouch.startY)<6)return;
  worldTouch.moved=true;
  const dx=e.clientX-worldTouch.x,dy=e.clientY-worldTouch.y;
  if(aimPointer===null&&attackPointer===null)moveAim(2.5*dx*touchGain()/game.clientWidth,-2.5*dy*touchGain()/game.clientHeight);
  worldTouch.x=e.clientX;worldTouch.y=e.clientY
 });
 ['pointerup','pointercancel','lostpointercapture'].forEach(type=>world.addEventListener(type,e=>{
  if(e.pointerId===attackPointer){holdingAttack=false;attackPointer=null;attackDrag=null}
  if(worldTouch?.id===e.pointerId){
   if(type==='pointerup'&&state==='playing'&&!worldTouch.moved&&aimPointer===null&&attackPointer===null){mouseAim(e);attack()}
   worldTouch=null
  }
 }));
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='playing')pauseGame()});window.addEventListener('blur',()=>{keys.clear();holdingAttack=false;attackPointer=null;attackDrag=null;worldTouch=null;releaseJoy();releaseAim()});window.addEventListener('orientationchange',()=>{gyro.zero=null;tilt.x=tilt.y=0;setTimeout(resize,180)});window.addEventListener('contextmenu',e=>{if(state==='playing')e.preventDefault()});
}
async function init(){try{const names=['hero','soldier','nezha','erlang'];const results=await Promise.allSettled(names.map(loadTexture));for(let i=0;i<names.length;i++){if(results[i].status==='fulfilled')texture[names[i]]=results[i].value;else if(i<2)throw results[i].reason}createStage();bindUI();fillSettings();$('best').textContent=best.toLocaleString();$('soundBtn').textContent=cfg.sound?'♪':'×';$('loader').classList.add('hidden');home();requestAnimationFrame(frame)}catch(e){console.error('Game startup failed',e);$('loader').classList.add('hidden');$('unsupported').classList.remove('hidden')}}
init();
})();
