const grid=document.getElementById('grid'),q=document.getElementById('q'),cat=document.getElementById('cat'),rar=document.getElementById('rar'),count=document.getElementById('count');
const names={};UPGRADES.forEach(u=>names[u.id]=titleCase(u.name_en.replace(/^\+ /,'')));
Object.assign(names,{sunken_gardens:'Sunken Gardens',mire_hydra:'Mire Hydra',mortar:'Mortar Grimoire',romancandle:'Roman Candle Staff',frozen_rooftops:'Frozen Rooftops'});
[...new Set(UPGRADES.map(u=>u.category))].sort().forEach(c=>cat.add(new Option(titleCase(c),c)));
[...new Set(UPGRADES.map(u=>u.rarity))].sort().forEach(r=>rar.add(new Option(titleCase(r),r)));
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function titleCase(s){return String(s).toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()).replace(/\bCore\b/g,'Core').replace(/\bRing\b/g,'Ring').replace(/\bSparks\b/g,'Sparks');}

/* Turn game-data field names into labels a player can read. */
const LABELS={
 slot:'Layer',pigment:'Pigment color',maxCharges:'Maximum charges',
 layerRoleMult:'Layer damage',layerRadiusMult:'Layer radius',
 fireRateCooldownReductionPerSlot:'Cooldown reduction from this layer',
 moveSpeedBonusIfAny:'Move speed bonus',
 mortarSkipProcCoeff:'Mortar skip effect strength',mortarShardsCap:'Maximum mortar shards',
 mortarShardDmgMult:'Mortar shard damage',returnTriggerLifeRatio:'Returns after this share of its flight',
 returnDmgBonusPerStack:'Return damage bonus per stack',boltDmgScaleWhenOwned:'Bolt damage while owned',
 seekerRateBase:'Homing turn rate',seekerRatePerStack:'Homing turn rate per stack',
 spreadStepRad:'Spread between bolts',orbitRadiusPx:'Orbit radius',orbitSpeedBase:'Orbit speed',
 orbitSpeedPerStack:'Orbit speed per stack',orbDmg:'Orb damage',orbKnockback:'Orb knockback',
 hitCooldownSec:'Time between orb hits',inheritsShapesAndLayers:'Children inherit shapes and layers',
 sharedHitIdsPerCast:'Each enemy can be hit only once per cast',
 ringRadiusBonusPerStack:'Ring radius bonus per stack',
 ringStatusPotencyAndDurationPerStack:'Ring status strength and duration per stack',
 decorativeStreaksBase:'Decorative streaks',decorativeStreaksPerStack:'Decorative streaks per stack',
 maxStreaks:'Maximum decorative streaks',maxRadiusBase:'Maximum radius',
 maxRadiusPerStack:'Maximum radius per stack',dmgBonusPerExtraStack:'Damage bonus per extra stack',
 zoneDurationSec:'Zone duration',zoneRadiusBase:'Zone radius',zoneRadiusPerStack:'Zone radius per stack',
 dmgMultPerTick:'Damage per tick',delayBaseSec:'First delay',delayStepSec:'Extra delay per pop',
 pullRadiusBase:'Pull radius',pullRadiusPerStack:'Pull radius per stack',pullStrength:'Pull strength',
 lifeSec:'Lifetime',raysAtStack1:'Rays at 1 stack',raysAtStack2Plus:'Rays at 2 or more stacks',
 lengthBase:'Ray length',lengthPerStack:'Ray length per stack',dmgMultBase:'Damage multiplier',
 dmgMultPerStack:'Damage bonus per stack',procCoeff:'Effect strength',
 dropIntervalSec:'Time between drops',radiusBase:'Radius',radiusPerStack:'Radius per stack',
 dmgBase:'Base damage',dmgPerStack:'Damage per stack',delaySec:'Delay',
 fireRatePerStack:'Fire rate per stack',moveSpeedPerStack:'Move speed per stack',
 blastRadiusMultPerStack:'Explosion radius per stack',baseChance:'Base chance',
 chancePerExtraStack:'Chance per extra stack',maxChance:'Maximum chance',healAmount:'Healing',
 lifetimeMultPerStack:'Projectile lifetime per stack',airburstRadiusPerStack:'Airburst radius per stack',
 hpThreshold:'Enemy health threshold',baseAdditiveBonus:'Base damage bonus',
 bonusPerExtraStack:'Bonus per extra stack',critChancePerStack:'Critical chance per stack',
 maxCritChance:'Maximum critical chance',critMult:'Critical damage',
 dpsPerStack:'Damage per second per stack',durationSec:'Duration',maxCharStacks:'Maximum Char stacks',
 tickSec:'Time between ticks',barrierBase:'Barrier',barrierPerExtraStack:'Barrier per extra stack',
 maxBarrierRatioOfMaxHp:'Maximum barrier, as a share of maximum health',
 decayDelaySec:'Barrier decay starts after',decayRatePerSecRatio:'Barrier decay per second',
 moveSpeedBase:'Move speed bonus',fireRateBase:'Fire rate bonus',
 bonusBothPerExtraStack:'Move speed and fire rate bonus per extra stack',
 flatReductionBase:'Damage blocked',flatReductionPerExtraStack:'Damage blocked per extra stack',
 minDamage:'Minimum damage taken',jumpsFormula:'Lightning jumps',jumpRangePx:'Jump range',
 dmgMult:'Damage multiplier',radiusMult:'Radius multiplier',
 blastRadius:'Explosion radius',burnDurSec:'Burn duration',burnDpsBase:'Burn damage per second',
 burnDpsPerExtraStack:'Burn damage per second per extra stack',
 maxBuffStacksFormula:'Maximum Frenzy stacks',fireRatePerBuffStack:'Fire rate per Frenzy stack',
 intervalBase:'Triggers every',intervalReductionPerExtraStack:'Seconds sooner per extra stack',
 minInterval:'Fastest trigger interval',additiveDmgBonus:'Damage bonus',
 blastRadiusMult:'Explosion radius',shapeAmp:'Shape strength',
 chargesPerStackPerRoom:'Dash charges per stack each room',knockbackRadius:'Knockback radius',
 knockbackForce:'Knockback force',invulnSec:'Invulnerability',
 magnetRangePx:'Magnet range',pullSpeed:'Pull speed',
 additiveDmgPer15SparksPerStack:'Damage bonus per 15 Sparks collected, per stack',
 intervalSec:'Triggers every',baseTargets:'Base targets',extraTargetsPerStack:'Extra targets per stack',
 rangePx:'Range',radiusFormula:'Radius',dmgFormula:'Damage',chillDurSec:'Chill duration',
 radiusBonusPerExtraStack:'Radius bonus per extra stack',knockback:'Knockback',
 extraDashChargesPerStack:'Extra dash charges per stack',mortarBaseDmg:'Mortar damage',
 grantOwnedDirShapeStacks:'Extra stacks for owned Direction and Shape upgrades',
 activeCdSpeedPerStack:'Active cooldown speed per stack',extraProcRollsPerStack:'Extra effect rolls per stack',
 rareOddsBonusPerStack:'Rare upgrade odds per stack',
 legendaryOddsBonusPerStack:'Legendary upgrade odds per stack',
 cdShaveBaseSec:'Cooldown removed',cdShavePerExtraStackSec:'Cooldown removed per extra stack',
 hitsToTrigger:'Hits needed to trigger',vulnMultBase:'Extra damage taken by enemies',
 vulnBonusPerExtraStack:'Extra damage taken per extra stack',cooldownSec:'Cooldown',
 mortarCount:'Mortars',maxActiveTurrets:'Maximum active turrets',
 maxThrowRangePx:'Maximum throw range',blastRadiusBase:'Explosion radius',
 guaranteedCrit:'Always critically hits',maxActiveKegs:'Maximum active kegs',
 moveSpeedBonus:'Move speed bonus',resetsDashCharges:'Refills dash charges',
 cancelsEnemyWindups:'Interrupts enemy attacks',pillarCount:'Light pillars',
 staggerSec:'Time between pillars',enemyTimeScale:'Enemy speed while slowed',
 playerFireRateBonus:'Your fire rate bonus',blastBaseDmg:'Explosion damage',
 maxActiveDecoys:'Maximum active decoys',rerollsGranted:'Rerolls granted',bansGranted:'Bans granted',
 maxHpBonus:'Maximum health bonus',healWithBerserkersMatch:'Healing with Berserker\u2019s Match',
 rerollPerBossRoom:'Rerolls per boss room',additiveDmgPerStack:'Damage bonus per stack',
 maxHpMult:'Maximum health',minMaxHp:'Minimum maximum health',
 procChanceMultPerStack:'Effect chance bonus per stack',
 extraChainDepthPerStack:'Extra chain reactions per stack',
 maxEffectiveChainDepth:'Maximum chain reactions',deathBlastRadiusPx:'Death explosion radius',
 deathBlastPlayerDmg:'Death explosion damage to you',projSpeedPerStack:'Projectile speed per stack',
 lifetimeMult:'Projectile lifetime',minLifetimeMult:'Minimum projectile lifetime',
 extraRandomEffectPerShot:'Extra random effects per shot',
 scramblesLayersEachRoom:'Scrambles your layers each room',
 sparkDropMultPerStack:'Spark drops per stack',extraRewardCards:'Extra reward cards',
 enemyHpPerStack:'Enemy health per stack',enemySpeedPerStack:'Enemy speed per stack',
 bossHpPerStack:'Boss health per stack',dashMortarCount:'Mortars dropped while dashing',
 dashMortarDmgBase:'Dash mortar damage',dashMortarDmgPerStack:'Dash mortar damage per stack',
 dashCdrSpeedPerStack:'Dash cooldown speed per stack',moveSpeedMult:'Move speed',
 minMoveSpeedMult:'Minimum move speed',maxAdditiveDmgPerStack:'Maximum damage bonus per stack',
 maxFireRatePerStack:'Maximum fire rate bonus per stack',healingMult:'Healing received',
 cdSpeedMultPerStack:'Cooldown speed per stack',cdSpeedCapStacks:'Cooldown speed stops stacking at',
 lightningIntervalSec:'Lightning strikes every',telegraphSec:'Warning time',
 strikeRadius:'Strike radius',enemyDmg:'Damage to enemies',playerDmg:'Damage to you',
 projSizePerStack:'Projectile size per stack',blastRadiusPerStack:'Explosion radius per stack',
 fireRateMultPerStack:'Fire rate per stack',fireRatePenaltyCapStacks:'Fire rate penalty stops stacking at',
 eliteChanceBonusPerStack:'Elite enemy chance per stack',maxEliteChance:'Maximum elite enemy chance',
 appliesToBosses:'Works on bosses',baseThreshold:'Base health threshold',
 maxThreshold:'Maximum health threshold',minHitDmg:'Minimum hit to trigger',
 deepChillSlow:'Enemy speed while deeply chilled',deepChillDurSec:'Deep Chill duration',
 speed:'Speed',speedMult:'Speed',knockbackMult:'Knockback',baseDmg:'Base damage',
 maxAuraStacks:'Maximum aura stacks',rocketsPerKillPerStack:'Rockets per kill, per stack',maxRocketsPerKill:'Maximum rockets per kill',baseRockets:'Base rockets',extraPerStack:'Extra per stack',maxRockets:'Maximum rockets',basePops:'Base pops',maxPops:'Maximum pops',baseSubCount:'Base sub-projectiles',maxSubCount:'Maximum sub-projectiles',baseSplitBolts:'Base split bolts',maxSplitBolts:'Maximum split bolts',baseBursts:'Base bursts',maxBursts:'Maximum bursts',maxZones:'Maximum zones',bouncesPerStack:'Bounces per stack',piercesPerStack:'Pierces per stack',rearBoltsPerStack:'Rear bolts per stack',maxRearBolts:'Maximum rear bolts',orbsPerStack:'Orbs per stack'
};
function label(key){
 if(LABELS[key])return LABELS[key];
 let s=key.replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g,'$1 $2');
 s=s.replace(/\bDmg\b/g,'damage').replace(/\bCd\b/g,'cooldown').replace(/\bHp\b/g,'health')
    .replace(/\bDps\b/g,'damage per second').replace(/\bKb\b/g,'knockback')
    .replace(/\bPx\b/g,'').replace(/\bSec\b/g,'').replace(/\bMult\b/g,'multiplier')
    .replace(/\bCoeff\b/g,'coefficient').replace(/\bProc\b/g,'effect')
    .replace(/\bDir\b/g,'Direction').replace(/\s+/g,' ').trim();
 return s.charAt(0).toUpperCase()+s.slice(1);
}
const FORMULAS={
 '1 + stacks':'1, plus 1 per stack',
 '85 + 20 * stacks':'85, plus 20 per stack',
 '3 + 2 * stacks':'3, plus 2 per stack',
 '52 + auraStacks*14 + (stacks-1)*10':'52, plus 14 per aura stack and 10 per extra stack',
 '(8 + auraStacks*4) * (1 + (stacks-1)*0.3)':'8 plus 4 per aura stack, increased by 30% per extra stack',
 '40 + 10 * stacks':'40, plus 10 per stack',
 'max(36, round(weaponDmg * 2.2))':'2.2 times your weapon damage, at least 36'
};
const PCT=/dmgMultPerStack|fireRateBase|Chance|Threshold|Odds|Bonus|Reduction|fireRatePer|moveSpeed|blastRadiusMultPerStack|lifetimeMultPerStack|airburst|additive|ringRadius|ringStatus|radiusBonus|dmgBonus|vuln|enemyHp|enemySpeed|bossHp|projSize|blastRadiusPerStack|sparkDrop|procChance|hpThreshold|deepChillSlow|returnDmg|decayRate|maxBarrierRatio|returnTrigger|splitLifeRatio/;
function fmtValue(key,v){
 if(typeof v==='boolean')return v?'Yes':'No';
 if(typeof v==='string'){
  if(FORMULAS[v])return FORMULAS[v];
  if(key==='slot')return titleCase(v);
  if(key==='pigment')return {R:'Red',Y:'Yellow',B:'Blue'}[v]||v;
  return v.replace(/stacks/g,'stacks').replace(/\*/g,' times ');
 }
 if(typeof v!=='number')return String(v);
 const num=Number.isInteger(v)?String(v):String(Math.round(v*1000)/1000);
 if(/Sec$/.test(key)||key==='intervalBase'||key==='minInterval')return num+'s';
 if(/Rad$/.test(key))return num+' radians';
 if(PCT.test(key)&&Math.abs(v)<=2){
  const p=Math.round(v*1000)/10;
  return (p>0&&/PerStack|PerExtraStack|Bonus/.test(key)?'+':'')+p+'%';
 }
 if(/Coeff/.test(key))return num;
 if(/Mult|Scale|Amp|TimeScale/.test(key))return num+'x';
 return num;
}
function effectLines(effects){
 if(!effects)return '';
 const items=Object.entries(effects).map(([k,v])=>{
  if(v&&typeof v==='object'){
   return Object.entries(v).map(([k2,v2])=>`<li>${esc(label(k))}, ${esc(label(k2).toLowerCase())}: ${esc(fmtValue(k2,v2))}</li>`).join('');
  }
  return `<li>${esc(label(k))}: ${esc(fmtValue(k,v))}</li>`;
 }).join('');
 return `<div class="fx"><strong>Effects</strong><ul class="fxlist">${items}</ul></div>`;
}
/* Plain-English cleanup for text that came from the game data. */
function plain(s){
 return String(s||'')
  .replace(/MAX_CHAIN_DEPTH/g,'the chain reaction limit')
  .replace(/Additive inside blastRadiusMult factor/g,'Adds to your explosion radius')
  .replace(/proc coeff scaled/g,'scaled by effect strength')
  .replace(/proc coeff/g,'effect strength')
  .replace(/\bDoT\b/g,'damage over time').replace(/\bAoE\b/g,'area')
  .replace(/logical px/g,'units').replace(/\bpx\b/g,'units')
  .replace(/(\d+) \+ (\d+)\*stack/g,'$1, plus $2 per stack')
  .replace(/(\d+)\+(\d+)\*stack/g,'$1, plus $2 per stack')
  .replace(/>=/g,'at least').replace(/\bdmg\b/g,'damage').replace(/\bCD\b/g,'cooldown')
  .replace(/Dir\/Shape/g,'Direction and Shape').replace(/Active CD/g,'Active cooldown')
  .replace(/Slot 1: CORE/g,'the Core layer').replace(/Slot 2: RING/g,'the Ring layer')
  .replace(/Slot 3: SPARKS/g,'the Sparks layer')
  .replace(/\bCORE\b/g,'Core').replace(/\bRING\b/g,'Ring').replace(/\bSPARKS\b/g,'Sparks')
  .replace(/\(max /g,'(up to ').replace(/first Y in slot/g,'first yellow charge in the layer')
  .replace(/first Y anywhere/g,'first yellow charge anywhere')
  .replace(/\bALL\b/g,'all').replace(/\s+/g,' ').trim();
}
function unlockLine(u){
 const raw=String(u.unlock_condition||'').trim();
 if(!raw||raw==='None')return '';
 if(raw.startsWith('None ('))return `<p class="fx"><strong>Availability:</strong> Available from the start. ${esc(plain(raw.slice(6,-1).replace(/^stops/,'Stops')))}.</p>`;
 const cleaned=plain(raw).replace(/R1/g,'room 1').replace(/->/g,'rising to').replace(/Event Merchant:/g,'from the Event Merchant in');
 return `<p class="fx"><strong>Unlock:</strong> ${esc(cleaned)}</p>`;
}
function stackingLine(u){
 const text=plain(u.stacking);
 const cap=(u.max_stacks===null||u.max_stacks===undefined||/up to|max/i.test(text))?'':` (up to ${u.max_stacks} stack${u.max_stacks===1?'':'s'})`;
 return `<p class="fx"><strong>Stacking:</strong> ${esc(text)}${esc(cap)}</p>`;
}
function render(){
 const term=q.value.toLowerCase().trim();
 const list=UPGRADES.filter(u=>{
  if(cat.value&&u.category!==cat.value)return false;
  if(rar.value&&u.rarity!==rar.value)return false;
  if(!term)return true;
  const hay=[u.name_en,u.id,u.category,u.rarity,u.description_en,u.stacking,(u.tags||[]).join(' '),(u.synergies||[]).map(s=>s+' '+(names[s]||'')).join(' ')].join(' ').toLowerCase();
  return term.split(/\s+/).every(w=>hay.includes(w));
 });
 count.textContent=list.length+' of '+UPGRADES.length+' entries';
 grid.innerHTML=list.map(u=>`<article class="card">
  <span class="badge">${esc(titleCase(u.category))}</span><span class="badge r-${esc(u.rarity)}">${esc(titleCase(u.rarity))}</span>
  <h3>${esc(titleCase(u.name_en.replace(/^\+ /,'+ ')))}</h3><p>${esc(plain(u.description_en))}</p>
  ${effectLines(u.effects)}
  ${stackingLine(u)}
  ${(u.synergies&&u.synergies.length)?`<p class="fx"><strong>Works well with:</strong> ${u.synergies.map(s=>esc(names[s]||titleCase(s.replace(/_/g,' ')))).join(', ')}</p>`:''}
  ${unlockLine(u)}
  ${(u.tags&&u.tags.length)?`<p class="fx">${u.tags.map(t=>'#'+esc(t.replace(/-/g,' '))).join(' ')}</p>`:''}
 </article>`).join('')||'<p class="muted">No upgrades match. Try clearing the search or filters.</p>';
}
[q,cat,rar].forEach(el=>el.addEventListener('input',render));render();
